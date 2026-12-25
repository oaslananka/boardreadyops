import { isMissingOutputsPresentFinding } from "../rules/manufacturing/outputs-present.js";
import { compareCodePoints } from "../util/strings.js";
import type { BoardReadyOpsConfig, RuleConfig } from "./config.js";
import type { RuleProfileId } from "./context.js";
import { createFinding, type Finding, fingerprintFor } from "./findings.js";

export type { RuleProfileId };

export interface RuleProfileMetadata {
  id: RuleProfileId;
  name: string;
}

export interface RuleProfileDefinition extends RuleProfileMetadata {
  configure: (config: BoardReadyOpsConfig) => BoardReadyOpsConfig;
  transformFindings: (findings: Finding[]) => Finding[];
}

export interface RuleProfileResolutionInput {
  configured: boolean;
  explicitReleaseMode: boolean;
  override?: RuleProfileId | undefined;
  /** The profile that the settings file names. */
  chosen?: RuleProfileId | undefined;
}

const FIRST_RUN_OUTPUTS = ["gerber", "drill", "position", "bom"];

const PRESENCE_RULES = new Set(["manufacturing.fab-notes", "release.changelog-present", "release.revision-set"]);

const GROUPED_MPN_FINGERPRINT_MESSAGE = "Missing manufacturer part number";
const REFERENCE_COLLATOR = new Intl.Collator("en", { numeric: true });
const MAX_REFERENCE_LENGTH = 64;
const MAX_DETAIL_REFERENCES = 200;
const MAX_MESSAGE_REFERENCES = 8;

const standardProfile: RuleProfileDefinition = {
  id: "standard",
  name: "Standard",
  configure: (config) => config,
  transformFindings: (findings) => findings,
};

const firstRunProfile: RuleProfileDefinition = {
  id: "first-run",
  name: "First-run default",
  configure: configureFirstRunProfile,
  transformFindings: transformFirstRunFindings,
};

/** The same checks, under a name that does not claim that the project has no settings. */
const chosenFirstRunProfile: RuleProfileDefinition = { ...firstRunProfile, name: "First-run (chosen in settings)" };

const profiles = new Map<RuleProfileId, RuleProfileDefinition>([
  ["standard", standardProfile],
  ["first-run", firstRunProfile],
]);

export function resolveRuleProfile(input: RuleProfileResolutionInput): RuleProfileDefinition {
  if (input.override !== undefined) {
    return getRuleProfile(input.override);
  }
  if (input.explicitReleaseMode) {
    return standardProfile;
  }
  if (input.chosen !== undefined) {
    return input.chosen === "first-run" ? chosenFirstRunProfile : standardProfile;
  }
  return input.configured ? standardProfile : firstRunProfile;
}

export function ruleProfileMetadata(profile: RuleProfileDefinition): RuleProfileMetadata {
  return { id: profile.id, name: profile.name };
}

export function applyRuleProfileConfig(
  config: BoardReadyOpsConfig,
  profile: RuleProfileDefinition,
): BoardReadyOpsConfig {
  return profile.configure(config);
}

export function applyRuleProfileFindings(profile: RuleProfileDefinition, findings: Finding[]): Finding[] {
  return profile.transformFindings(findings);
}

function getRuleProfile(id: RuleProfileId): RuleProfileDefinition {
  const profile = profiles.get(id);
  if (!profile) {
    throw new TypeError(`Unknown rule profile: ${String(id)}`);
  }
  return profile;
}

function configureFirstRunProfile(config: BoardReadyOpsConfig): BoardReadyOpsConfig {
  const existing = config.rules?.["manufacturing.outputs-present"];
  const ruleConfig = isRuleConfig(existing) ? existing : {};
  const configuredRequired = Array.isArray(ruleConfig.required)
    ? ruleConfig.required.filter((entry): entry is string => typeof entry === "string")
    : [];
  return {
    ...config,
    rules: {
      ...config.rules,
      "manufacturing.outputs-present": {
        ...ruleConfig,
        enabled: true,
        required: [...new Set([...configuredRequired, ...FIRST_RUN_OUTPUTS])],
      },
    },
  };
}

function isRuleConfig(value: unknown): value is RuleConfig {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function transformFirstRunFindings(findings: Finding[]): Finding[] {
  const transformed: Finding[] = [];
  const missingMpnByProject = new Map<string, [Finding, ...Finding[]]>();
  for (const finding of findings) {
    if (finding.ruleId === "bom.missing-mpn") {
      addMissingMpnFinding(missingMpnByProject, finding);
      continue;
    }
    transformed.push(downgradePresenceFinding(finding));
  }
  for (const [project, group] of missingMpnByProject) {
    transformed.push(groupedMissingMpnFinding(project, group));
  }
  return transformed;
}

function addMissingMpnFinding(groups: Map<string, [Finding, ...Finding[]]>, finding: Finding): void {
  const key = finding.project ?? "";
  const group = groups.get(key);
  if (group) {
    group.push(finding);
  } else {
    groups.set(key, [finding]);
  }
}

function downgradePresenceFinding(finding: Finding): Finding {
  if (finding.ruleId === "manufacturing.outputs-present") {
    return isMissingOutputsPresentFinding(finding) ? toInfo(finding) : finding;
  }
  if (finding.ruleId === "manufacturing.package-completeness") {
    return typeof finding.details?.missingCategory === "string" ? toInfo(finding) : finding;
  }
  if (finding.ruleId === "release.artifact-provenance") {
    return finding.details?.status === "missing" ? toInfo(finding) : finding;
  }
  return PRESENCE_RULES.has(finding.ruleId) ? toInfo(finding) : finding;
}

function toInfo(finding: Finding): Finding {
  return { ...finding, severity: "info" };
}

function compareReferences(left: string, right: string): number {
  return REFERENCE_COLLATOR.compare(left, right) || compareCodePoints(left, right);
}

function groupedMissingMpnFinding(project: string, group: [Finding, ...Finding[]]): Finding {
  const [first] = group;
  const uniqueReferences = [...new Set(group.map(referenceFromFinding))].sort(compareReferences);
  const references = uniqueReferences.slice(0, MAX_DETAIL_REFERENCES);
  const message = groupedMpnMessage(references, uniqueReferences.length);
  const resource: Finding["resource"] = project.length > 0 ? { path: project, kind: "project" } : first.resource;
  const fingerprint = fingerprintFor({
    ruleId: "bom.missing-mpn",
    severity: "low",
    message: GROUPED_MPN_FINGERPRINT_MESSAGE,
    ...(project.length > 0 ? { project } : {}),
    resource,
  });
  return createFinding({
    ruleId: "bom.missing-mpn",
    severity: "low",
    message,
    ...(project.length > 0 ? { project } : {}),
    resource,
    details: { references, total: uniqueReferences.length },
    fingerprint,
    ...(first.references ? { references: first.references } : {}),
    ...(first.fix ? { fix: first.fix } : {}),
    ...(first.confidence ? { confidence: first.confidence } : {}),
  });
}

function groupedMpnMessage(references: string[], totalReferences: number): string {
  const shown = references.slice(0, MAX_MESSAGE_REFERENCES);
  const noun = totalReferences === 1 ? "component is" : "components are";
  const remaining = totalReferences - shown.length;
  const suffix = remaining > 0 ? `, and ${remaining} more` : "";
  return `${totalReferences} ${noun} missing an MPN: ${shown.join(", ")}${suffix}.`;
}

function referenceFromFinding(finding: Finding): string {
  const value = finding.details?.reference;
  return typeof value === "string" ? sanitizeProfileReference(value) : "unknown";
}

export function sanitizeProfileReference(value: unknown): string {
  if (typeof value !== "string") {
    return "unknown";
  }
  const cleaned = replaceControlCharacters(value).replace(/\s+/g, " ").trim();
  const bounded = Array.from(cleaned).slice(0, MAX_REFERENCE_LENGTH).join("");
  return bounded.length > 0 ? bounded : "unknown";
}

function replaceControlCharacters(value: string): string {
  return [...value].map((char) => (isControlCode(char.codePointAt(0) ?? 0) ? " " : char)).join("");
}

function isControlCode(code: number): boolean {
  return code <= 0x1f || (code >= 0x7f && code <= 0x9f) || code === 0x2028 || code === 0x2029;
}
