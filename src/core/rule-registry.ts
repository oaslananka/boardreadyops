import type { IngestionCapabilities } from "@boardreadyops/contracts";
import type { RuleContext } from "./context.js";
import { type FailOn, type Finding, type Severity, severityRankValue } from "./findings.js";

/**
 * What a rule protects against, grounded in this repo's own rule-group split
 * (`src/rules/{bom,design,drc,erc,firmware,manufacturing,pinmap,release}`) and the
 * "dfa"/"dfm" tags already used on manufacturing rules:
 * - "electrical": schematic/PCB/firmware-pin electrical correctness (DRC/ERC delegation,
 *   pinmap net checks, firmware pin contracts).
 * - "manufacturability" (DFM): whether the board/output package can be fabricated as designed.
 * - "assembly" (DFA): whether the board/BOM can be placed and assembled correctly.
 * - "testability" (DFT): in-circuit/functional test access.
 * - "sourcing": BOM supply-chain, compliance, and part-identity risk.
 * - "release": release process and traceability metadata.
 * - "unclassified": no classification is available (used only for rules loaded from a
 *   third-party plugin, whose `PluginRuleMetadata` contract does not yet carry this field).
 */
export type RuleCategory =
  | "electrical"
  | "manufacturability"
  | "assembly"
  | "testability"
  | "sourcing"
  | "release"
  | "unclassified";

/**
 * How a finding is derived:
 * - "exact": a deterministic presence/absence, equality, count, or membership check, or a
 *   normalized diagnostic delegated to an external tool (KiCad DRC/ERC).
 * - "heuristic": inferred from free-text pattern matching, naming/library conventions, or a
 *   weighted score, and can be legitimately overridden by a human's judgment.
 * - "unclassified": no classification is available (plugin-loaded rules only, see RuleCategory).
 */
export type RuleEvidenceType = "exact" | "heuristic" | "unclassified";

/**
 * How directly a user can resolve a finding raised by this rule:
 * - "manual": the finding names a concrete artifact/field to edit directly.
 * - "assisted": BoardReadyOps only normalizes an external tool's diagnostic (KiCad DRC/ERC);
 *   rules never edit KiCad files themselves, and the concrete remedy must be found in that tool.
 * - "none": the finding is informational/advisory, or an aggregate signal with no single
 *   corrective edit (fix the underlying findings, or accept the risk).
 * - "unclassified": no classification is available (plugin-loaded rules only, see RuleCategory).
 */
export type RuleFixability = "manual" | "assisted" | "none" | "unclassified";

/**
 * Whether a rule's pass/fail condition depends on manufacturer/CM capability data:
 * - "manufacturer-specific": resolves a named vendor profile (`src/vendor/profiles.ts`).
 * - "profile-specific": the threshold is a project-configured fabrication/assembly capability
 *   value that commonly varies by manufacturer, without a formal vendor profile lookup.
 * - "none": the check is manufacturer-agnostic.
 * - "unclassified": no classification is available (plugin-loaded rules only, see RuleCategory).
 */
export type RuleVendorDependence = "manufacturer-specific" | "profile-specific" | "none" | "unclassified";

type RequiredCapability = keyof IngestionCapabilities;

export interface RuleMetadata {
  id: string;
  title: string;
  description: string;
  rationale: string;
  defaultSeverity: Severity;
  appliesTo: string[];
  configKeys: string[];
  kicadVersions: ("9" | "10" | "future")[];
  tags: string[];
  category: RuleCategory;
  evidenceType: RuleEvidenceType;
  fixability: RuleFixability;
  vendorDependence: RuleVendorDependence;
  docUrl?: string;
  /** The rule only runs when the configuration has `enabled: true` for it. */
  optIn?: boolean | undefined;
  requiresNetlist?: boolean | undefined;
  requiredCapabilities?: RequiredCapability[] | undefined;
}

export type RuleClassification = Pick<RuleMetadata, "category" | "evidenceType" | "fixability" | "vendorDependence">;

/**
 * Named (category, evidenceType, fixability, vendorDependence) presets for the built-in rules.
 * Many rules genuinely share the same classification (e.g. every firmware pin-contract rule is
 * an exact, manually-fixed electrical check with no vendor dependence), so rule definitions spread
 * a preset (`...RULE_CLASSIFICATIONS.electricalContract`) instead of repeating the four field
 * literals -- one place to read what each combination means, and no duplicated boilerplate across
 * the 44 rule files that construct `RuleMetadata`.
 */
export const RULE_CLASSIFICATIONS = {
  /** BOM field carries free-text that is pattern-matched for a specific risk signal. */
  sourcingHeuristic: {
    category: "sourcing",
    evidenceType: "heuristic",
    fixability: "manual",
    vendorDependence: "none",
  },
  /** BOM field presence/equality check with a deterministic sourcing remedy. */
  sourcingPresence: {
    category: "sourcing",
    evidenceType: "exact",
    fixability: "manual",
    vendorDependence: "none",
  },
  /** A weighted aggregate score; fix the constituent per-row findings, not the score itself. */
  sourcingAggregateHeuristic: {
    category: "sourcing",
    evidenceType: "heuristic",
    fixability: "none",
    vendorDependence: "none",
  },
  /** Absence-of-data is itself the signal; there is no local edit that resolves "unknown". */
  sourcingAbsenceSignal: {
    category: "sourcing",
    evidenceType: "exact",
    fixability: "none",
    vendorDependence: "none",
  },
  /** BOM/PCB/schematic identity or population-state consistency needed for correct assembly. */
  assemblyDataConsistency: {
    category: "assembly",
    evidenceType: "exact",
    fixability: "manual",
    vendorDependence: "none",
  },
  /** Assembly coverage/count threshold that commonly varies by contract manufacturer. */
  assemblyCapabilityThreshold: {
    category: "assembly",
    evidenceType: "exact",
    fixability: "manual",
    vendorDependence: "profile-specific",
  },
  /** Deterministic presence/format check on a fabrication-facing artifact. */
  manufacturabilityPresence: {
    category: "manufacturability",
    evidenceType: "exact",
    fixability: "manual",
    vendorDependence: "none",
  },
  /** Fabrication capability threshold that commonly varies by manufacturer/process. */
  manufacturabilityCapabilityThreshold: {
    category: "manufacturability",
    evidenceType: "exact",
    fixability: "manual",
    vendorDependence: "profile-specific",
  },
  /** Resolves a named vendor profile (src/vendor/profiles.ts) rather than a generic threshold. */
  manufacturabilityVendorProfile: {
    category: "manufacturability",
    evidenceType: "exact",
    fixability: "manual",
    vendorDependence: "manufacturer-specific",
  },
  /** Naming/library-convention inference with a specific, actionable remedy. */
  manufacturabilityHeuristic: {
    category: "manufacturability",
    evidenceType: "heuristic",
    fixability: "manual",
    vendorDependence: "none",
  },
  /** Density-based advisory reminder with no single identified defect to fix. */
  manufacturabilityHeuristicAdvisory: {
    category: "manufacturability",
    evidenceType: "heuristic",
    fixability: "none",
    vendorDependence: "none",
  },
  /** In-circuit/functional test-access coverage threshold, commonly CM/test-house specific. */
  testabilityCapabilityThreshold: {
    category: "testability",
    evidenceType: "exact",
    fixability: "manual",
    vendorDependence: "profile-specific",
  },
  /** KiCad DRC/ERC delegation: BoardReadyOps only normalizes the diagnostic, never edits files. */
  electricalDelegatedTool: {
    category: "electrical",
    evidenceType: "exact",
    fixability: "assisted",
    vendorDependence: "none",
  },
  /** Pinmap/firmware-contract net or pin equality check with a directly editable remedy. */
  electricalContract: {
    category: "electrical",
    evidenceType: "exact",
    fixability: "manual",
    vendorDependence: "none",
  },
  /** Release/traceability metadata presence or format check. */
  releasePresence: {
    category: "release",
    evidenceType: "exact",
    fixability: "manual",
    vendorDependence: "none",
  },
} as const satisfies Record<string, RuleClassification>;

interface RuleExplanationSection {
  title: string;
  lines: string[];
}

export interface RuleExplanation {
  ruleId: string;
  summary: string;
  sections: RuleExplanationSection[];
}

interface RuleExplainer {
  explain(context: RuleContext): Promise<RuleExplanation>;
}

export interface Rule extends Partial<RuleExplainer> {
  meta: RuleMetadata;
  run(context: RuleContext): Promise<Finding[]>;
}

const registry = new Map<string, Rule>();

export function registerRule(rule: Rule): void {
  if (registry.has(rule.meta.id)) {
    throw new Error(`Duplicate rule id: ${rule.meta.id}`);
  }
  registry.set(rule.meta.id, rule);
}

export function listRules(): Rule[] {
  return [...registry.values()].sort((a, b) => a.meta.id.localeCompare(b.meta.id));
}

export function clearRulesForTests(): void {
  registry.clear();
}

export interface RuleCategorySummary {
  category: RuleCategory;
  total: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  info: number;
}

const knownCategories: Exclude<RuleCategory, "unclassified">[] = [
  "electrical",
  "manufacturability",
  "assembly",
  "testability",
  "sourcing",
  "release",
];

function emptyCategorySummary(category: RuleCategory): RuleCategorySummary {
  return { category, total: 0, critical: 0, high: 0, medium: 0, low: 0, info: 0 };
}

/**
 * Groups findings by their rule's registered `category` and rolls up severity counts per
 * category -- the data behind per-domain readiness score cards (run page, PR comment). Every
 * known category is always present, zeroed when it has no findings, so a clean domain reads as
 * "checked and clean" rather than silently missing. `unclassified` (a finding whose rule id
 * isn't in the registry, e.g. a stale fingerprint from a since-removed plugin rule) only appears
 * when it actually has findings.
 */
export function categorizeFindings(findings: readonly Finding[]): RuleCategorySummary[] {
  const metaById = new Map(listRules().map((rule) => [rule.meta.id, rule.meta]));
  const buckets = new Map<RuleCategory, RuleCategorySummary>(
    knownCategories.map((category) => [category, emptyCategorySummary(category)]),
  );

  for (const finding of findings) {
    // Unregistered KiCad DRC/ERC diagnostics still have a known electrical domain.
    // Do not infer evidence quality or overwrite an explicitly registered category.
    const registeredCategory = metaById.get(finding.ruleId)?.category;
    const category =
      registeredCategory ??
      (finding.ruleId.startsWith("drc.") || finding.ruleId.startsWith("erc.") ? "electrical" : "unclassified");
    const bucket = buckets.get(category) ?? emptyCategorySummary(category);
    bucket.total += 1;
    bucket[finding.severity] += 1;
    buckets.set(category, bucket);
  }

  const order = buckets.has("unclassified") ? [...knownCategories, "unclassified" as const] : knownCategories;
  return order.map((category) => buckets.get(category) ?? emptyCategorySummary(category));
}

export interface FindingEvidenceSummary {
  exact: number;
  heuristic: number;
  unclassified: number;
  /**
   * Rule ids whose findings are severe enough to fail this run, but which do not rest on a
   * measurement. This is the number a reviewer needs and could not previously get: "three
   * findings can stop your release and none of them is something we measured."
   */
  blockingOnInference: readonly string[];
}

/**
 * Splits findings by the kind of evidence their rule rests on.
 *
 * `RuleEvidenceType` has been declared on every built-in rule for some time, carefully documented,
 * and read by nothing except a telemetry field on waiver signals. `shouldFail` looks at severity
 * and suppression alone, so a heuristic finding blocks a release exactly as an exact one does --
 * which is the behaviour #753 argues decides whether a team keeps the gate switched on.
 *
 * This does not change what blocks. It makes the distinction visible first, because flipping the
 * threshold silently would move boards from failing to passing, and nobody should discover that
 * from a release that went out. What a reviewer can see, a team can then decide to enforce.
 */
export function summarizeFindingEvidence(findings: readonly Finding[], failOn: FailOn): FindingEvidenceSummary {
  const metaById = new Map(listRules().map((rule) => [rule.meta.id, rule.meta]));
  const summary = { exact: 0, heuristic: 0, unclassified: 0 };
  const blocking = new Set<string>();
  const threshold = failOn === "never" ? undefined : severityRankValue(failOn);

  for (const finding of findings) {
    const evidenceType = metaById.get(finding.ruleId)?.evidenceType ?? "unclassified";
    summary[evidenceType] += 1;

    if (evidenceType === "exact" || finding.suppressed || finding.severity === "info") continue;
    // A waived or informational finding cannot fail the run, so it is not the reviewer's problem
    // here however it was derived.
    if (threshold !== undefined && severityRankValue(finding.severity) >= threshold) {
      blocking.add(finding.ruleId);
    }
  }

  return { ...summary, blockingOnInference: [...blocking].sort((a, b) => a.localeCompare(b)) };
}

const CAPABILITY_REASONS: Record<keyof IngestionCapabilities, string> = {
  hasNetlistConnectivity: "Input package does not include electrical netlist connectivity.",
  hasBomMapping: "Input package does not include BOM mapping.",
  hasPlatedHoles: "Input package does not include plated hole drill data.",
  hasNonPlatedHoles: "Input package does not include non-plated hole drill data.",
  hasGerberOutlines: "Input package does not include Gerber layer outline data.",
  hasCentroidPlacement: "Input package does not include centroid placement data.",
  hasSchematicHierarchies: "Input package does not include schematic hierarchies.",
};

export function checkRuleCapabilities(
  rule: Rule,
  capabilities?: IngestionCapabilities | undefined,
): { allowed: true } | { allowed: false; reason: string } {
  if (!capabilities) {
    return { allowed: true };
  }

  if (rule.meta.requiresNetlist && !capabilities.hasNetlistConnectivity) {
    return {
      allowed: false,
      reason: CAPABILITY_REASONS.hasNetlistConnectivity,
    };
  }

  if (rule.meta.requiredCapabilities) {
    for (const cap of rule.meta.requiredCapabilities) {
      if (!capabilities[cap]) {
        return {
          allowed: false,
          reason: CAPABILITY_REASONS[cap],
        };
      }
    }
  }

  return { allowed: true };
}
