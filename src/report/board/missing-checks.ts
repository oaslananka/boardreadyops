import type { Finding } from "../../core/findings.js";
import { notCheckedList } from "../../core/not-checked.js";
import type { RunResult } from "../../core/result.js";
import { listRules } from "../../core/rule-registry.js";
import { checkName } from "./check-names.js";

const UNAVAILABLE = ".kicad-cli-unavailable";

export interface MissingCheck {
  ruleId: string;
  project?: string | undefined;
  reason: string;
}

/** Results that only say that a check did not run. They are listed under Checks, not as problems. */
export function isNotCheckedNote(finding: Finding): boolean {
  return finding.severity === "info" && (finding.ruleId.endsWith(UNAVAILABLE) || finding.details?.skipped === true);
}

/** Checks that should have run but could not. */
export function missingChecks(result: RunResult): MissingCheck[] {
  const failed = notCheckedList(result).map(({ ruleId, project, message }) => ({ ruleId, project, reason: message }));
  const unavailable = result.findings
    .filter((finding) => finding.ruleId.endsWith(UNAVAILABLE))
    .map((finding) => ({
      ruleId: `${finding.ruleId.slice(0, -UNAVAILABLE.length)}.kicad`,
      project: finding.project,
      reason: finding.message,
    }));
  const skipped = result.findings
    .filter((finding) => finding.details?.skipped === true)
    .map((finding) => ({ ruleId: finding.ruleId, project: finding.project, reason: skipReason(finding) }));
  return [...failed, ...unavailable, ...skipped];
}

function skipReason(finding: Finding): string {
  const reason = finding.details?.reason;
  return typeof reason === "string" ? reason : finding.message;
}

/** The names of the missing checks for every reason, so that one reason is said once for all of them. */
export function missingByReason(result: RunResult): [reason: string, names: string[]][] {
  const reasons = new Map<string, Set<string>>();
  for (const { ruleId, reason } of missingChecks(result)) {
    reasons.set(reason, (reasons.get(reason) ?? new Set()).add(checkName(ruleId)));
  }
  return [...reasons].map(([reason, names]) => [reason, [...names]]);
}

/** Finds the rule of a finding. KiCad results are named after the kind of violation, for example drc.clearance. */
export function ruleFinder(): (finding: Finding) => string {
  const rules = new Set(listRules().map((rule) => rule.meta.id));
  return ({ ruleId }) => (rules.has(ruleId) ? ruleId : `${ruleId.split(".").at(0)}.kicad`);
}
