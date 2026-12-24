import { catalogRules } from "../rule-catalog.js";

const SEVERITIES = ["critical", "high", "medium", "low", "info"] as const;
type Severity = (typeof SEVERITIES)[number];

type RuleSummary = {
  ruleId: string;
  title: string;
  severity: Severity;
  count: number;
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

type Found = { ruleId?: unknown; severity?: unknown; message?: unknown; resource?: { path?: unknown } };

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
    const ruleId = String(finding.ruleId ?? "unknown");
    const severity = severityOf(finding.severity);
    problems[severity] += 1;
    const rule = rules.get(ruleId) ?? { ruleId, title: titles.get(ruleId) ?? ruleId, severity, count: 0, examples: [] };
    rule.count += 1;
    if (rule.examples.length < EXAMPLES_SHOWN) {
      const path = String(finding.resource?.path ?? ".");
      const where = path === "." ? "" : ` (${path})`;
      rule.examples.push(`${String(finding.message ?? "")}${where}`.slice(0, 240));
    }
    rules.set(ruleId, rule);
  }
  const ordered = [...rules.values()].sort(
    (a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) || b.count - a.count,
  );
  const blocking = problems.critical + problems.high;
  const warnings = problems.medium + problems.low;
  return {
    verdict: blocking > 0 ? "fix_before_ordering" : warnings > 0 ? "look_before_ordering" : "nothing_found",
    problems,
    rules: ordered.slice(0, RULES_SHOWN),
    moreRules: Math.max(0, ordered.length - RULES_SHOWN),
    notChecked: (result.notChecked ?? []).map((entry) => String(entry.ruleId ?? "unknown")),
  };
}
