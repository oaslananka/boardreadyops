import {
  boardCheckResponse,
  checkBoard,
  manufacturerFrom,
  refusal,
  sameOrigin,
} from "../../../../../../lib/board-check/check.js";
import { takeCheckSlot } from "../../../../../../lib/board-check/limit.js";
import { createMachine, machineAccess } from "../../../../../../lib/board-check/machine.js";
import { hasDesign, type ProjectFile } from "../../../../../../lib/board-check/project-files.js";
import {
  downloadRepositoryZip,
  findViewableRepository,
  RepositoryTooLargeError,
} from "../../../../../../lib/board-check/repository.js";
import { readProjectZip, ZipError } from "../../../../../../lib/board-check/zip-reader.js";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Checks the default branch of a connected repository at once, without a workflow or a setup
 * pull request. Only for a person who may see the repository, and nothing is written to it.
 */
export async function POST(request: Request, { params }: { params: Promise<{ repositoryId: string }> }) {
  if (!sameOrigin(request)) return refusal("Start the check from the BoardReadyOps site.", 403);
  const access = machineAccess(request.headers);
  if (!access) return refusal("Checking in the browser is not available on this server.", 503);
  const repository = await findViewableRepository((await params).repositoryId);
  if (!repository) return refusal("This repository is not available to you. Sign in again and retry.", 404);
  const wait = takeCheckSlot(`user:${repository.userId}`, 20);
  if (wait) {
    return refusal(`That is a lot of checks. Try again in ${Math.ceil(wait / 60)} minutes.`, 429, {
      "retry-after": String(wait),
    });
  }
  const manufacturer = manufacturerFrom(new URL(request.url).searchParams.get("for"));
  try {
    const files: ProjectFile[] = await readProjectZip(await downloadRepositoryZip(repository));
    if (!hasDesign(files)) return refusal("There is no KiCad board or schematic on the default branch.", 422);
    return boardCheckResponse(await checkBoard(files, manufacturer, () => createMachine(access)), manufacturer);
  } catch (error) {
    if (error instanceof RepositoryTooLargeError || error instanceof ZipError) {
      return refusal("This repository is too large to check here. Run the check in GitHub Actions instead.", 413);
    }
    process.stderr.write(`${JSON.stringify({ event: "board_check.repository_failed", error: String(error) })}\n`);
    return refusal("The repository could not be checked. Try again in a moment.", 502);
  }
}
