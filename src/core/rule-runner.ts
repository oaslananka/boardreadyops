import { mapLimit } from "../util/async.js";
import { withCleanup } from "../util/cleanup.js";
import { UnsafeConfigPatternError } from "../util/errors.js";
import type { ProjectContext, RuleContext } from "./context.js";
import { createFinding, type Finding } from "./findings.js";
import type { Logger } from "./logger.js";
import { checkRuleCapabilities, type Rule } from "./rule-registry.js";

export interface RuleJob {
  rule: Rule;
  project: ProjectContext;
  context: RuleContext;
  timeoutMs: number | undefined;
}

export interface RuleOutcome {
  job: RuleJob;
  findings: Finding[];
  /** A rule is left out when the format of the project lacks what it looks at. */
  state: "ran" | "left-out" | "failed";
  /** Why the rule failed. */
  error?: unknown;
  /** Set when the rule ran without findings because it had nothing to judge. */
  nothingToCheck?: string | undefined;
}

interface RunRulesOptions {
  limit: number;
  logger: Logger;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

/**
 * Runs rules at the same time and returns their outcomes in the order of the jobs. When the run is
 * stopped or a rule makes it impossible to go on, the programs of all other rules are ended too.
 */
export async function runRules(jobs: readonly RuleJob[], options: RunRulesOptions): Promise<RuleOutcome[]> {
  const stop = new AbortController();
  const signal = options.signal ? AbortSignal.any([options.signal, stop.signal]) : stop.signal;
  const entries = jobs.map((job, position) => ({ job, position }));
  // KiCad takes longest and works in its own process, so everything else can be done meanwhile.
  const queue = [
    ...entries.filter(({ job }) => usesKicad(job.rule)),
    ...entries.filter(({ job }) => !usesKicad(job.rule)),
  ];
  let done = 0;
  const finished = await mapLimit(queue, options.limit, async ({ job, position }) => {
    signal.throwIfAborted();
    try {
      const outcome = await runRule(withSignal(job, signal), job, options.logger, signal);
      done += 1;
      options.onProgress?.(done, jobs.length);
      return { position, outcome };
    } catch (error) {
      stop.abort(error);
      throw error;
    }
  });
  return finished.toSorted((left, right) => left.position - right.position).map(({ outcome }) => outcome);
}

function usesKicad(rule: Rule): boolean {
  return rule.meta.configKeys.includes("kicad-cli");
}

function withSignal(job: RuleJob, signal: AbortSignal): RuleContext {
  return { ...job.context, options: { ...job.context.options, signal } };
}

async function runRule(context: RuleContext, job: RuleJob, logger: Logger, signal: AbortSignal): Promise<RuleOutcome> {
  const { rule, project } = job;
  const capability = checkRuleCapabilities(rule, project.capabilities);
  if (!capability.allowed) {
    return { job, findings: [uncheckedFinding(job, capability.reason)], state: "left-out" };
  }
  const startedAt = performance.now();
  const facts = () => ({
    rule: rule.meta.id,
    project: project.projectFile,
    latency_ms: Math.round(performance.now() - startedAt),
  });
  logger.debug("pipeline.rule.start", { rule: rule.meta.id, project: project.projectFile });
  try {
    let reason: string | undefined;
    const watched: RuleContext = {
      ...context,
      nothingToCheck: (value) => {
        reason ??= value;
      },
    };
    const findings = await withTimeout(rule, watched, job.timeoutMs);
    logger.debug("pipeline.rule.finish", facts());
    if (findings.length > 0) return { job, findings, state: "ran" };
    reason ??= missingDesignFile(rule, project);
    return { job, findings, state: "ran", ...(reason ? { nothingToCheck: reason } : {}) };
  } catch (error) {
    if (signal.aborted || error instanceof UnsafeConfigPatternError) throw error;
    logger.error("pipeline.rule.error", { ...facts(), error });
    return { job, findings: [], state: "failed", error };
  }
}

/** A rule that only reads boards, or only schematics, judged nothing in a project that has none. */
function missingDesignFile({ meta }: Rule, project: ProjectContext): string | undefined {
  const only = (kind: string) => meta.appliesTo.every((entry) => entry === kind);
  if (only("pcb") && project.boardFiles.length === 0) return "No board file was found";
  if (only("schematic") && project.schematicFiles.length === 0) return "No schematic was found";
  return undefined;
}

function uncheckedFinding({ rule, project }: RuleJob, reason: string | undefined): Finding {
  return createFinding({
    ruleId: rule.meta.id,
    severity: "info",
    project: project.projectFile,
    message: `Status: Unchecked · Reason: ${reason}`,
    resource: { path: project.projectFile, kind: "project" },
    details: { status: "Unchecked", reason, skipped: true },
  });
}

async function withTimeout(rule: Rule, context: RuleContext, timeoutMs: number | undefined): Promise<Finding[]> {
  if (timeoutMs === undefined) return await rule.run(context);
  let timer: NodeJS.Timeout | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Rule "${rule.meta.id}" timed out after ${timeoutMs}ms.`));
    }, timeoutMs);
    timer.unref();
  });
  return withCleanup(
    () => Promise.race([rule.run(context), expired]),
    () => clearTimeout(timer),
  );
}
