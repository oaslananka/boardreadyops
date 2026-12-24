import { clientIdentifierFromRequest } from "../../../../lib/auth-rate-limit.js";
import { boardCheckResponse, manufacturerFrom, refusal, sameOrigin } from "../../../../lib/board-check/check.js";
import { takeCheckSlot } from "../../../../lib/board-check/limit.js";
import { machineAccess } from "../../../../lib/board-check/machine.js";
import { checkPublicRepository, PublicCheckError } from "../../../../lib/public-check/check.js";
import { publicRepository } from "../../../../lib/public-check/repository.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Checks a public GitHub repository for the `/try?github=` page. No account, nothing kept. */
export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return refusal("This check can only be started from this site.", 403);
  const url = new URL(request.url);
  const repository = publicRepository(url.searchParams.get("repo") ?? "");
  if (!repository) return refusal("Give a public GitHub repository as owner/name.", 400);
  const access = machineAccess(request.headers, process.env);
  if (!access) return refusal("Checking in the browser is not available on this server.", 503);
  const wait = takeCheckSlot(clientIdentifierFromRequest(request));
  if (wait !== undefined) {
    return refusal("Too many checks. Try again in a few minutes.", 429, { "retry-after": String(wait) });
  }
  const manufacturer = manufacturerFrom(url.searchParams.get("for"));
  try {
    return boardCheckResponse(await checkPublicRepository(repository, manufacturer, access), manufacturer);
  } catch (error) {
    if (error instanceof PublicCheckError) return refusal(error.message, error.status);
    process.stderr.write(`${JSON.stringify({ event: "board_check.public_failed", error: String(error) })}\n`);
    return refusal("The board could not be checked. Try again in a moment.", 502);
  }
}
