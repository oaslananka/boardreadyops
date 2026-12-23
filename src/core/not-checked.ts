/** A rule that could not be executed, recorded instead of aborting the run. */
export interface NotCheckedRule {
  ruleId: string;
  project: string;
  message: string;
}

/**
 * Structural input accepted by the shared run-outcome helpers. Consumers that only hold a
 * partial result (policy evaluation input, release stage input, previous-result comparison)
 * can pass the same shape without importing the full `RunResult`.
 */
interface RunResultOutcomeInput {
  status?: string | undefined;
  summary?: { failed?: boolean } | undefined;
  readiness?: { status?: string; warnings?: string[] } | undefined;
  notChecked?: readonly NotCheckedRule[] | undefined;
}

/** Returns the not-checked entries, treating an absent field as none. */
export function notCheckedList(input: { notChecked?: readonly NotCheckedRule[] | undefined }): NotCheckedRule[] {
  return [...(input.notChecked ?? [])];
}

/** Whether the result records any rule that could not run. */
export function hasNotChecked(result: RunResultOutcomeInput): boolean {
  return notCheckedList(result).length > 0;
}

/**
 * The single shared non-pass test: a run is non-pass when any rule could not run
 * (`notChecked`), when the summary already failed, or when its status is "failed".
 */
export function runResultIsNonPass(result: RunResultOutcomeInput): boolean {
  if (hasNotChecked(result)) return true;
  if (result.summary?.failed === true) return true;
  return result.status === "failed";
}

type RunDecision = "pass" | "fail" | "error";

/**
 * Derives the run decision from a result: non-pass (not checked, failed summary, or
 * status "failed") is "fail"; a timed-out run is "error"; otherwise "pass".
 */
export function resultDecision(result: RunResultOutcomeInput): RunDecision {
  if (runResultIsNonPass(result)) return "fail";
  if (result.status === "timed_out") return "error";
  return "pass";
}

/** The readiness warning text for one not-checked rule, as emitted by the pipeline. */
function notCheckedWarning(entry: NotCheckedRule): string {
  return `Rule ${entry.ruleId} could not be checked for ${entry.project}: ${entry.message}`;
}

/** The readiness warning texts for a set of not-checked rules. */
export function notCheckedWarningList(notChecked: readonly NotCheckedRule[]): string[] {
  return notChecked.map(notCheckedWarning);
}

/**
 * Canonical outcome application: when any rule could not run, the run is non-pass:
 * the summary is marked failed and the readiness becomes "blocked" with one warning
 * per not-checked rule.
 */
export function applyNotCheckedOutcome<
  S extends { failed?: boolean },
  R extends { status: string; warnings: string[] },
>(summary: S, readiness: R, notChecked: readonly NotCheckedRule[]): { summary: S; readiness: R } {
  if (notChecked.length === 0) {
    return { summary, readiness };
  }
  return {
    summary: { ...summary, failed: true },
    readiness: {
      ...readiness,
      status: "blocked",
      warnings: [...readiness.warnings, ...notCheckedWarningList(notChecked)],
    },
  };
}
