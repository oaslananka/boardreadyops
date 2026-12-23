import Mustache from "mustache";
import type { BomRiskSummary } from "../core/bom-risk.js";
import type { ReleaseMode } from "../core/config.types.js";
import type { FabricationDiff } from "../core/diff/fabrication.js";
import type { Finding } from "../core/findings.js";
import type { RunResult } from "../core/result.js";
import { type Locale, t } from "../i18n/t.js";
import { outputChangeSummary } from "./fabrication-summary.js";
import { reportFindingContext } from "./finding-context.js";
import prCommentTemplate from "./templates/pr-comment.mustache";
import summaryTemplate from "./templates/summary.mustache";

const stickyMarker = "<!-- boardreadyops:sticky:v1 -->";

export interface MarkdownArtifact {
  label: string;
  url: string;
}

export function formatMarkdown(
  result: RunResult,
  artifacts: MarkdownArtifact[] = [],
  fabrication?: FabricationDiff,
  locale: Locale = "en",
): string {
  // Canonical exact-PR-base impact and the legacy last-run comparison use different baselines.
  // Never display both as though they describe the same change.
  const fabricationView =
    fabrication && !result.hardwareImpact ? formatFabricationDiff(fabrication, locale) : undefined;
  const topFindings = result.findings.slice(0, 10).map(markdownFinding);
  const fixFindings = result.findings
    .filter((finding) => finding.fix)
    .slice(0, 10)
    .map(markdownFinding);
  const plugins = (result.plugins ?? []).map((plugin) => ({
    ...plugin,
    permissionsSummary: plugin.permissions.requested.length > 0 ? plugin.permissions.requested.join(", ") : "none",
  }));
  const bomRiskView = result.bomRisk ? formatBomRisk(result.bomRisk) : undefined;
  const hardwareImpactView = result.hardwareImpact ? formatHardwareImpact(result.hardwareImpact) : undefined;
  // Computed in the pipeline, where the failure threshold lives, and carried on the result the
  // same way `categoryBreakdown` is. Reported, never enforced: `shouldFail` remains the only
  // authority on the verdict, so showing this cannot move a board from failing to passing.
  const evidenceView =
    result.evidence && result.evidence.exact + result.evidence.heuristic + result.evidence.unclassified > 0
      ? { ...result.evidence, hasBlockingOnInference: result.evidence.blockingOnInference.length > 0 }
      : undefined;
  const releaseModeView = result.releaseMode ? formatReleaseMode(result.releaseMode, locale) : undefined;
  const ruleProfileView = result.ruleProfile ? { id: result.ruleProfile.id, name: result.ruleProfile.name } : undefined;
  const notChecked = result.notChecked ?? [];
  return Mustache.render(
    prCommentTemplate,
    {
      ...result,
      hasFindings: result.findings.length > 0,
      topFindings,
      hasFixes: fixFindings.length > 0,
      fixFindings,
      hasArtifacts: artifacts.length > 0,
      hasPlugins: plugins.length > 0,
      plugins,
      artifacts,
      hasFabricationDiff: Boolean(fabricationView),
      fabrication: fabricationView,
      hasHardwareImpact: Boolean(hardwareImpactView),
      hardwareImpact: hardwareImpactView,
      hasEvidence: Boolean(evidenceView),
      evidence: evidenceView,
      hasBomRisk: Boolean(bomRiskView),
      bomRisk: bomRiskView,
      hasReleaseMode: Boolean(releaseModeView),
      releaseModeView,
      hasRuleProfile: Boolean(ruleProfileView),
      ruleProfileView,
      hasNotChecked: notChecked.length > 0,
      notChecked,
      labels: markdownLabels(locale),
    },
    { summary: summaryTemplate },
  );
}

export { stickyMarker };

function formatFabricationDiff(diff: FabricationDiff, locale: Locale) {
  const addedFindings = diff.findings.added.slice(0, 10);
  return {
    ...diff,
    bom: {
      ...diff.bom,
      hasRows: diff.bom.addedCount + diff.bom.removedCount + diff.bom.changedCount > 0,
      rows: diff.bom.rows.map((row) => ({
        ...row,
        previous: row.previous || "-",
        current: row.current || "-",
      })),
    },
    outputs: diff.outputs.map((output) => ({
      ...output,
      summary: outputChangeSummary(output, locale),
    })),
    findings: {
      ...diff.findings,
      hasAdded: diff.findings.added.length > 0,
      added: addedFindings,
      addedTruncated: diff.findings.added.length > addedFindings.length,
      addedRemaining: diff.findings.added.length - addedFindings.length,
      addedRemainingLabel: t(
        "report.moreNewFindings",
        { count: diff.findings.added.length - addedFindings.length },
        locale,
      ),
    },
  };
}

function markdownLabels(locale: Locale): Record<string, string> {
  return {
    artifacts: t("report.artifacts", {}, locale),
    bom: t("report.bom", {}, locale),
    bomDiffTruncated: t("report.bomDiffTruncated", {}, locale),
    bomRiskTitle: t("report.bomRisk.title", {}, locale),
    bomRiskComponents: t("report.bomRisk.components", {}, locale),
    count: t("report.count", {}, locale),
    critical: t("severity.critical", {}, locale),
    current: t("report.current", {}, locale),
    evidenceTitle: t("report.evidence.title", {}, locale),
    evidenceMeasured: t("report.evidence.measured", {}, locale),
    evidenceInferred: t("report.evidence.inferred", {}, locale),
    evidenceBlocking: t("report.evidence.blocking", {}, locale),
    fabricationChanges: t("report.fabricationChanges", {}, locale),
    fix: t("report.fix", {}, locale),
    high: t("severity.high", {}, locale),
    info: t("severity.info", {}, locale),
    low: t("severity.low", {}, locale),
    manufacturingOutputs: t("report.manufacturingOutputs", {}, locale),
    plugins: "Plugins",
    medium: t("severity.medium", {}, locale),
    metric: t("report.metric", {}, locale),
    newFindings: t("report.newFindings", {}, locale),
    noBomChanges: t("report.noBomChanges", {}, locale),
    noFindings: t("report.noFindings", {}, locale),
    notChecked: t("report.notChecked", {}, locale),
    previous: t("report.previous", {}, locale),
    ref: t("report.ref", {}, locale),
    releaseModeTitle: t("report.releaseMode.title", {}, locale),
    reportTitle: t("report.title", {}, locale),
    ruleProfileTitle: t("report.ruleProfile.title", {}, locale),
    status: t("report.status", {}, locale),
    topFindings: t("report.topFindings", {}, locale),
    total: t("report.total", {}, locale),
  };
}

/**
 * The default Action PR comment uses the full Markdown template, not the compact
 * Review formatter. Present existing bounded v1 impact facts there as well.
 * Unavailable exact-base comparisons must never imply a measured risk direction.
 */
function formatHardwareImpact(impact: NonNullable<RunResult["hardwareImpact"]>) {
  const readiness = impact.facts.readiness;
  const conclusion = readiness.conclusion;
  return {
    baseSha: impact.baseline.sha,
    candidateSha: impact.candidate.sha,
    baselineAvailable: impact.baseline.status === "available",
    conclusionChanged: conclusion?.changed === true,
    previousConclusion: conclusion?.previous ?? "n/a",
    currentConclusion: conclusion?.current ?? "n/a",
    previousScore: readiness.previousScore ?? "n/a",
    currentScore: readiness.currentScore ?? "n/a",
    scoreDelta: formatScoreDelta(readiness.scoreDelta),
    findings: impact.facts.findings,
    bom: impact.facts.bom,
    manufacturing: impact.facts.manufacturing,
    hasSeverityChanges: (impact.facts.findings.worsened ?? 0) + (impact.facts.findings.improved ?? 0) > 0,
    severityWorsened: impact.facts.findings.worsened ?? 0,
    severityImproved: impact.facts.findings.improved ?? 0,
    materialChange: impact.assessment.materialChange ? "yes" : "no",
    riskDirection: impact.assessment.riskDirection,
    affectedDomains:
      impact.assessment.affectedDomains.length > 0 ? impact.assessment.affectedDomains.join(", ") : "none",
  };
}

function formatScoreDelta(value: number | null): string {
  if (value === null) return "n/a";
  if (value > 0) return `+${value}`;
  return String(value);
}

function formatBomRisk(risk: BomRiskSummary) {
  const atRiskComponents = risk.components
    .filter((c) => c.riskLevel !== "none")
    .map((c) => {
      const parts: string[] = [];
      if (c.factors.missingMpn) parts.push("no MPN");
      if (c.factors.missingManufacturer) parts.push("no manufacturer");
      if (c.factors.noSuppliers) parts.push("no suppliers");
      else if (c.factors.singleSourceNoAlternates) parts.push("single source");
      return { ...c, factorsSummary: parts.join(", ") || "—" };
    });
  return {
    overallRiskScore: risk.overallRiskScore,
    overallRiskLevel: risk.overallRiskLevel,
    totalComponents: risk.totalComponents,
    atRiskCount: atRiskComponents.length,
    atRiskComponents,
  };
}

function markdownFinding(finding: Finding) {
  return {
    ...finding,
    report: reportFindingContext(finding),
  };
}

const RELEASE_MODE_BADGE: Record<ReleaseMode, string> = {
  prototype: "🔬 Prototype",
  pilot: "🧪 Pilot",
  production: "🏭 Production",
};

function formatReleaseMode(mode: ReleaseMode, locale: Locale) {
  return {
    mode,
    badge: RELEASE_MODE_BADGE[mode],
    description: t(`report.releaseMode.${mode}`, {}, locale),
  };
}
