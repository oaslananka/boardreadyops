import { setTimeout as delay } from "node:timers/promises";
import { describe, expect, it } from "vitest";
import type { ProjectContext, RuleContext } from "../../../src/core/context.js";
import { createFinding } from "../../../src/core/findings.js";
import { createLogger } from "../../../src/core/logger.js";
import type { Rule } from "../../../src/core/rule-registry.js";
import { type RuleJob, runRules } from "../../../src/core/rule-runner.js";
import { UnsafeConfigPatternError } from "../../../src/util/errors.js";

const project: ProjectContext = {
  projectFile: "board.kicad_pro",
  root: ".",
  schematicFiles: [],
  boardFiles: [],
  jobsetFiles: [],
};
const logger = createLogger("silent");

function job(id: string, run: Rule["run"], configKeys: string[] = [], timeoutMs?: number): RuleJob {
  const rule: Rule = {
    meta: {
      id,
      title: id,
      description: id,
      rationale: id,
      defaultSeverity: "high",
      appliesTo: ["pcb"],
      configKeys,
      kicadVersions: ["10"],
      tags: [],
      category: "unclassified",
      evidenceType: "unclassified",
      fixability: "unclassified",
      vendorDependence: "unclassified",
    },
    run,
  };
  const context = { root: ".", projects: [project], config: {}, options: {}, logger } as unknown as RuleContext;
  return { rule, project, context, timeoutMs };
}

function finding(ruleId: string) {
  return createFinding({
    ruleId,
    severity: "high",
    message: ruleId,
    resource: { path: "board.kicad_pcb", kind: "pcb" },
  });
}

describe("runRules", () => {
  it("returns the same outcomes in the same order with one and with four at a time", async () => {
    // The later a rule stands in the list, the sooner it is finished.
    const jobs = [30, 20, 10, 0].map((milliseconds, index) =>
      job(`rule.${index}`, async () => {
        await delay(milliseconds);
        if (index === 2) throw new Error("no answer");
        return [finding(`rule.${index}`)];
      }),
    );
    const summary = async (limit: number) =>
      (await runRules(jobs, { limit, logger })).map(({ job: { rule }, findings, state, error }) => ({
        rule: rule.meta.id,
        findings,
        state,
        error,
      }));

    const alone = await summary(1);
    expect(alone.map(({ rule }) => rule)).toEqual(["rule.0", "rule.1", "rule.2", "rule.3"]);
    expect(alone.map(({ state }) => state)).toEqual(["ran", "ran", "failed", "ran"]);
    expect(await summary(4)).toEqual(alone);
  });

  it("never runs more rules at the same time than allowed", async () => {
    let running = 0;
    let most = 0;
    const jobs = Array.from({ length: 9 }, (_, index) =>
      job(`rule.${index}`, async () => {
        running += 1;
        most = Math.max(most, running);
        await delay(5);
        running -= 1;
        return [];
      }),
    );
    await runRules(jobs, { limit: 3, logger });
    expect(most).toBe(3);
  });

  it("starts the checks of KiCad first", async () => {
    const started: string[] = [];
    const start = (id: string) => async () => {
      started.push(id);
      return [];
    };
    const jobs = [job("text", start("text")), job("drc", start("drc"), ["kicad-cli"])];
    const outcomes = await runRules(jobs, { limit: 1, logger });
    expect(started).toEqual(["drc", "text"]);
    expect(outcomes.map((outcome) => outcome.job.rule.meta.id)).toEqual(["text", "drc"]);
  });

  it("tells the running rules to stop when the run is cancelled", async () => {
    const cancel = new AbortController();
    const stopped: string[] = [];
    const waiting = (id: string) =>
      job(id, async (context) => {
        await delay(10_000, undefined, { signal: context.options.signal }).catch(() => stopped.push(id));
        context.options.signal?.throwIfAborted();
        return [];
      });
    const run = runRules([waiting("a"), waiting("b")], { limit: 4, logger, signal: cancel.signal });
    cancel.abort(new Error("cancelled"));
    await expect(run).rejects.toThrow("cancelled");
    expect(stopped.toSorted()).toEqual(["a", "b"]);
  });

  it("stops the other rules when the configuration makes it impossible to go on", async () => {
    let stopped = false;
    const waiting = job("waiting", async (context) => {
      await delay(10_000, undefined, { signal: context.options.signal }).catch(() => {
        stopped = true;
      });
      return [];
    });
    const unsafe = job("unsafe", async () => {
      throw new UnsafeConfigPatternError("unsafe pattern");
    });
    await expect(runRules([waiting, unsafe], { limit: 4, logger })).rejects.toThrow("unsafe pattern");
    expect(stopped).toBe(true);
  });

  it("says that a rule was left out when the project lacks what it needs", async () => {
    const netlist = job("netlist", async () => {
      throw new Error("must not run");
    });
    netlist.rule.meta.requiresNetlist = true;
    netlist.project = { ...project, capabilities: { hasNetlistConnectivity: false } as never };
    const [outcome] = await runRules([netlist], { limit: 1, logger });
    expect(outcome?.state).toBe("left-out");
    expect(outcome?.findings[0]?.details).toMatchObject({ status: "Unchecked", skipped: true });
  });

  it("gives up on a rule that takes longer than its limit", async () => {
    const slow = job("slow", () => delay(200, []), [], 10);
    const quick = job("quick", async () => [], [], 1_000);
    const [first, second] = await runRules([slow, quick], { limit: 2, logger });
    expect(first?.error).toEqual(new Error('Rule "slow" timed out after 10ms.'));
    expect(second?.state).toBe("ran");
  });
});
