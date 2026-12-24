import { readableId } from "../../../../src/report/board/check-names.js";
import { catalogRules } from "../rule-catalog.js";

const SEVERITIES = ["critical", "high", "medium", "low", "info"] as const;
type Severity = (typeof SEVERITIES)[number];

type RuleSummary = {
  ruleId: string;
  title: string;
  severity: Severity;
  count: number;
  /** Steps in KiCad that the check gives for this problem; empty when it gives none. */
  howToFix: string[];
  examples: string[];
};

export type CheckSummary = {
  verdict: "fix_before_ordering" | "look_before_ordering" | "nothing_found";
  problems: Record<Severity, number>;
  rules: RuleSummary[];
  /** Rules left out of `rules` to keep the answer short. */
  moreRules: number;
  notChecked: string[];
};

const RULES_SHOWN = 15;
const EXAMPLES_SHOWN = 3;
const STEPS_SHOWN = 3;

type Found = {
  ruleId?: unknown;
  severity?: unknown;
  message?: unknown;
  resource?: { path?: unknown };
  fix?: { description?: unknown; steps?: unknown };
};

/** The report is JSON from another program; anything that is not text is left out. */
function textOf(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function verdictOf(problems: Record<Severity, number>): CheckSummary["verdict"] {
  if (problems.critical + problems.high > 0) return "fix_before_ordering";
  return problems.medium + problems.low > 0 ? "look_before_ordering" : "nothing_found";
}

function stepsOf(finding: Found): string[] {
  const steps = finding.fix?.steps;
  return Array.isArray(steps) ? steps.filter((step) => typeof step === "string").slice(0, STEPS_SHOWN) : [];
}

/**
 * KiCad's own design and electrical rules are not in the catalog. Their explanation starts with a
 * title, as in "Title (values). Consequence", which the board report shows as well.
 */
function explainedTitle(finding: Found): string | undefined {
  if (stepsOf(finding).length === 0) return undefined;
  const description = textOf(finding.fix?.description, "");
  const end = [description.indexOf(" ("), description.indexOf(". ")].filter((at) => at > 0);
  return end.length > 0 ? description.slice(0, Math.min(...end)) : undefined;
}

function severityOf(value: unknown): Severity {
  return SEVERITIES.find((severity) => severity === value) ?? "info";
}

/** The findings of one check, grouped by rule and ordered worst first, small enough to read in a chat. */
export function summarizeFindings(json: string): CheckSummary {
  const result = JSON.parse(json) as { findings?: Found[]; notChecked?: Array<{ ruleId?: unknown }> };
  const titles = new Map(catalogRules.map((rule) => [rule.id, rule.title]));
  const problems: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  const rules = new Map<string, RuleSummary>();
  for (const finding of result.findings ?? []) {
    const ruleId = textOf(finding.ruleId, "unknown");
    const severity = severityOf(finding.severity);
    problems[severity] += 1;
    const rule = rules.get(ruleId) ?? {
      ruleId,
      title: titles.get(ruleId) ?? explainedTitle(finding) ?? readableId(ruleId),
      severity,
      count: 0,
      howToFix: stepsOf(finding),
      examples: [],
    };
    rule.count += 1;
    if (rule.examples.length < EXAMPLES_SHOWN) {
      const path = textOf(finding.resource?.path, ".");
      const where = path === "." ? "" : ` (${path})`;
      rule.examples.push(`${textOf(finding.message, "")}${where}`.slice(0, 240));
    }
    rules.set(ruleId, rule);
  }
  const ordered = [...rules.values()].sort(
    (a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) || b.count - a.count,
  );
  return {
    verdict: verdictOf(problems),
    problems,
    rules: ordered.slice(0, RULES_SHOWN),
    moreRules: Math.max(0, ordered.length - RULES_SHOWN),
    notChecked: (result.notChecked ?? []).map((entry) => textOf(entry.ruleId, "unknown")),
  };
}
