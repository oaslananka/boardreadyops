import { notCheckedList } from "../core/not-checked.js";
import type { RunResult } from "../core/result.js";
import { checkName } from "../report/board/check-names.js";
import type { BoardPageData } from "../report/board/types.js";
import { openPlaces, plural } from "../report/board/words.js";

/** Why the job failed, in the words and numbers of the report and the comment. */
export function failureMessage(result: RunResult, data: BoardPageData): string {
  const sentences: string[] = [];
  const blocking = data.groups.filter((group) => group.level === "block" && openPlaces(group).length > 0);
  // The report always lists high problems first; only the run knows whether they are over its own threshold.
  if (blocking.length > 0 && (result.readiness?.blocking ?? 1) > 0) {
    const places = blocking.reduce((sum, group) => sum + openPlaces(group).length, 0);
    sentences.push(
      `${plural(blocking.length, "problem")} to fix before you order, in ${plural(places, "place")}. The summary of this run says what to do first.`,
    );
  }
  const unchecked = [...new Set(notCheckedList(result).map(({ ruleId }) => checkName(ruleId)))];
  if (unchecked.length > 0) {
    sentences.push(
      `${plural(unchecked.length, "check")} could not run, so this is not a pass: ${unchecked.join(", ")}.`,
    );
  }
  return sentences.join(" ") || "BoardReadyOps did not pass this run.";
}
