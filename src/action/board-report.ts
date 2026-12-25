import * as core from "@actions/core";
import { type BoardReportOptions, createBoardReport, pageData } from "../board/board-report.js";
import type { RunResult } from "../core/result.js";
import type { BoardPageData } from "../report/board/types.js";
import { errorMessage } from "../util/errors.js";
import { writeTextFile } from "../util/fs.js";
import { fetchBaseBoard } from "./base-board.js";
import type { BaseComparison } from "./hardware-impact.js";

/** Writes the board report. A report that cannot be written does not change the result of the run. */
export async function writeBoardReport(
  result: RunResult,
  file: string | undefined,
  { base, ...input }: Omit<BoardReportOptions, "base"> & Pick<BaseComparison, "base">,
): Promise<{ data: BoardPageData; file?: string }> {
  const options: BoardReportOptions = { ...input };
  if (base?.result) options.base = { result: base.result, name: `commit ${base.sha?.slice(0, 7) ?? ""}` };
  if (file !== undefined) {
    const before = base?.sha ? await fetchBaseBoard(result, { root: options.root, sha: base.sha }) : undefined;
    try {
      const { data, page } = await createBoardReport(result, { ...options, before });
      await writeTextFile(file, page);
      return { data, file };
    } catch (error) {
      core.warning(`The board report could not be written: ${errorMessage(error)}`);
    } finally {
      await before?.dispose();
    }
  }
  return { data: pageData(result, undefined, options) };
}
