import { describe, expect, it } from "vitest";
import { failureMessage } from "../../../src/action/failure-message.js";
import { createFinding, type Severity, summarizeFindings } from "../../../src/core/findings.js";
import { computeReadiness } from "../../../src/core/readiness.js";
import type { RunResult } from "../../../src/core/result.js";
import { boardPageData } from "../../../src/report/board/data.js";

function finding(ruleId: string, severity: Severity, message: string) {
  return createFinding({ ruleId, severity, message, resource: { path: "board.kicad_pcb", kind: "pcb" } });
}

function run(findings: ReturnType<typeof finding>[], notChecked: RunResult["notChecked"] = []): RunResult {
  return {
    schemaVersion: 1,
    tool: { name: "boardreadyops", version: "1.0.0" },
    summary: { ...summarizeFindings(findings, "high"), ...(notChecked.length > 0 ? { failed: true } : {}) },
    readiness: computeReadiness({
      requiredOutputs: [],
      recommendedOutputs: [],
      presentOutputs: new Set(),
      findings,
      failOn: "high",
    }),
    projects: [],
    findings,
    notChecked,
    fabrication: { bom: [], outputs: [] },
    generatedAt: "2026-12-25T10:00:00.000Z",
  };
}

const message = (result: RunResult) => failureMessage(result, boardPageData({ result }));

describe("why the job failed", () => {
  it("counts the problems that block, not every finding", () => {
    const result = run([
      finding("design.unique-references", "high", "R1 is used twice."),
      finding("design.unique-references", "high", "R2 is used twice."),
      finding("bom.missing-mpn", "low", "C1 has no part number."),
      finding("bom.missing-mpn", "low", "C2 has no part number."),
    ]);

    expect(message(result)).toBe(
      "1 problem to fix before you order, in 2 places. The summary of this run says what to do first.",
    );
  });

  it("names the checks that could not run", () => {
    const result = run([], [{ ruleId: "bom.lifecycle", project: "board.kicad_pro", message: "broken file" }]);

    expect(message(result)).toBe("1 check could not run, so this is not a pass: Lifecycle of parts.");
  });
});
