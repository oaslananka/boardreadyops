import type { FabricationDiff } from "../../core/diff/fabrication.js";
import type { Finding, Severity } from "../../core/findings.js";
import type { RunResult } from "../../core/result.js";
import { t } from "../../i18n/t.js";
import { outputChangeSummary } from "../fabrication-summary.js";
import type { BoardPageEvidence } from "./types.js";

type Rows = BoardPageEvidence["rows"];

export interface ReportArtifact {
  label: string;
  href: string;
}

const SEVERITIES: readonly Severity[] = ["critical", "high", "medium", "low", "info"];
const READINESS = { ready: "Ready", "at-risk": "At risk", blocked: "Blocked" } as const;
const MAX_NEW_FINDINGS = 10;

/** Everything a release record needs besides the problems themselves. */
export function evidenceSections(
  result: RunResult,
  artifacts: readonly ReportArtifact[],
  changes: FabricationDiff | undefined,
): BoardPageEvidence[] {
  const sections: BoardPageEvidence[] = [
    { title: "This run", rows: runRows(result) },
    { title: "Problems in each project", rows: projectRows(result) },
    { title: "Release readiness", rows: readinessRows(result) },
    { title: "Accepted problems", rows: waiverRows(result) },
    ...(changes ? changeSections(changes) : []),
  ];
  if (artifacts.length > 0) {
    sections.push({
      title: "Other files of this run",
      rows: [],
      links: artifacts.map((artifact) => [artifact.label, artifact.href]),
    });
  }
  return sections.filter((section) => section.rows.length > 0 || section.links !== undefined);
}

function runRows(result: RunResult): Rows {
  const rows: Rows = [
    ["Problems", severityText(result.findings)],
    ["Limit for this run", result.summary.failed ? "Not met" : "Met"],
  ];
  if (result.policy) {
    rows.push(["Release policy", result.policy.status === "fail" ? "Not met" : "Met"]);
    for (const rule of result.policy.rules) rows.push([`Policy ${rule.id}`, rule.message]);
  }
  if (result.ruleProfile?.id === "first-run") rows.push(["Settings", t("report.ruleProfile.firstRunNotice")]);
  return rows;
}

/** "5: 1 high, 4 low", or "0". */
function severityText(findings: readonly Finding[]): string {
  const parts = SEVERITIES.map((severity) => ({
    severity,
    count: findings.filter((finding) => finding.severity === severity).length,
  })).filter((entry) => entry.count > 0);
  if (parts.length === 0) return "0";
  const counts = parts.map((entry) => `${entry.count} ${entry.severity}`).join(", ");
  return `${findings.length}: ${counts}`;
}

function projectRows(result: RunResult): Rows {
  if (result.projects.length < 2) return [];
  const byProject = new Map<string, Finding[]>(result.projects.map((project) => [project.projectFile, []]));
  for (const finding of result.findings) {
    const name = finding.project ?? "No project";
    const findings = byProject.get(name) ?? [];
    findings.push(finding);
    byProject.set(name, findings);
  }
  return [...byProject].map(([name, findings]) => [name, severityText(findings)]);
}

function readinessRows(result: RunResult): Rows {
  const readiness = result.readiness;
  if (!readiness) return [];
  return [
    ["State", READINESS[readiness.status]],
    ["Manufacturer profile", readiness.profile ? `${readiness.profile.name} (${readiness.profile.id})` : "None chosen"],
    ["Problems that block a release", String(readiness.blocking)],
    ["Other problems", String(readiness.nonBlocking)],
    ...readiness.evidence.map((entry): [string, string] => [
      `Output ${entry.output}, ${entry.importance}`,
      entry.present ? "Found" : "Missing",
    ]),
    ...readiness.warnings.map((warning): [string, string] => ["Note", warning]),
  ];
}

function waiverRows(result: RunResult): Rows {
  const waivers = [...(result.waivers?.active ?? []), ...(result.waivers?.expired ?? [])];
  return waivers.map((waiver) => {
    const facts = [
      waiver.reason,
      `Owner: ${waiver.owner}`,
      waiver.approvedBy ? `Approved by: ${waiver.approvedBy}` : "",
      waiver.evidence ? `Evidence: ${waiver.evidence}` : "",
      waiver.expires ? `Expires: ${waiver.expires}` : "",
      `State: ${waiverState(waiver)}`,
    ];
    return [waiver.rule, facts.filter(Boolean).join("\n")];
  });
}

function waiverState(waiver: { expired: boolean; stale: boolean }): string {
  if (waiver.expired) return "expired";
  return waiver.stale ? "no longer matches anything" : "active";
}

function changeSections(changes: FabricationDiff): BoardPageEvidence[] {
  const added = changes.findings.added;
  const more = added.length - MAX_NEW_FINDINGS;
  return [
    { title: "Parts changed since the previous release", rows: partRows(changes.bom) },
    {
      title: "Files changed since the previous release",
      rows: changes.outputs.map((output) => [
        output.kind,
        [output.status, outputChangeSummary(output)].filter(Boolean).join(": "),
      ]),
    },
    {
      title: "New problems since the previous release",
      rows: [
        ...added
          .slice(0, MAX_NEW_FINDINGS)
          .map((finding): [string, string] => [finding.ruleId, `${finding.severity}: ${finding.message}`]),
        ...(more > 0 ? [["More", `${more} further new problems are in the list`] satisfies [string, string]] : []),
      ],
    },
  ];
}

function partRows(bom: FabricationDiff["bom"]): Rows {
  if (bom.addedCount + bom.removedCount + bom.changedCount === 0) return [["Parts list", "No changes"]];
  const rows = bom.rows.map((row): [string, string] => [
    row.reference,
    `${row.status}: ${row.previous || "nothing"} → ${row.current || "nothing"}`,
  ]);
  return bom.truncated ? [...rows, ["More", "Further parts changed; the list is shortened"]] : rows;
}
