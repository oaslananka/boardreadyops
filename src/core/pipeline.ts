import fs from "node:fs/promises";
import path from "node:path";
import { boardReadyVersion } from "../generated/version.js";
import { dispatchNotifications, notificationPayloadFromResult } from "../notifiers/dispatch.js";
import { registerBuiltInRules } from "../rules/_index.js";
import { loadBomContext } from "../rules/bom/shared.js";
import { captureFabricationSnapshot } from "../rules/fabrication-snapshot.js";
import { captureFirmwareSnapshot } from "../rules/firmware-snapshot.js";
import { globFiles } from "../util/glob.js";
import { normalizePathInput, toPosixPath } from "../util/path.js";
import { continueRunScope } from "../util/run-scope.js";
import { VENDOR_OUTPUT_KINDS, VENDOR_OUTPUT_PATTERNS } from "../vendor/outputs.js";
import { resolveVendorProfile } from "../vendor/profiles.js";
import { applyBaseline, readBaseline, resolveBaselinePath } from "./baseline.js";
import { bomRiskSummaryFromFindings } from "./bom-risk.js";
import { defaultConcurrency } from "./concurrency.js";
import {
  type BoardReadyOpsConfig,
  defaultConfig,
  type GateConfig,
  isRuleEnabled,
  type LoadedConfig,
  loadConfig,
  type RuleConfig,
  ruleConfig,
} from "./config.js";
import type { PipelineOptions, ProjectContext, RuleCheck, RuleContext } from "./context.js";
import { discoverProjects } from "./discovery.js";
import { createFinding, type FailOn, type Finding, sortFindings, summarizeFindings } from "./findings.js";
import { gateRequirementFindings, requiredGateRules, requiredManufacturingOutputs } from "./gates/requirements.js";
import { createLogger, type Logger } from "./logger.js";
import { applyNotCheckedOutcome, type NotCheckedRule } from "./not-checked.js";
import { loadPlugins } from "./plugin-loader.js";
import { evaluatePolicy } from "./policy.js";
import {
  applyRuleProfileConfig,
  applyRuleProfileFindings,
  type RuleProfileDefinition,
  resolveRuleProfile,
  ruleProfileMetadata,
} from "./profiles.js";
import { computeReadiness, type ReadinessScore } from "./readiness.js";
import { type ProjectBom, projectBomComponent, type RunResult } from "./result.js";
import { categorizeFindings, listRules, type Rule, summarizeFindingEvidence } from "./rule-registry.js";
import { type RuleJob, runRules } from "./rule-runner.js";
import { applySuppressions } from "./suppressions.js";
import { applyWaivers, type FalsePositiveSignal } from "./waivers.js";

interface PipelineContext {
  cwd: string;
  root: string;
  config: BoardReadyOpsConfig;
  options: PipelineOptions;
  logger: Logger;
  gate: GateConfig | undefined;
  missingExplicitGate: string | undefined;
  loaded: LoadedConfig;
  notChecked: NotCheckedRule[];
  ruleProfile: RuleProfileDefinition;
}

const MAX_RULE_ERROR_MESSAGE_LENGTH = 500;
/** KiCad needs a lot of memory and its own threads, so more at the same time does not help. */
const MAX_PARALLEL_RULES = 4;

/**
 * First line of an error message, so stack frames never reach the report.
 */
function ruleErrorFirstLine(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.split(/\r?\n/, 1)[0] ?? "";
}

/**
 * Replaces the absolute root of the run (native and POSIX form) with "." so that a root
 * folder containing spaces is already relativized before path tokens are inspected.
 */
function replaceRunRoot(message: string, root: string): string {
  if (root.length === 0 || root === "/" || /^[A-Za-z]:[\\/]?$/.test(root)) {
    return message;
  }
  const roots = new Set<string>([root, root.split(path.sep).join("/")]);
  let result = message;
  for (const candidate of roots) {
    if (result.includes(candidate)) {
      result = result.split(candidate).join(".");
    }
  }
  return result;
}

const PATH_PREFIXES = ["file://", "\\\\", "/"];
const PATH_OPENERS = "\"'`([{<=,;";

function pathStart(token: string): number {
  for (let index = 0; index < token.length; index += 1) {
    if (index > 0 && !PATH_OPENERS.includes(token.charAt(index - 1))) continue;
    const rest = token.slice(index);
    if (/^[A-Za-z]:[\\/]/.test(rest)) return index;
    if (rest.length > 1 && PATH_PREFIXES.some((prefix) => rest.startsWith(prefix))) return index;
  }
  return -1;
}

function redactPathToken(token: string): string {
  const start = pathStart(token);
  return start < 0 ? token : `${token.slice(0, start)}[path]`;
}

/**
 * Replaces every whitespace-separated part that is an absolute path with "[path]".
 * A leading quote or bracket is ignored before the check, so quoted and bracketed paths
 * are redacted as well.
 */
function replacePathTokens(message: string): string {
  return message.split(/\s+/).map(redactPathToken).join(" ");
}

/**
 * Replaces control characters and Unicode line separators with spaces before path-token
 * splitting. Deleting them would glue a preceding word to a path ("bad\u0085/home/x" becoming
 * "bad/home/x") and hide the path from absolute-path redaction.
 */
function separateControlCharacters(message: string): string {
  return [...message]
    .map((char) => {
      const code = char.codePointAt(0) ?? 0;
      const isControl = code <= 0x1f || (code >= 0x7f && code <= 0x9f) || code === 0x2028 || code === 0x2029;
      return isControl ? " " : char;
    })
    .join("");
}

export function sanitizeRuleErrorMessage(error: unknown, root: string): string {
  const firstLine = ruleErrorFirstLine(error).slice(0, MAX_RULE_ERROR_MESSAGE_LENGTH);
  let message = separateControlCharacters(firstLine).trim();
  message = replaceRunRoot(message, root);
  message = replacePathTokens(message).trim();
  return message.length > 0 ? message : "Rule execution failed.";
}

type PipelineInput = Partial<PipelineOptions> & { cwd?: string; path?: string };

export function runPipeline(input: PipelineInput = {}, logger?: Logger): Promise<RunResult> {
  const steps: { logger?: Logger } = {};
  return continueRunScope(
    () => runPhases(input, logger, steps),
    (step, milliseconds) => steps.logger?.debug("pipeline.step", { step, latency_ms: milliseconds }),
  );
}

async function runPhases(
  input: PipelineInput,
  logger: Logger | undefined,
  steps: { logger?: Logger },
): Promise<RunResult> {
  input.signal?.throwIfAborted();
  registerPipelineRules();

  // 1. Initialization Phase
  const ctx = await initializePipelineContext(input, logger);
  steps.logger = ctx.logger;
  ctx.options.signal?.throwIfAborted();
  const pipelineStart = performance.now();
  ctx.logger.debug("pipeline.start", {
    path: ctx.root,
    project_count: projectsLengthHint(input),
  });

  // 2. Discovery Phase
  const { pluginLoad, loadedWithPluginErrors, projects } = await discoverPhase(ctx);
  ctx.options.signal?.throwIfAborted();

  // 3. Validation Phase
  const findings = await validatePhase(ctx, loadedWithPluginErrors, projects);
  ctx.options.signal?.throwIfAborted();

  // 4. Post-processing Phase
  const postProcessed = await postProcessPhase(ctx, findings, projects);
  ctx.options.signal?.throwIfAborted();

  // 5. Dispatch Phase
  const result = assembleRunResult({
    ctx,
    effectiveFindings: postProcessed.effectiveFindings,
    fabrication: postProcessed.fabrication,
    firmware: postProcessed.firmware,
    readiness: postProcessed.readiness,
    summary: postProcessed.summary,
    waiverResult: postProcessed.waiverResult,
    policy: postProcessed.policy,
    pluginLoad,
    projects,
    boms: postProcessed.boms,
  });
  const notificationResults = await dispatchNotificationsPhase(ctx, result);
  ctx.options.signal?.throwIfAborted();

  ctx.logger.debug("pipeline.finish", {
    latency_ms: Math.round(performance.now() - pipelineStart),
    findings: result.summary.total,
    notifications: notificationResults,
  });

  return result;
}

async function initializePipelineContext(
  input: Partial<PipelineOptions> & { cwd?: string; path?: string },
  logger?: Logger,
): Promise<PipelineContext> {
  const cwd = input.cwd ?? process.cwd();
  const root = await canonicalRoot(path.resolve(cwd, normalizePathInput(input.path ?? ".")));
  const loaded = await loadConfig(root, input.config);
  const ruleProfile = resolveRuleProfile({
    configured: loaded.path !== undefined,
    explicitReleaseMode: (input.releaseMode ?? loaded.config.releaseMode) !== undefined,
    override: input.ruleProfileOverride,
    chosen: loaded.config.ruleProfile,
  });
  const loadedConfig = applyRuleProfileConfig({ ...defaultConfig(), ...loaded.config }, ruleProfile);

  const gate = input.gate ? loadedConfig.gates?.[input.gate] : undefined;
  const missingExplicitGate =
    input.gate && !gate && input.gateAutoDetected !== true
      ? `Gate "${input.gate}" not found in configuration.`
      : undefined;

  if (missingExplicitGate) {
    loaded.errors.push(missingExplicitGate);
  }

  const config = gate ? applyGateRequirements(loadedConfig, gate) : loadedConfig;
  const options = normalizeOptions(cwd, root, config, input, gate, missingExplicitGate ? "critical" : undefined);
  let logLevel: "silent" | "debug" | "info" = "info";
  if (options.quiet) {
    logLevel = "silent";
  } else if (options.verbose) {
    logLevel = "debug";
  }
  const activeLogger = logger ?? createLogger(logLevel);

  return {
    cwd,
    root,
    config,
    options,
    logger: activeLogger,
    gate,
    missingExplicitGate,
    loaded,
    notChecked: [],
    ruleProfile,
  };
}

async function discoverPhase(ctx: PipelineContext) {
  const pluginLoad =
    ctx.options.executionPolicy === "safe"
      ? { specifiers: [], plugins: [], errors: [] }
      : await loadPlugins(ctx.root, ctx.config);
  const loadedWithPluginErrors = appendConfigErrors(ctx.loaded, pluginLoad.errors);
  const projects = await discoverConfiguredProjects(ctx.root, ctx.options);

  return {
    pluginLoad,
    loadedWithPluginErrors,
    projects,
  };
}

async function validatePhase(
  ctx: PipelineContext,
  loadedWithPluginErrors: LoadedConfig,
  projects: ProjectContext[],
): Promise<Finding[]> {
  const findings: Finding[] = [
    ...configFindings(
      ctx.root,
      loadedWithPluginErrors,
      ctx.missingExplicitGate ? new Set([ctx.missingExplicitGate]) : undefined,
    ),
    ...projectShapeFindings(projects),
  ];

  const activeRules = listRules().filter((rule) => isRuleSelected(ctx.options, rule));

  const jobs = projects.flatMap((project) => {
    const config = configForProject(ctx.root, ctx.config, project);
    const context = ruleContext(ctx, project, config);
    return activeRules.map((rule): RuleJob => ({ rule, project, context, timeoutMs: ruleTimeout(ctx, config, rule) }));
  });
  const outcomes = await runRules(jobs, {
    limit: Math.min(MAX_PARALLEL_RULES, defaultConcurrency(), ctx.options.concurrency),
    logger: ctx.logger,
    ...(ctx.options.signal ? { signal: ctx.options.signal } : {}),
    ...(ctx.options.onProgress ? { onProgress: ctx.options.onProgress } : {}),
  });

  for (const project of projects) {
    reportInactiveRules(ctx.options, configForProject(ctx.root, ctx.config, project), project);
  }
  for (const { job, findings: found, state, error, nothingToCheck } of outcomes) {
    findings.push(...found);
    const { rule, project, context } = job;
    if (state === "failed") {
      ctx.notChecked.push({
        ruleId: rule.meta.id,
        project: toPosixPath(project.projectFile),
        message: sanitizeRuleErrorMessage(error, ctx.root),
      });
    } else if (state === "ran" && inactiveState(ctx.options, context.config, rule) === undefined) {
      ctx.options.onCheck?.({
        ruleId: rule.meta.id,
        project: project.projectFile,
        ...(nothingToCheck ? { state: "no-input", reason: nothingToCheck } : { state: "ran" }),
      });
    }
  }

  return findings;
}

function ruleContext(ctx: PipelineContext, project: ProjectContext, config: BoardReadyOpsConfig): RuleContext {
  const override = config.projects?.[0];
  const variant = override?.variants?.find((entry) => entry.name === ctx.options.variant);
  return {
    root: ctx.root,
    projects: [project],
    config,
    options: {
      ...ctx.options,
      mode: config.mode ?? ctx.options.mode,
      releaseMode: config.releaseMode ?? ctx.options.releaseMode,
      bom: variant?.bom ?? override?.bom ?? ctx.options.bom,
      pinmap: override?.pinmap ?? ctx.options.pinmap,
    },
    logger: ctx.logger,
  };
}

function ruleTimeout(ctx: PipelineContext, config: BoardReadyOpsConfig, rule: Rule): number | undefined {
  const settings = config.rules?.[rule.meta.id] ?? ctx.config.rules?.[rule.meta.id];
  if (typeof settings !== "object" || settings === null) return undefined;
  return typeof settings.timeout === "number" && settings.timeout > 0 ? settings.timeout : undefined;
}

function isRuleSelected(options: PipelineOptions, rule: Rule): boolean {
  const requested = options.rules.length === 0 || options.rules.includes(rule.meta.id);
  return requested && !options.skips.includes(rule.meta.id);
}

/** Why a rule does not look at a project, or undefined when it does. */
function inactiveState(
  options: PipelineOptions,
  config: BoardReadyOpsConfig,
  rule: Rule,
): Exclude<RuleCheck["state"], "ran" | "no-input"> | undefined {
  if (!isRuleSelected(options, rule)) return "not-selected";
  if (!isRuleEnabled(config, rule.meta.id)) return "off";
  if (rule.meta.optIn && ruleConfig(config, rule.meta.id).enabled !== true) return "opt-in";
  return undefined;
}

function reportInactiveRules(options: PipelineOptions, config: BoardReadyOpsConfig, project: ProjectContext): void {
  if (!options.onCheck) return;
  for (const rule of listRules()) {
    const state = inactiveState(options, config, rule);
    if (state) options.onCheck({ ruleId: rule.meta.id, project: project.projectFile, state });
  }
}

/**
 * Emits one structured log event per finding waived with a "false positive"-worded reason,
 * enriched with the waiving rule's category/evidenceType (src/core/rule-registry.ts) so
 * false-positive rate becomes queryable per rule category/evidence-type from the logs.
 */
function logFalsePositiveSignals(ctx: PipelineContext, signals: FalsePositiveSignal[]): void {
  if (signals.length === 0) {
    return;
  }
  const metaById = new Map(listRules().map((rule) => [rule.meta.id, rule.meta]));
  for (const signal of signals) {
    const meta = metaById.get(signal.ruleId);
    ctx.logger.info("pipeline.waiver.false-positive", {
      rule: signal.ruleId,
      category: meta?.category,
      evidenceType: meta?.evidenceType,
      fingerprint: signal.findingFingerprint,
      reason: signal.reason,
    });
  }
}

async function postProcessPhase(ctx: PipelineContext, findings: Finding[], projects: ProjectContext[]) {
  const profileFindings = applyRuleProfileFindings(ctx.ruleProfile, findings);
  const gatedFindings = sortFindings([
    ...profileFindings,
    ...gateRequirementFindings(profileFindings, ctx.gate?.require ?? [], projects),
  ]);
  const sorted = await controlledFindings(ctx.root, ctx.config, ctx.options, gatedFindings);
  const waiverResult = applyWaivers(sorted, ctx.config.waivers ?? [], ctx.options.now);
  logFalsePositiveSignals(ctx, waiverResult.falsePositiveSignals);
  const effectiveFindings = waiverResult.findings;
  const fabricationCapture = await captureFabricationSnapshot(ctx.root, projects, ctx.options, ctx.config);
  const fabrication = fabricationCapture.snapshot;
  for (const entry of fabricationCapture.bomEvidenceErrors) {
    const hasBomNotChecked = ctx.notChecked.some(
      (item) => item.project === entry.project && item.ruleId.startsWith("bom."),
    );
    if (!hasBomNotChecked) {
      ctx.notChecked.push({
        ruleId: "bom.evidence",
        project: entry.project,
        message: sanitizeRuleErrorMessage(entry.error, ctx.root),
      });
    }
  }
  const firmware = await captureFirmwareSnapshot(ctx.root);
  const baseReadiness = await computeRunReadiness(
    ctx.root,
    ctx.config,
    ctx.options.failOn,
    effectiveFindings,
    ctx.options.releaseMode,
    waiverResult.expired.length,
  );
  const baseSummary = summarizeFindings(effectiveFindings, ctx.options.failOn);
  const { summary, readiness } = applyNotCheckedOutcome(baseSummary, baseReadiness, ctx.notChecked);
  const boms = await resolveProjectBoms(ctx, projects);

  const policy = ctx.config.policy
    ? evaluatePolicy(ctx.config.policy, {
        summary,
        readiness,
        ruleIds: [...new Set(effectiveFindings.map((finding) => finding.ruleId))],
        expiredWaivers: waiverResult.expired.length,
        staleWaivers: waiverResult.active.filter((waiver) => waiver.stale).length,
        notChecked: ctx.notChecked,
      })
    : undefined;

  return { effectiveFindings, fabrication, firmware, readiness, summary, waiverResult, policy, boms };
}

/**
 * Resolves the component rows for each discovered project.
 *
 * Reuses `loadBomContext` so the emitted rows are exactly the ones the BOM rules evaluated,
 * including their CSV-over-schematic precedence. A project with no resolvable BOM keeps an
 * empty entry rather than disappearing: absence of component data is itself a signal, and a
 * missing board would silently drop out of downstream supply tracking.
 */
/** The workspace-level `--bom` when the caller named a real path rather than leaving it automatic. */
function explicitWorkspaceBom(options: PipelineOptions): string | undefined {
  return options.bom && options.bom !== "auto" ? options.bom : undefined;
}

/**
 * Finds a BOM file inside a project's own directory.
 *
 * Board attribution may only use a BOM the project can claim. The rules' shared resolver
 * searches the whole workspace, which is correct for a single-board repository but would
 * hand one board's CSV to every other board in a hardware monorepo.
 */
async function bomWithinProject(root: string, project: ProjectContext): Promise<string | undefined> {
  const projectDirectory = project.projectFile.split("/").slice(0, -1).join("/");
  const prefix = projectDirectory.length > 0 ? `${projectDirectory}/` : "";
  const found = await globFiles(root, [
    `${prefix}**/bom*.csv`,
    `${prefix}**/*bom*.csv`,
    `${prefix}**/bom*.tsv`,
    `${prefix}**/*bom*.tsv`,
  ]);
  const first = found[0];
  if (!first) return undefined;
  const relative = path.relative(root, first).split(path.sep).join("/");
  return relative.startsWith("..") ? undefined : relative;
}

async function resolveProjectBoms(ctx: PipelineContext, projects: ProjectContext[]): Promise<ProjectBom[]> {
  const boms: ProjectBom[] = [];
  for (const project of projects) {
    // Resolve the same per-project config and BOM override the rules ran under, so a
    // workspace with project-local `bom:` entries attributes the right file to each board.
    const projectConfig = configForProject(ctx.root, ctx.config, project);
    const override = projectConfig.projects?.[0];
    const variantMatch = override?.variants?.find((variant) => variant.name === ctx.options.variant);
    const declaredBom = variantMatch?.bom ?? override?.bom ?? explicitWorkspaceBom(ctx.options);
    const attributableBom = declaredBom ?? (await bomWithinProject(ctx.root, project));
    const releaseMode = projectConfig.releaseMode ?? ctx.options.releaseMode;
    const scoped: RuleContext = {
      root: ctx.root,
      projects: [project],
      config: projectConfig,
      options: { ...ctx.options, bom: attributableBom ?? ctx.options.bom },
      logger: ctx.logger,
    };
    try {
      const { bomRows, schematicRows } = await loadBomContext(scoped, attributableBom === undefined);
      // Without a BOM this project can claim, any rows discovered came from a workspace-wide
      // search and may belong to a different board. Attributing them here would report parts
      // this board does not contain, so fall back to its own schematic instead.
      const resolved = attributableBom && bomRows.length > 0 ? bomRows : schematicRows;
      boms.push({
        project: project.projectFile,
        ...(releaseMode ? { releaseMode } : {}),
        components: resolved.map(projectBomComponent),
      });
    } catch (error) {
      // Snapshot collection must never fail a run that is not about the BOM. An unreadable
      // or stale configured BOM path is reported by the BOM rules when they are enabled;
      // here it degrades to an empty component list.
      ctx.logger.debug("pipeline.bom.unresolved", {
        project: project.projectFile,
        reason: error instanceof Error ? error.message : String(error),
      });
      boms.push({ project: project.projectFile, ...(releaseMode ? { releaseMode } : {}), components: [] });
    }
  }
  return boms;
}

interface AssembleRunResultOptions {
  ctx: PipelineContext;
  effectiveFindings: Finding[];
  fabrication: Awaited<ReturnType<typeof captureFabricationSnapshot>>["snapshot"];
  firmware: Awaited<ReturnType<typeof captureFirmwareSnapshot>>;
  readiness: ReadinessScore;
  summary: ReturnType<typeof summarizeFindings>;
  waiverResult: ReturnType<typeof applyWaivers>;
  policy: ReturnType<typeof evaluatePolicy> | undefined;
  boms: ProjectBom[];
  pluginLoad: Awaited<ReturnType<typeof loadPlugins>>;
  projects: ProjectContext[];
}

function assembleRunResult({
  ctx,
  effectiveFindings,
  fabrication,
  firmware,
  readiness,
  summary,
  waiverResult,
  policy,
  pluginLoad,
  projects,
  boms,
}: AssembleRunResultOptions): RunResult {
  const bomRisk = bomRiskSummaryFromFindings(effectiveFindings);
  const releaseMode = ctx.options.releaseMode;
  const notChecked = ctx.notChecked.length > 0 ? ctx.notChecked : undefined;
  return {
    schemaVersion: 1,
    tool: {
      name: "boardreadyops",
      version: boardReadyVersion,
    },
    ...(releaseMode ? { releaseMode } : {}),
    ruleProfile: ruleProfileMetadata(ctx.ruleProfile),
    summary,
    categoryBreakdown: categorizeFindings(effectiveFindings),
    evidence: summarizeFindingEvidence(effectiveFindings, ctx.options.failOn),
    readiness,
    ...(bomRisk ? { bomRisk } : {}),
    ...(policy ? { policy } : {}),
    ...(ctx.config.waivers && ctx.config.waivers.length > 0
      ? { waivers: { active: waiverResult.active, expired: waiverResult.expired } }
      : {}),
    projects,
    boms,
    findings: effectiveFindings,
    fabrication,
    // Absent rather than empty when the project has no firmware manifest at all, so a consumer can
    // tell "no firmware here" from "firmware with no dependencies".
    ...(firmware.dependencies.length > 0 || firmware.warnings.length > 0 ? { firmware } : {}),
    plugins: pluginLoad.plugins,
    generatedAt: new Date().toISOString(),
    ...(notChecked ? { notChecked } : {}),
  };
}

async function dispatchNotificationsPhase(ctx: PipelineContext, result: RunResult) {
  if (ctx.options.executionPolicy === "safe") {
    ctx.logger.info("pipeline.execution.restricted", {
      plugins: "disabled",
      notifications: "disabled",
    });
    return [];
  }
  return dispatchNotifications(
    ctx.config.notifiers,
    notificationPayloadFromResult(result, ctx.options.notificationLinks ?? {}),
    { logger: ctx.logger },
  );
}

function projectsLengthHint(input: Partial<PipelineOptions>): number | undefined {
  return input.project ? 1 : undefined;
}

export function registerPipelineRules(): void {
  registerBuiltInRules();
}

async function computeRunReadiness(
  root: string,
  config: BoardReadyOpsConfig,
  failOn: FailOn,
  findings: Finding[],
  releaseMode?: import("./config.types.js").ReleaseMode,
  expiredWaivers?: number,
): Promise<ReadinessScore> {
  const resolved = resolveVendorProfile(config.vendor);
  const presentOutputs = new Set<string>();
  for (const kind of VENDOR_OUTPUT_KINDS) {
    const files = await globFiles(root, VENDOR_OUTPUT_PATTERNS[kind]);
    if (files.length > 0) {
      presentOutputs.add(kind);
    }
  }
  return computeReadiness({
    ...(resolved
      ? { profile: { id: resolved.profile.id, name: resolved.profile.name, service: resolved.profile.service } }
      : {}),
    requiredOutputs: resolved?.requiredOutputs ?? [],
    recommendedOutputs: resolved?.recommendedOutputs ?? [],
    presentOutputs,
    findings,
    failOn,
    ...(releaseMode ? { releaseMode } : {}),
    ...(expiredWaivers !== undefined ? { expiredWaivers } : {}),
  });
}

async function controlledFindings(
  root: string,
  config: BoardReadyOpsConfig,
  options: PipelineOptions,
  findings: Finding[],
): Promise<Finding[]> {
  const suppressed = applySuppressions(findings, config.suppressions, options.now);
  if (options.ignoreBaseline || !config.baseline || config.baseline.mode === "all") {
    return suppressed;
  }
  const baseline = await readBaseline(resolveBaselinePath(root, config.baseline));
  return baseline ? applyBaseline(suppressed, baseline, config.baseline.mode) : suppressed;
}

export async function canonicalRoot(input: string): Promise<string> {
  try {
    return await fs.realpath(input);
  } catch {
    return input;
  }
}

function normalizeOptions(
  cwd: string,
  root: string,
  config: BoardReadyOpsConfig,
  input: Partial<PipelineOptions>,
  gate?: GateConfig,
  forceFailOn?: FailOn,
): PipelineOptions {
  const gateRules = requiredGateRules(gate?.require ?? []);
  const inputRules = input.rules ?? [];
  return {
    cwd,
    path: root,
    project: input.project,
    config: input.config,
    mode: gate ? "enforce" : (input.mode ?? config.mode ?? "warn"),
    executionPolicy: input.executionPolicy ?? "standard",
    releaseMode: input.releaseMode ?? config.releaseMode,
    requireKicad: input.requireKicad ?? false,
    kicadCli: input.kicadCli,
    ...(input.onCheck ? { onCheck: input.onCheck } : {}),
    ...(input.onProgress ? { onProgress: input.onProgress } : {}),
    bom: input.bom,
    pinmap: input.pinmap,
    variant: input.variant,
    concurrency: input.concurrency ?? defaultConcurrency(),
    failOn: forceFailOn ?? gate?.["fail-on"] ?? input.failOn ?? config["fail-on"] ?? "high",
    gate: input.gate,
    gateAutoDetected: input.gateAutoDetected ?? false,
    rules: inputRules.length > 0 ? [...new Set([...inputRules, ...gateRules])] : [],
    skips: (input.skips ?? []).filter((ruleId) => !gateRules.includes(ruleId)),
    ignoreBaseline: input.ignoreBaseline ?? false,
    annotations: input.annotations ?? true,
    quiet: input.quiet ?? false,
    verbose: input.verbose ?? false,
    color: input.color ?? "auto",
    ...(input.signal ? { signal: input.signal } : {}),
    ...(input.now ? { now: input.now } : {}),
    ...(input.notificationLinks ? { notificationLinks: input.notificationLinks } : {}),
  };
}

async function discoverConfiguredProjects(root: string, options: PipelineOptions) {
  if (options.project) {
    return discoverProjects(root, options.project);
  }
  return discoverProjects(root);
}

function applyGateRequirements(config: BoardReadyOpsConfig, gate: GateConfig): BoardReadyOpsConfig {
  const requiredRules = requiredGateRules(gate.require ?? []);
  const requiredOutputs = requiredManufacturingOutputs(gate.require ?? []);
  if (requiredRules.length === 0) {
    return config;
  }
  const rules = { ...config.rules };
  for (const ruleId of requiredRules) {
    rules[ruleId] = enableRule(rules[ruleId]);
  }
  const outputConfig = ruleObjectConfig(rules["manufacturing.outputs-present"]);
  const existingRequired = Array.isArray(outputConfig.required)
    ? outputConfig.required.filter((entry): entry is string => typeof entry === "string")
    : [];
  if (requiredOutputs.length > 0) {
    rules["manufacturing.outputs-present"] = {
      ...outputConfig,
      enabled: true,
      required: [...new Set([...existingRequired, ...requiredOutputs])],
    };
  }
  return {
    ...config,
    rules,
  };
}

function appendConfigErrors(loaded: LoadedConfig, errors: string[]): LoadedConfig {
  if (errors.length === 0) {
    return loaded;
  }
  return {
    ...loaded,
    errors: [...loaded.errors, ...errors],
  };
}

type RuleConfigInput = RuleConfig | boolean | undefined;

function enableRule(ruleConfig: RuleConfigInput): RuleConfig {
  return {
    ...ruleObjectConfig(ruleConfig),
    enabled: true,
  };
}

function ruleObjectConfig(ruleConfig: RuleConfigInput): RuleConfig {
  return typeof ruleConfig === "object" && ruleConfig !== null ? ruleConfig : emptyObj;
}

const emptyObj: Record<string, never> = Object.freeze({});

function configForProject(root: string, config: BoardReadyOpsConfig, project: ProjectContext): BoardReadyOpsConfig {
  const override = config.projects?.find((candidate) => {
    const target = path.resolve(root, normalizePathInput(candidate.path));
    return target === path.resolve(root, project.root) || target === path.resolve(root, project.projectFile);
  });
  if (!override) {
    return {
      ...config,
      projects: [],
    };
  }
  const projectConfig: BoardReadyOpsConfig = {
    ...config,
    projects: [override],
  };
  if (override.mode) {
    projectConfig.mode = override.mode;
  }
  if (override.releaseMode) {
    projectConfig.releaseMode = override.releaseMode;
  }
  if (override.firmware) {
    const cf = config.firmware;
    const of = override.firmware;
    projectConfig.firmware = {
      ...(cf ?? emptyObj),
      ...of,
      platformio: {
        ...(cf?.platformio ?? emptyObj),
        ...(of.platformio ?? emptyObj),
      },
      arduino: {
        ...(cf?.arduino ?? emptyObj),
        ...(of.arduino ?? emptyObj),
      },
      zephyr: {
        ...(cf?.zephyr ?? emptyObj),
        ...(of.zephyr ?? emptyObj),
      },
      "esp-idf": {
        ...(cf?.["esp-idf"] ?? emptyObj),
        ...(of["esp-idf"] ?? emptyObj),
      },
      stm32cubemx: {
        ...(cf?.stm32cubemx ?? emptyObj),
        ...(of.stm32cubemx ?? emptyObj),
      },
    };
  }
  if (override.vendor) {
    const cv = config.vendor;
    const ov = override.vendor;
    projectConfig.vendor = {
      ...(cv || undefined),
      ...ov,
      board: cv?.board || ov.board ? { ...cv?.board, ...ov.board } : undefined,
      assembly: cv?.assembly || ov.assembly ? { ...cv?.assembly, ...ov.assembly } : undefined,
    };
  }
  if (override.rules) {
    projectConfig.rules = mergeRules(config.rules, override.rules);
  }
  return projectConfig;
}

function mergeRules(
  rules: BoardReadyOpsConfig["rules"],
  overrides: NonNullable<NonNullable<BoardReadyOpsConfig["projects"]>[number]["rules"]>,
): NonNullable<BoardReadyOpsConfig["rules"]> {
  const merged = { ...(rules ?? emptyObj) };
  for (const [id, override] of Object.entries(overrides)) {
    const current = merged[id];
    merged[id] =
      isRuleConfig(current) && isRuleConfig(override)
        ? {
            ...current,
            ...override,
          }
        : override;
  }
  return merged;
}

function isRuleConfig(value: RuleConfig | boolean | undefined): value is RuleConfig {
  return typeof value === "object" && value !== null;
}

function configFindings(root: string, loaded: LoadedConfig, criticalErrors = new Set<string>()): Finding[] {
  return loaded.errors.map((error) =>
    createFinding({
      ruleId: "config.invalid",
      severity: criticalErrors.has(error) ? "critical" : "high",
      message: `Configuration is invalid: ${error}`,
      resource: {
        path: loaded.path ? path.relative(root, loaded.path).replaceAll("\\", "/") : "boardreadyops.yml",
        kind: "manifest",
      },
      location: { line: 1, column: 1 },
      fix: {
        description: "Correct the BoardReadyOps configuration before checking the repository again.",
        steps: [
          "Review the reported configuration error.",
          "Update the configuration file.",
          "Run BoardReadyOps again.",
        ],
      },
      confidence: "definite",
    }),
  );
}

/** A board found without a .kicad_pro file, such as one saved by KiCad 5. */
function isBoardOnly(project: { projectFile: string }): boolean {
  return project.projectFile.endsWith(".kicad_pcb");
}

function boardsWithoutSchematicFinding(count: number): Finding {
  const subject = count === 1 ? "1 board has" : `${count} boards have`;
  return createFinding({
    ruleId: "manifest.project-discovery",
    severity: "medium",
    message: `${subject} no KiCad schematic, so parts and connections were not checked. Design rules are KiCad's defaults.`,
    resource: { path: ".", kind: "manifest" },
    fix: {
      description: "Save the project in KiCad 6 or newer to have its schematic checked.",
      steps: ["Open the project in KiCad 6 or newer and save it.", "Commit the .kicad_pro and .kicad_sch files."],
    },
    confidence: "definite",
  });
}

function projectShapeFindings(projects: Awaited<ReturnType<typeof discoverProjects>>): Finding[] {
  if (projects.length === 0) {
    return [
      createFinding({
        ruleId: "manifest.project-discovery",
        severity: "high",
        message: "No .kicad_pro project was found.",
        resource: { path: ".", kind: "manifest" },
        fix: {
          description: "Add a KiCad project file or point BoardReadyOps at the project to review.",
          steps: ["Confirm the repository contains a .kicad_pro file.", "Run BoardReadyOps with the project path."],
        },
        confidence: "definite",
      }),
    ];
  }
  const findings: Finding[] = [];
  const boardsWithoutSchematic = projects.filter(
    (project) => isBoardOnly(project) && project.schematicFiles.length === 0,
  );
  if (boardsWithoutSchematic.length > 0) {
    findings.push(boardsWithoutSchematicFinding(boardsWithoutSchematic.length));
  }
  for (const project of projects) {
    if (project.schematicFiles.length === 0 && !isBoardOnly(project)) {
      findings.push(
        createFinding({
          ruleId: "manifest.project-discovery",
          severity: "high",
          message: `${project.projectFile} has no matching schematic file.`,
          project: project.projectFile,
          resource: { path: project.projectFile, kind: "project" },
          fix: {
            description: "Restore the schematic that belongs to this KiCad project.",
            steps: ["Check the project schematic path.", "Add or rename the matching .kicad_sch file."],
          },
          confidence: "definite",
        }),
      );
    }
    if (project.boardFiles.length === 0) {
      findings.push(
        createFinding({
          ruleId: "manifest.project-discovery",
          severity: "high",
          message: `${project.projectFile} has no matching board file.`,
          project: project.projectFile,
          resource: { path: project.projectFile, kind: "project" },
          fix: {
            description: "Restore the board file that belongs to this KiCad project.",
            steps: ["Check the project board path.", "Add or rename the matching .kicad_pcb file."],
          },
          confidence: "definite",
        }),
      );
    }
  }
  return findings;
}
