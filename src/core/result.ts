import type { BomRiskSummary } from "./bom-risk.js";
import type { ReleaseMode } from "./config.types.js";
import type { ProjectContext } from "./context.js";
import type { FabricationSnapshot } from "./diff/fabrication.js";
import type { HardwareImpactV1 } from "./diff/hardware-impact.types.js";
import type { Finding, FindingSummary } from "./findings.js";
import type { FirmwareSnapshot } from "./firmware.js";
import type { LoadedPlugin } from "./plugin-loader.js";
import type { PolicyEvaluation } from "./policy.js";
import type { ReadinessScore } from "./readiness.js";
import type { FindingEvidenceSummary, RuleCategorySummary } from "./rule-registry.js";
import type { WaiverStatus } from "./waivers.js";

/**
 * One component of a project's BOM.
 *
 * Deliberately narrower than a resolved BOM row: it omits `raw`, which echoes every column of
 * the source CSV, including internal cost, supplier, or notes columns a team may not intend
 * to publish in a report artifact. Mirrors the lean shape `fabrication.bom` already uses.
 */
export interface ProjectBomComponent {
  reference: string;
  value?: string | undefined;
  footprint?: string | undefined;
  manufacturer?: string | undefined;
  mpn?: string | undefined;
  lifecycle?: string | undefined;
  dnp?: boolean | undefined;
  quantity?: number | undefined;
  identityKey?: string | undefined;
}

/** The component rows resolved for one KiCad project, as the BOM rules saw them. */
export interface ProjectBom {
  project: string;
  /** Product/release criticality already configured for this project at capture time. */
  releaseMode?: ReleaseMode | undefined;
  components: ProjectBomComponent[];
}

/** A rule that could not be executed, recorded instead of aborting the run. */
export interface NotCheckedRule {
  ruleId: string;
  project: string;
  message: string;
}

/**
 * Narrows a resolved BOM row to the publishable component fields.
 *
 * Takes the row structurally rather than importing `BomRow`: `core` may not depend on `bom`
 * under the layering rules that scripts/verify-structure.mjs enforces.
 */
export function projectBomComponent(row: ProjectBomComponent): ProjectBomComponent {
  return {
    reference: row.reference,
    ...(row.value === undefined ? {} : { value: row.value }),
    ...(row.footprint === undefined ? {} : { footprint: row.footprint }),
    ...(row.manufacturer === undefined ? {} : { manufacturer: row.manufacturer }),
    ...(row.mpn === undefined ? {} : { mpn: row.mpn }),
    ...(row.lifecycle === undefined ? {} : { lifecycle: row.lifecycle }),
    ...(row.dnp === undefined ? {} : { dnp: row.dnp }),
    ...(row.quantity === undefined ? {} : { quantity: row.quantity }),
    ...(row.identityKey === undefined ? {} : { identityKey: row.identityKey }),
  };
}

export interface RunResult {
  schemaVersion: 1;
  tool: {
    name: "boardreadyops";
    version: string;
  };
  status?: "passed" | "failed" | undefined;
  exitCode?: number | undefined;
  releaseMode?: ReleaseMode | undefined;
  summary: FindingSummary;
  categoryBreakdown?: RuleCategorySummary[] | undefined;
  /** What the findings rest on: measured versus inferred, and which inferences can block. */
  evidence?: FindingEvidenceSummary | undefined;
  readiness?: ReadinessScore | undefined;
  bomRisk?: BomRiskSummary | undefined;
  policy?: PolicyEvaluation | undefined;
  waivers?: { active: WaiverStatus[]; expired: WaiverStatus[] } | undefined;
  projects: ProjectContext[];
  boms?: ProjectBom[] | undefined;
  findings: Finding[];
  fabrication: FabricationSnapshot;
  /**
   * Firmware dependencies declared in the tree, when any manifest was found.
   *
   * Absent rather than empty when there is no firmware in the project, so a consumer can tell "no
   * firmware here" from "firmware with nothing in it". See #785.
   */
  firmware?: FirmwareSnapshot | undefined;
  hardwareImpact?: HardwareImpactV1 | undefined;
  plugins?: LoadedPlugin[] | undefined;
  generatedAt: string;
  /** Rules that could not run, recorded as "not checked" entries. */
  notChecked?: NotCheckedRule[] | undefined;
}
