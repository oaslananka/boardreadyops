import type { BomRiskSummary } from "../core/bom-risk.js";
import type { ReleaseMode } from "../core/config.types.js";
import type { Finding, Severity } from "../core/findings.js";
import type { RunResult } from "../core/result.js";
import type { RuleCategory } from "../core/rule-registry.js";
import { type Locale, t } from "../i18n/t.js";
import { stickyMarker } from "./markdown.js";

export interface ReviewReportLink {
  label: string;
  url: string;
}

const SEVERITY_ORDER: Severity[] = ["critical", "high", "medium", "low", "info"];
const TOP_PER_SEVERITY = 3;

/**
 * Render a compact, app-style release-review comment: a single decision line, a severity
 * breakdown, the top findings grouped by severity, report links, and install guidance.
 * Shares the sticky marker with the full Markdown report so the Action upserts one comment.
 */
export function formatReviewComment(
  result: RunResult,
  reports: ReviewReportLink[] = [],
  locale: Locale = "en",
): string {
  const lines: string[] = [
    stickyMarker,
    "",
    "## BoardReadyOps release review",
    "",
    decisionLine(result),
    ...firstRunNoticeLines(result, locale),
    "",
    ...severityTable(result, locale),
    "",
    ...topFindings(result, locale),
  ];
  const notCheckedSection = formatNotChecked(result);
  if (notCheckedSection.length > 0) {
    lines.push("", ...notCheckedSection);
  }
  if (result.categoryBreakdown) {
    const section = categoryBreakdownSection(result.categoryBreakdown);
    if (section.length > 0) {
      lines.push("", ...section);
    }
  }
  if (result.hardwareImpact) {
    lines.push("", ...hardwareImpactSection(result.hardwareImpact));
  }
  if (result.bomRisk && result.bomRisk.overallRiskScore > 0) {
    lines.push("", ...bomRiskSection(result.bomRisk));
  }
  if (reports.length > 0) {
    lines.push("", "### Reports", ...reports.map((report) => `- [${report.label}](${report.url})`));
  }
  lines.push(
    "",
    "---",
    "Add the BoardReadyOps GitHub Action to post this review on every pull request — see the review app guide for the prototype workflow.",
  );
  return `${lines.join("\n")}\n`;
}

function firstRunNoticeLines(result: RunResult, locale: Locale): string[] {
  if (result.ruleProfile?.id !== "first-run") {
    return [];
  }
  return ["", t("report.ruleProfile.firstRunNotice", {}, locale)];
}

function reviewDecisionFailed(result: RunResult): boolean {
  return result.summary.failed || (result.policy?.enforced === true && result.policy.status === "fail");
}

function decisionLine(result: RunResult): string {
  const failed = reviewDecisionFailed(result);
  const parts: string[] = [
    result.summary.total > 0
      ? `${result.summary.total} finding(s), max severity ${result.summary.maxSeverity}`
      : "no findings",
  ];
  const notCheckedCount = result.notChecked?.length ?? 0;
  if (notCheckedCount > 0) {
    parts.push(`${notCheckedCount} check(s) could not run`);
  }
  if (result.readiness) {
    parts.push(`readiness ${result.readiness.score}/100 (${result.readiness.status})`);
  }
  if (result.policy?.enforced) {
    parts.push(`policy ${result.policy.status}`);
  }
  const modeBadge = result.releaseMode ? `${releaseModeEmoji(result.releaseMode)} ${result.releaseMode} | ` : "";
  return `**Decision: ${failed ? "❌ FAIL" : "✅ PASS"}** — ${modeBadge}${parts.join("; ")}`;
}

const RELEASE_MODE_EMOJI: Record<ReleaseMode, string> = {
  prototype: "🔬",
  pilot: "🧪",
  production: "🏭",
};

function releaseModeEmoji(mode: ReleaseMode): string {
  return RELEASE_MODE_EMOJI[mode];
}

function severityTable(result: RunResult, locale: Locale): string[] {
  const rows: string[] = ["| Severity | Count |", "| --- | ---: |"];
  for (const severity of SEVERITY_ORDER) {
    const count = result.summary[severity];
    if (severity === "info" && count === 0) {
      continue;
    }
    rows.push(`| ${severityLabel(severity, locale)} | ${count} |`);
  }
  return rows;
}

function topFindings(result: RunResult, locale: Locale): string[] {
  if (result.findings.length === 0) {
    return ["No blocking findings — this board is ready for the next release step."];
  }
  const lines: string[] = ["### Top findings"];
  for (const severity of SEVERITY_ORDER) {
    const group = result.findings.filter((finding) => finding.severity === severity);
    if (group.length === 0) {
      continue;
    }
    lines.push("", `**${severityLabel(severity, locale)}** (${group.length})`);
    for (const finding of group.slice(0, TOP_PER_SEVERITY)) {
      lines.push(`- \`${finding.ruleId}\` — ${finding.message} (${location(finding)})`);
    }
    if (group.length > TOP_PER_SEVERITY) {
      lines.push(`- …and ${group.length - TOP_PER_SEVERITY} more.`);
    }
  }
  return lines;
}

function formatNotChecked(result: RunResult): string[] {
  const entries = result.notChecked ?? [];
  if (entries.length === 0) return [];
  const grouped = new Map<string, { project: string; message: string; ruleIds: string[] }>();
  for (const entry of entries) {
    const key = `${entry.project}\0${entry.message}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.ruleIds.push(entry.ruleId);
    } else {
      grouped.set(key, { project: entry.project, message: entry.message, ruleIds: [entry.ruleId] });
    }
  }
  const lines: string[] = ["### Not checked"];
  for (const group of grouped.values()) {
    const rules = group.ruleIds.map((id) => `\`${escapeCommentCode(id)}\``).join(", ");
    lines.push(`- ${escapeCommentText(group.message)} — ${rules} (\`${escapeCommentCode(group.project)}\`)`);
  }
  return lines;
}

function escapeCommentText(value: string): string {
  return value
    .replaceAll(/[\r\n]+/g, " ")
    .replaceAll("&", "&amp;")
    .replaceAll("\\", "&#92;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("[", "&#91;")
    .replaceAll("]", "&#93;")
    .replaceAll("@", "&#64;")
    .replaceAll("://", ":&#8203;//");
}

function escapeCommentCode(value: string): string {
  return value.replace(/[\r\n`]+/g, " ").trim();
}

function location(finding: Finding): string {
  const line = finding.location?.line ? `:${finding.location.line}` : "";
  return `\`${finding.resource.path}${line}\``;
}

function severityLabel(severity: Severity, locale: Locale): string {
  return t(`severity.${severity}`, {}, locale);
}

const CATEGORY_LABEL: Record<RuleCategory, string> = {
  electrical: "Electrical",
  manufacturability: "Manufacturability (DFM)",
  assembly: "Assembly (DFA)",
  testability: "Testability (DFT)",
  sourcing: "Sourcing / BOM",
  release: "Release",
  unclassified: "Other",
};

/** Only domains with at least one finding, so a comment with mostly-clean domains stays scannable. */
function categoryBreakdownSection(breakdown: NonNullable<RunResult["categoryBreakdown"]>): string[] {
  const withFindings = breakdown.filter((category) => category.total > 0);
  if (withFindings.length === 0) {
    return [];
  }
  const lines = ["### By domain", "", "| Domain | Findings | Blocking |", "| --- | ---: | ---: |"];
  for (const category of withFindings) {
    const blocking = category.critical + category.high;
    lines.push(`| ${CATEGORY_LABEL[category.category]} | ${category.total} | ${blocking} |`);
  }
  return lines;
}

function hardwareImpactSection(impact: NonNullable<RunResult["hardwareImpact"]>): string[] {
  const lines = ["### Hardware impact"];
  if (impact.baseline.status === "unavailable") {
    lines.push(
      "",
      "Exact base SHA evidence unavailable; the current run result is still valid, but no authoritative PR change comparison was produced.",
    );
    return lines;
  }

  const domains = impact.assessment.affectedDomains.length;
  lines.push(
    "",
    `${impact.assessment.materialChange ? "Material change" : "No material change"} · risk ${impact.assessment.riskDirection} · ${domains} affected ${domains === 1 ? "domain" : "domains"}`,
    "",
    "#### Changed facts",
    "",
    ...hardwareImpactFactLines(impact),
    "",
    "#### Impact assessment",
    "",
    `- Risk direction: ${impact.assessment.riskDirection}`,
    `- Material change: ${impact.assessment.materialChange ? "yes" : "no"}`,
    `- Affected domains: ${impact.assessment.affectedDomains.length > 0 ? impact.assessment.affectedDomains.join(", ") : "none"}`,
  );
  return lines;
}

function hardwareImpactFactLines(impact: NonNullable<RunResult["hardwareImpact"]>): string[] {
  const lines: string[] = [];
  const readiness = impact.facts.readiness;
  if (readiness.conclusion?.changed) {
    lines.push(`- Release conclusion: ${readiness.conclusion.previous} → ${readiness.conclusion.current}`);
  }
  if (readiness.scoreDelta !== 0 || readiness.statusChanged) {
    lines.push(
      `- Readiness: ${score(readiness.previousScore)} → ${score(readiness.currentScore)} (${delta(readiness.scoreDelta)})`,
    );
  }
  const findings = impact.facts.findings;
  if (findings.added > 0 || findings.resolved > 0 || (findings.worsened ?? 0) > 0 || (findings.improved ?? 0) > 0) {
    const blocker = blockerSuffix(findings.addedBlocking, "new");
    const resolved = blockerSuffix(findings.resolvedBlocking, "resolved");
    const severityChanges =
      (findings.worsened ?? 0) > 0 || (findings.improved ?? 0) > 0
        ? `; severity ↑${findings.worsened ?? 0} / ↓${findings.improved ?? 0}`
        : "";
    lines.push(`- Findings: +${findings.added} / -${findings.resolved}${blocker}${resolved}${severityChanges}`);
  }
  const bomChanged = impact.facts.bom.added + impact.facts.bom.removed + impact.facts.bom.changed;
  if (bomChanged > 0) {
    lines.push(`- BOM: ${bomChanged} changed ${bomChanged === 1 ? "row" : "rows"}`);
  }
  const outputChanged =
    impact.facts.manufacturing.outputsAdded +
    impact.facts.manufacturing.outputsRemoved +
    impact.facts.manufacturing.outputsChanged;
  if (outputChanged > 0) {
    lines.push(`- Manufacturing: ${outputChanged} changed ${outputChanged === 1 ? "output" : "outputs"}`);
  }
  return lines.length > 0 ? lines : ["- No supported v1 facts changed."];
}

function blockerSuffix(count: number, state: "new" | "resolved"): string {
  if (count <= 0) return "";
  const noun = count === 1 ? "blocker" : "blockers";
  return `; ${count} ${state} ${noun}`;
}

function score(value: number | null): string {
  return value === null ? "n/a" : String(value);
}

function delta(value: number | null): string {
  if (value === null) return "n/a";
  return value > 0 ? `+${value}` : String(value);
}

function bomRiskSection(risk: BomRiskSummary): string[] {
  const atRisk = risk.components.filter((c) => c.riskLevel !== "none");
  const lines: string[] = [
    "### BOM Supply-Chain Risk",
    "",
    `Overall risk score: **${risk.overallRiskScore}/100** (${risk.overallRiskLevel}) — ` +
      `${risk.totalComponents} component(s) evaluated, ${atRisk.length} at risk.`,
  ];
  if (atRisk.length > 0) {
    lines.push("", "| Component | Score | Level | Factors |", "| --- | ---: | --- | --- |");
    for (const c of atRisk) {
      const parts: string[] = [];
      if (c.factors.missingMpn) parts.push("no MPN");
      if (c.factors.missingManufacturer) parts.push("no manufacturer");
      if (c.factors.noSuppliers) parts.push("no suppliers");
      else if (c.factors.singleSourceNoAlternates) parts.push("single source");
      lines.push(`| \`${c.reference}\` | ${c.riskScore} | ${c.riskLevel} | ${parts.join(", ") || "—"} |`);
    }
  }
  return lines;
}
