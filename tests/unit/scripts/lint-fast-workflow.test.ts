import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import * as yaml from "js-yaml";
import { describe, expect, it } from "vitest";

const workflowDirectory = join(process.cwd(), ".github/workflows");
const lintCommand = /(?:corepack\s+)?pnpm run lint\b/u;

type Workflow = {
  on?: Record<string, unknown> | string | string[];
  jobs?: Record<string, { steps?: Array<{ run?: string }> }>;
};

function triggersPullRequest(on: Workflow["on"]): boolean {
  if (!on) return false;
  if (typeof on === "string") return on === "pull_request";
  if (Array.isArray(on)) return on.includes("pull_request");
  return Object.hasOwn(on, "pull_request");
}

function runsLintOnPullRequest(workflow: Workflow): boolean {
  if (!triggersPullRequest(workflow.on)) return false;
  return Object.values(workflow.jobs ?? {}).some((job) =>
    (job.steps ?? []).some((step) => typeof step.run === "string" && lintCommand.test(step.run)),
  );
}

describe("pull request lint workflow contract", () => {
  it("runs lint on pull requests only through the required ci workflow", async () => {
    const workflowNames = (await readdir(workflowDirectory)).filter((name) => /\.ya?ml$/u.test(name));
    const lintWorkflows: string[] = [];
    for (const name of workflowNames) {
      const workflow = yaml.load(await readFile(join(workflowDirectory, name), "utf8")) as Workflow;
      if (runsLintOnPullRequest(workflow)) lintWorkflows.push(name);
    }

    expect(lintWorkflows).toEqual(["ci.yml"]);

    const ci = yaml.load(await readFile(join(workflowDirectory, "ci.yml"), "utf8")) as {
      jobs: Record<string, { name?: string; steps?: Array<{ run?: string }> }>;
    };
    expect(ci.jobs.lint?.name).toBe("ci / lint");
    expect(ci.jobs.lint?.steps?.some((step) => step.run === "pnpm run lint")).toBe(true);
  });
});
