import path from "node:path";
import { describe, expect, it } from "vitest";
import type { PipelineOptions, RuleCheck } from "../../../src/core/context.js";
import { runPipeline } from "../../../src/core/pipeline.js";
import { listRules } from "../../../src/core/rule-registry.js";
import { writeFixture } from "../rules/helpers.js";

async function checksOf(config: string, options: Partial<PipelineOptions> = {}): Promise<Map<string, string>> {
  const root = await writeFixture({
    "board.kicad_pro": "{}",
    "board.kicad_sch": "(kicad_sch)",
    "board.kicad_pcb": "(kicad_pcb)",
    "boardreadyops.yml": `version: 1\n${config}`,
  });
  const checks: RuleCheck[] = [];
  await runPipeline({
    cwd: root,
    path: root,
    kicadCli: path.join(root, "missing-kicad-cli"),
    ...options,
    onCheck: (check) => checks.push(check),
  });
  expect(new Set(checks.map((check) => check.project))).toEqual(new Set(["board.kicad_pro"]));
  expect(checks).toHaveLength(listRules().length);
  return new Map(checks.map((check) => [check.ruleId, check.state]));
}

describe("pipeline check list", () => {
  it("says for every rule whether it looked at the project", async () => {
    const checks = await checksOf(
      "rules:\n  release.revision-set:\n    enabled: false\n  release.changelog-present: false\n",
    );
    expect(checks.get("design.board-outline")).toBe("ran");
    expect(checks.get("release.revision-set")).toBe("off");
    expect(checks.get("release.changelog-present")).toBe("off");
    expect(checks.get("manufacturing.fiducials")).toBe("opt-in");
  });

  it("counts an opt-in rule as run once the configuration turns it on", async () => {
    const checks = await checksOf("rules:\n  manufacturing.fiducials:\n    enabled: true\n");
    expect(checks.get("manufacturing.fiducials")).toBe("ran");
  });

  it("separates rules that the caller left out", async () => {
    expect((await checksOf("", { skips: ["design.board-outline"] })).get("design.board-outline")).toBe("not-selected");
    const only = await checksOf("", { rules: ["design.board-outline"] });
    expect(only.get("design.board-outline")).toBe("ran");
    expect(only.get("release.revision-set")).toBe("not-selected");
  });
});

describe("rules that run at the same time", () => {
  it("give the same result as one after another", async () => {
    const root = path.resolve("tests/fixtures/multicad/kicad-esp32");
    const run = async (concurrency: number) => {
      const checks: RuleCheck[] = [];
      const kicadCli = path.join(root, "missing-kicad-cli");
      const { findings, notChecked } = await runPipeline({
        path: root,
        kicadCli,
        concurrency,
        onCheck: (check) => checks.push(check),
      });
      return { findings, notChecked, checks };
    };
    const alone = await run(1);
    expect(alone.findings.length).toBeGreaterThan(5);
    expect(await run(4)).toEqual(alone);
  });
});
