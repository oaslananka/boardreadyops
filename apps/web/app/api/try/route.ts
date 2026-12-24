import { gunzipSync } from "node:zlib";
import { clientIdentifierFromRequest } from "../../../lib/auth-rate-limit.js";
import {
  boardCheckResponse,
  checkBoard,
  manufacturerFrom,
  refusal,
  sameOrigin,
} from "../../../lib/board-check/check.js";
import { takeCheckSlot } from "../../../lib/board-check/limit.js";
import { createMachine, machineAccess } from "../../../lib/board-check/machine.js";
import {
  hasDesign,
  MAX_PACKED_BYTES,
  MAX_PROJECT_BYTES,
  type ProjectFile,
  unpackProject,
} from "../../../lib/board-check/project-files.js";
import { RequestBodyTooLargeError, readBoundedRequestBody } from "../../../lib/bounded-request-body.js";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Checks an uploaded project without an account. The files are held in memory, checked on a
 * machine with no network that is removed afterwards, and stored nowhere.
 */
export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return refusal("Start the check from the BoardReadyOps site.", 403);
  const access = machineAccess(request.headers);
  if (!access) return refusal("Checking in the browser is not available on this server.", 503);
  const wait = takeCheckSlot(clientIdentifierFromRequest(request));
  if (wait) {
    return refusal(`That is a lot of boards. Try again in ${Math.ceil(wait / 60)} minutes.`, 429, {
      "retry-after": String(wait),
    });
  }
  let files: ProjectFile[];
  try {
    const packed = await readBoundedRequestBody(request, MAX_PACKED_BYTES);
    files = unpackProject(gunzipSync(packed, { maxOutputLength: MAX_PROJECT_BYTES + 1_000_000 }));
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) return refusal("The project is too large to check here.", 413);
    return refusal("The upload could not be read.", 400);
  }
  if (!hasDesign(files)) return refusal("There is no KiCad board or schematic in these files.", 400);
  const manufacturer = manufacturerFrom(new URL(request.url).searchParams.get("for"));
  try {
    const check = await checkBoard(files, manufacturer, () => createMachine(access));
    return boardCheckResponse(check, manufacturer);
  } catch (error) {
    process.stderr.write(`${JSON.stringify({ event: "board_check.upload_failed", error: String(error) })}\n`);
    return refusal("The board could not be checked. Try again in a moment.", 502);
  }
}
