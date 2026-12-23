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

/**
 * Structural input accepted by the shared run-outcome helpers. Consumers that only hold a
 * partial result (policy evaluation input, release stage input, previous-result comparison)
 * can pass the same shape without importing the full `RunResult`.
 */
export interface RunResultOutcomeInput {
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

export type RunDecision = "pass" | "fail" | "error";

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
export function notCheckedWarning(entry: NotCheckedRule): string {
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
>(
  summary: S,
  readiness: R,
  notChecked: readonly NotCheckedRule[],
): {
  summary: S & { failed: boolean };
  readiness: R & { status: "blocked"; warnings: string[] };
} {
  if (notChecked.length === 0) {
    // Unchanged inputs; the intersection in the signature documents that the
    // non-pass outcome only applies when a rule could not run.
    return {
      summary: summary as S & { failed: boolean },
      readiness: readiness as R & { status: "blocked"; warnings: string[] },
    };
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

/**
 * Normalizes a result that may have been built without the shared outcome application
 * (manually constructed results, legacy copies). When any rule could not run, the
 * result is marked non-pass: `summary.failed = true`, `status = "failed"`, and the
 * readiness becomes "blocked" with a warning per not-checked rule. A result without
 * not-checked entries is returned unchanged.
 */
export function applyRunNotCheckedOutcome(result: RunResult): RunResult {
  if (!hasNotChecked(result)) return result;
  const notChecked = notCheckedList(result);
  const summary = { ...result.summary, failed: true };
  const readiness = result.readiness
    ? {
        ...result.readiness,
        status: "blocked" as const,
        warnings: [...result.readiness.warnings, ...notCheckedWarningList(notChecked)],
      }
    : undefined;
  return {
    ...result,
    status: "failed",
    summary,
    ...(readiness ? { readiness } : {}),
  };
}
