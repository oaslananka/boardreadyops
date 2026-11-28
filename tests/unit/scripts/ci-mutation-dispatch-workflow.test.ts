import { readFile } from "node:fs/promises";
import { join } from "node:path";
import * as yaml from "js-yaml";
import { describe, expect, it } from "vitest";

const workflowPath = join(process.cwd(), ".github/workflows/ci.yml");
const nightlyPath = join(process.cwd(), ".github/workflows/mutation-nightly.yml");

type DispatchConfig = {
  on: {
    workflow_dispatch: {
      inputs: Record<string, { type: string; default: boolean; required: boolean }>;
    };
    push: unknown;
    pull_request: unknown;
  };
  jobs: Record<string, { if?: string; steps?: unknown[] }>;
};

describe("cost-bounded manual mutation workflow", () => {
  it("retains full CI dispatch and makes long mutation opt-in with a false default", async () => {
    const ci = yaml.load(await readFile(workflowPath, "utf8")) as DispatchConfig;
    expect(ci.on).toHaveProperty("push");
    expect(ci.on).toHaveProperty("pull_request");
    expect(ci.on.workflow_dispatch.inputs.run_mutation).toMatchObject({
      type: "boolean",
      default: false,
      required: false,
    });
    expect(ci.jobs.mutation?.if).toContain("github.event_name == 'workflow_dispatch'");
    expect(ci.jobs.mutation?.if).toContain("inputs.run_mutation == true");
    expect(ci.jobs.mutation?.if).toContain("needs.risk-profile.outputs.needs_mutation == 'true'");
    expect(ci.jobs.mutation?.steps).toBeDefined();
  });

  it("does not disable the existing scheduled mutation workflow", async () => {
    const nightly = yaml.load(await readFile(nightlyPath, "utf8")) as {
      on: { schedule: Array<{ cron: string }> };
      jobs: Record<string, { steps: unknown[] }>;
    };
    expect(nightly.on.schedule).toHaveLength(1);
    expect(nightly.jobs.mutation?.steps).toBeDefined();
  });

  it("preserves interrupted progress without accepting incomplete mutation reports", async () => {
    const nightly = await readFile(nightlyPath, "utf8");
    expect(nightly).toContain("timeout --foreground --signal=INT --kill-after=60s 135m node");
    expect(nightly).toContain("node_modules/@stryker-mutator/core/bin/stryker.js run --incremental");
    expect(nightly).toContain("github.run_id");
    expect(nightly).toContain("github.run_attempt");
    expect(nightly).toContain("!cancelled() &&");
    expect(nightly).not.toMatch(/name: Check mutation thresholds\s+if: always\(\)/u);
    expect(nightly).toContain(
      "hashFiles('pnpm-lock.yaml', 'stryker.config.mjs', 'vitest.config.ts', 'tests/setup-env.ts')",
    );
  });
});
