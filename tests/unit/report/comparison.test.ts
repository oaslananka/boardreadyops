import { describe, expect, it } from "vitest";
import type { RuleCheck } from "../../../src/core/context.js";
import { createFinding, type FindingInput, summarizeFindings } from "../../../src/core/findings.js";
import type { RunResult } from "../../../src/core/result.js";
import { boardPageData } from "../../../src/report/board/data.js";
import { answer, changeCounts } from "../../../src/report/board/words.js";
import { registerBuiltInRules } from "../../../src/rules/_index.js";

registerBuiltInRules();

function finding(message: string, input: Partial<FindingInput> = {}) {
  return createFinding({
    ruleId: "drc.clearance",
    severity: "high",
    message,
    project: "main.kicad_pro",
    resource: { path: "main.kicad_pcb", kind: "pcb" },
    ...input,
  });
}

function run(findings: ReturnType<typeof finding>[], rest: Partial<RunResult> = {}): RunResult {
  return {
    schemaVersion: 1,
    tool: { name: "boardreadyops", version: "1.75.0" },
    summary: summarizeFindings(findings, "high"),
    projects: [],
    findings,
    fabrication: { bom: [], outputs: [] },
    generatedAt: "2026-12-23T11:15:42.000Z",
    ...rest,
  };
}

const compared = (before: RunResult, now: RunResult, checks?: RuleCheck[]) =>
  boardPageData({ result: now, base: { result: before, name: "commit 1a2b3c4" }, ...(checks ? { checks } : {}) });

const changes = (data: ReturnType<typeof compared>) =>
  data.groups.flatMap((group) => group.places.map((place) => [group.key, place.text, place.change]));

describe("comparison with an earlier result", () => {
  it("says for every place whether it is new, fixed or was there before", () => {
    const data = compared(
      run([finding("old"), finding("gone"), finding("only before", { ruleId: "drc.hole" })]),
      run([finding("old"), finding("fresh")]),
    );
    expect(changes(data)).toEqual([
      ["drc.clearance", "old", "unchanged"],
      ["drc.clearance", "fresh", "new"],
      ["drc.clearance", "gone", "fixed"],
      ["drc.hole", "only before", "fixed"],
    ]);
    expect(changeCounts(data)).toEqual({ new: 1, fixed: 2, unchanged: 1 });
    expect(data.compared).toBe("commit 1a2b3c4");
  });

  it("counts equal findings one by one", () => {
    const twice = [finding("same"), finding("same")];
    expect(changeCounts(compared(run([finding("same")]), run(twice)))).toEqual({ new: 1, fixed: 0, unchanged: 1 });
    expect(changeCounts(compared(run(twice), run([finding("same")])))).toEqual({ new: 0, fixed: 1, unchanged: 1 });
  });

  it("does not count what was fixed in the answer", () => {
    const fixed = compared(run([finding("gone")]), run([]));
    expect(answer(fixed, true).tone).toBe("clear");
    const one = compared(run([finding("gone")]), run([finding("left")]));
    expect(answer(one, false).text).toContain("in 1 place.");
  });

  it("calls nothing fixed or new when its check did not run in one of the two results", () => {
    const notChecked = [{ ruleId: "drc.kicad", project: "main.kicad_pro", message: "KiCad was not found" }];
    const lost = compared(run([finding("before")]), run([], { notChecked }));
    expect(changes(lost)).toEqual([]);
    expect(lost.evidence.find(({ title }) => title === "Comparison")?.rows).toEqual([
      ["Compared with", "commit 1a2b3c4"],
      ["New", "0"],
      ["Fixed", "0"],
      ["Unchanged", "0"],
      ["Not compared", "1 earlier problem, because its check did not run this time: KiCad design rules"],
    ]);

    const appeared = compared(run([], { notChecked }), run([finding("now")]));
    expect(changes(appeared)).toEqual([["drc.clearance", "now", undefined]]);
    expect(appeared.evidence.find(({ title }) => title === "Comparison")?.rows.at(-1)).toEqual([
      "Not compared",
      "1 problem, because its check did not run in the earlier result: KiCad design rules",
    ]);
  });

  it("does not call a problem fixed because its check was switched off or left out", () => {
    const off: RuleCheck[] = [{ ruleId: "drc.kicad", project: "main.kicad_pro", state: "off" }];
    expect(changes(compared(run([finding("a"), finding("b")]), run([]), off))).toEqual([]);
  });

  it("has no changes without an earlier result", () => {
    const data = boardPageData({ result: run([finding("old")]) });
    expect(data.compared).toBeUndefined();
    expect(data.groups[0]?.places[0]?.change).toBeUndefined();
    expect(data.evidence.some(({ title }) => title === "Comparison")).toBe(false);
  });
});
