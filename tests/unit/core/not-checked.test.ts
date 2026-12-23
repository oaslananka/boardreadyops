import { describe, expect, it } from "vitest";
import {
  applyNotCheckedOutcome,
  hasNotChecked,
  type NotCheckedRule,
  notCheckedList,
  notCheckedWarningList,
  resultDecision,
  runResultIsNonPass,
} from "../../../src/core/not-checked.js";

const entry: NotCheckedRule = {
  ruleId: "bom.evidence",
  project: "board.kicad_pro",
  message: "boom",
};

type OutcomeInput = Parameters<typeof runResultIsNonPass>[0];

const cases: Array<{
  name: string;
  input: OutcomeInput;
  entries: number;
  notChecked: boolean;
  nonPass: boolean;
  decision: "pass" | "fail" | "error";
}> = [
  { name: "nothing", input: {}, entries: 0, notChecked: false, nonPass: false, decision: "pass" },
  {
    name: "empty list",
    input: { notChecked: [] },
    entries: 0,
    notChecked: false,
    nonPass: false,
    decision: "pass",
  },
  {
    name: "one entry",
    input: { notChecked: [entry] },
    entries: 1,
    notChecked: true,
    nonPass: true,
    decision: "fail",
  },
  {
    name: "failed summary",
    input: { summary: { failed: true } },
    entries: 0,
    notChecked: false,
    nonPass: true,
    decision: "fail",
  },
  {
    name: "status failed",
    input: { status: "failed" },
    entries: 0,
    notChecked: false,
    nonPass: true,
    decision: "fail",
  },
  {
    name: "timed_out",
    input: { status: "timed_out" },
    entries: 0,
    notChecked: false,
    nonPass: false,
    decision: "error",
  },
];

describe("not-checked helpers", () => {
  it.each(cases)("$name", ({ input, entries, notChecked, nonPass, decision }) => {
    expect(notCheckedList(input)).toHaveLength(entries);
    expect(hasNotChecked(input)).toBe(notChecked);
    expect(runResultIsNonPass(input)).toBe(nonPass);
    expect(resultDecision(input)).toBe(decision);
  });

  it("builds warnings and blocks readiness only when a rule could not run", () => {
    expect(notCheckedWarningList([])).toEqual([]);
    expect(notCheckedWarningList([entry])).toEqual([
      "Rule bom.evidence could not be checked for board.kicad_pro: boom",
    ]);

    const summary = { failed: false };
    const readiness = { status: "ready" as const, warnings: ["existing"] };

    expect(applyNotCheckedOutcome(summary, readiness, [])).toEqual({
      summary: { failed: false },
      readiness: { status: "ready", warnings: ["existing"] },
    });
    expect(applyNotCheckedOutcome(summary, readiness, [entry])).toEqual({
      summary: { failed: true },
      readiness: {
        status: "blocked",
        warnings: ["existing", "Rule bom.evidence could not be checked for board.kicad_pro: boom"],
      },
    });
  });
});
