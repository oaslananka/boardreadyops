import type { RuleCheck } from "../../core/context.js";
import type { Finding } from "../../core/findings.js";
import type { RunResult } from "../../core/result.js";
import { checkName } from "./check-names.js";
import { isNotCheckedNote, type MissingCheck, missingChecks, ruleFinder } from "./missing-checks.js";
import type { BoardPageEvidence, BoardPagePlace } from "./types.js";
import { type ChangeCounts, plural } from "./words.js";

/** An earlier result of the same project, for example of the branch that a pull request changes. */
export interface EarlierResult {
  result: RunResult;
  /** Where it comes from, for example "commit 1a2b3c4". */
  name: string;
}

export interface Comparison {
  name: string;
  /** Problems of the earlier result that are gone. */
  fixed: Finding[];
  /** What happened to a finding. Nothing for one that cannot be compared. */
  changeOf: (finding: Finding) => BoardPagePlace["change"];
  /** Problems that only one of the results looked for, with the names of their checks. */
  notCompared: { now: NotCompared; before: NotCompared };
}

interface NotCompared {
  count: number;
  names: string[];
}

/** Compares two results by the fingerprints of their findings. A check that ran only once proves nothing. */
export function compareResults(base: EarlierResult, now: RunResult, checks: readonly RuleCheck[]): Comparison {
  const ruleOf = ruleFinder();
  const idle = checks.filter((check) => check.state !== "ran");
  const missingNow = checkKeys([...missingChecks(now), ...idle]);
  const missingBefore = checkKeys(missingChecks(base.result));
  const lacks = (keys: ReadonlySet<string>, finding: Finding) => keys.has(checkKey(ruleOf(finding), finding.project));

  const left = byFingerprint(problems(base.result));
  const changes = new Map<Finding, BoardPagePlace["change"]>();
  const unknownNow: Finding[] = [];
  for (const finding of problems(now)) {
    if (left.get(finding.fingerprint)?.shift()) changes.set(finding, "unchanged");
    else if (lacks(missingBefore, finding)) unknownNow.push(finding);
    else changes.set(finding, "new");
  }
  const gone = [...left.values()].flat();
  const fixed = gone.filter((finding) => !lacks(missingNow, finding));
  for (const finding of fixed) changes.set(finding, "fixed");
  const count = (findings: readonly Finding[]): NotCompared => ({
    count: findings.length,
    names: [...new Set(findings.map((finding) => checkName(ruleOf(finding))))],
  });
  return {
    name: base.name,
    fixed,
    changeOf: (finding) => changes.get(finding),
    notCompared: { now: count(unknownNow), before: count(gone.filter((finding) => lacks(missingNow, finding))) },
  };
}

function problems(result: RunResult): Finding[] {
  return result.findings.filter((finding) => !isNotCheckedNote(finding));
}

function byFingerprint(findings: readonly Finding[]): Map<string, Finding[]> {
  const found = new Map<string, Finding[]>();
  for (const finding of findings) {
    const same = found.get(finding.fingerprint);
    if (same) same.push(finding);
    else found.set(finding.fingerprint, [finding]);
  }
  return found;
}

function checkKeys(checks: readonly Pick<MissingCheck, "ruleId" | "project">[]): Set<string> {
  return new Set(checks.map(({ ruleId, project }) => checkKey(ruleId, project)));
}

function checkKey(ruleId: string, project: string | undefined): string {
  return `${ruleId} ${project ?? ""}`;
}

/** What was compared, for the list of checks. */
export function comparisonSection(comparison: Comparison, counts: ChangeCounts): BoardPageEvidence {
  return {
    title: "Comparison",
    rows: [
      ["Compared with", comparison.name],
      ["New", String(counts.new)],
      ["Fixed", String(counts.fixed)],
      ["Unchanged", String(counts.unchanged)],
      ...notComparedRow(comparison.notCompared.before, "earlier problem", "this time"),
      ...notComparedRow(comparison.notCompared.now, "problem", "in the earlier result"),
    ],
  };
}

function notComparedRow({ count, names }: NotCompared, noun: string, when: string): [string, string][] {
  if (count === 0) return [];
  const checks = `${count === 1 ? "its check" : "their checks"} did not run ${when}: ${names.join(", ")}`;
  return [["Not compared", `${plural(count, noun)}, because ${checks}`]];
}
