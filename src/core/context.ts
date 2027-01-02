import type { IngestionCapabilities } from "@boardreadyops/contracts";
import type { BoardReadyOpsConfig } from "./config.js";
import type { ReleaseMode } from "./config.types.js";
import type { FailOn } from "./findings.js";
import type { Logger } from "./logger.js";

export type RuleProfileId = "standard" | "first-run";
type RunMode = "warn" | "enforce";
type ExecutionPolicy = "safe" | "standard";

export interface ProjectContext {
  projectFile: string;
  root: string;
  schematicFiles: string[];
  boardFiles: string[];
  jobsetFiles: string[];
  capabilities?: IngestionCapabilities | undefined;
}

/** Whether a rule looked at a project. Rules that failed are in the `notChecked` list of the result instead. */
export interface RuleCheck {
  ruleId: string;
  project: string;
  state: "ran" | "no-input" | "off" | "opt-in" | "not-selected";
  /** For "no-input": what the check would have needed. */
  reason?: string | undefined;
}

export interface PipelineOptions {
  cwd: string;
  path: string;
  project: string | undefined;
  config: string | undefined;
  mode: RunMode;
  executionPolicy?: ExecutionPolicy | undefined;
  releaseMode?: ReleaseMode | undefined;
  ruleProfileOverride?: RuleProfileId | undefined;
  requireKicad: boolean;
  kicadCli: string | undefined;
  bom: string | undefined;
  pinmap: string | undefined;
  variant: string | undefined;
  concurrency: number;
  failOn: FailOn;
  gate: string | undefined;
  gateAutoDetected?: boolean;
  rules: string[];
  skips: string[];
  ignoreBaseline: boolean;
  annotations: boolean;
  quiet: boolean;
  verbose: boolean;
  color: "auto" | "always" | "never";
  signal?: AbortSignal;
  /**
   * Evaluation clock for date-sensitive checks (waiver and suppression expiry).
   * Deterministic callers such as scenario tests pin it explicitly; when omitted,
   * each check uses the current time, as before.
   */
  now?: Date | undefined;
  /** Called once per project and rule, for reports that list what was covered. */
  onCheck?: ((check: RuleCheck) => void) | undefined;
  /** Called after every rule with the number of finished rules and of all rules. */
  onProgress?: ((done: number, total: number) => void) | undefined;
  notificationLinks?: {
    reportUrl?: string | undefined;
    runUrl?: string | undefined;
  };
}

export interface RuleContext {
  root: string;
  projects: ProjectContext[];
  config: BoardReadyOpsConfig;
  options: PipelineOptions;
  logger: Logger;
  /** A rule that found nothing to judge says why, so that it is not listed as passed. */
  nothingToCheck?: ((reason: string) => void) | undefined;
}
