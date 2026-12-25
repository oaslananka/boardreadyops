import { describe, expect, it } from "vitest";
import type { RuleCheck } from "../../../src/core/context.js";
import { runPipeline } from "../../../src/core/pipeline.js";
import { boardPageData } from "../../../src/report/board/data.js";
import { writeFixture } from "../rules/helpers.js";

const PROJECT = {
  "board.kicad_pro": "{}",
  "board.kicad_sch": "(kicad_sch)",
  "board.kicad_pcb": '(kicad_pcb (gr_rect (start 0 0) (end 10 10) (layer "Edge.Cuts")))',
};

async function run(files: Record<string, string>) {
  const root = await writeFixture({ ...PROJECT, ...files });
  const checks: RuleCheck[] = [];
  const result = await runPipeline({ path: root, failOn: "never", onCheck: (check) => checks.push(check) });
  const state = (ruleId: string) => checks.find((check) => check.ruleId === ruleId);
  return { result, checks, state };
}

describe("checks that have nothing to look at", () => {
  it("does not call a check done when the files it reads are not there", async () => {
    const { state } = await run({});

    for (const ruleId of [
      "bom.eol-detection",
      "bom.lifecycle",
      "bom.single-source",
      "bom.unknown-lifecycle",
      "bom.risk-score",
      "firmware.arduino-pin-contract",
      "firmware.zephyr-pin-contract",
      "firmware.dependency-identification",
      "pinmap.verify",
      "manufacturing.mask-coverage",
      "manufacturing.board-edge-clearance",
      "release.artifact-provenance",
    ]) {
      expect(state(ruleId), ruleId).toMatchObject({ state: "no-input", reason: expect.any(String) });
    }
    expect(state("design.board-outline")).toMatchObject({ state: "ran" });
  });

  it("says which column of the parts list is missing", async () => {
    const { state } = await run({ "bom.csv": "Reference,Value,MPN\nR1,10k,RC0402\n" });

    expect(state("bom.eol-detection")).toMatchObject({
      state: "no-input",
      reason: expect.stringContaining("lifecycle"),
    });
    expect(state("bom.lifecycle")).toMatchObject({ state: "no-input" });
    expect(state("bom.single-source")).toMatchObject({
      state: "no-input",
      reason: expect.stringContaining("supplier"),
    });
    expect(state("bom.unknown-lifecycle")).toMatchObject({ state: "ran" });
  });

  it("calls the check done once the parts list carries the data", async () => {
    const { state } = await run({
      "bom.csv": "Reference,Value,MPN,Lifecycle,Supplier\nR1,10k,RC0402,Active,Mouser\n",
    });

    expect(state("bom.eol-detection")).toMatchObject({ state: "ran" });
    expect(state("bom.lifecycle")).toMatchObject({ state: "ran" });
    expect(state("bom.single-source")).toMatchObject({ state: "ran" });
  });

  it("lists such a check as not checked in the report, with the reason", async () => {
    const { result, checks } = await run({});

    const page = boardPageData({ result, checks });

    expect(page.checked_list.map(([name]) => name)).not.toContain("Discontinued parts");
    expect(page.not_checked).toContainEqual(["Discontinued parts", expect.stringContaining("parts list")]);
  });
});
