import { describe, expect, it } from "vitest";
import { runSummary } from "../../../src/cli/run-summary.js";
import { terminalColors } from "../../../src/cli/terminal.js";
import { createFinding, type Severity, summarizeFindings } from "../../../src/core/findings.js";
import type { RunResult } from "../../../src/core/result.js";

const colors = terminalColors({} as NodeJS.WritableStream, "never");

function result(findings: [ruleId: string, severity: Severity, message: string][]): RunResult {
  const list = findings.map(([ruleId, severity, message]) =>
    createFinding({ ruleId, severity, message, resource: { path: "stick.kicad_pcb", kind: "pcb" } }),
  );
  return {
    schemaVersion: 1,
    tool: { name: "boardreadyops", version: "1.0.0" },
    summary: summarizeFindings(list, "high"),
    projects: [
      {
        projectFile: "stick.kicad_pro",
        root: ".",
        schematicFiles: [],
        boardFiles: ["stick.kicad_pcb"],
        jobsetFiles: [],
      },
    ],
    findings: list,
    fabrication: { bom: [], outputs: [] },
    generatedAt: "2026-12-23T10:00:00.000Z",
  };
}

const summary = (input: RunResult, columns = 80) =>
  runSummary({
    result: input,
    checks: [{ ruleId: "a.one", project: "stick.kicad_pro", state: "ran" }],
    colors,
    columns,
  });

describe("summary of a run in the terminal", () => {
  it("answers first whether the board can be ordered", () => {
    const text = summary(
      result([
        ["acme.gap", "high", "Gap too small"],
        ["acme.gap", "high", "Gap too small"],
        ["acme.text", "medium", "Text is hard to read"],
        ["acme.info", "info", "Nothing to do"],
      ]),
    );
    expect(text.split("\n")).toEqual([
      "",
      "stick",
      "1 problem to fix before you order",
      "1 check ran.",
      "",
      "Fix before ordering",
      "  ◆ Gap too small, 2 places",
      "",
      "Look at these",
      "  ▲ Text is hard to read",
      "",
      "Good to know: 1 more",
      "",
    ]);
  });

  it("names the other projects of the folder", () => {
    const input = result([]);
    const [project] = input.projects;
    if (!project) throw new Error("no project");
    const several = { ...input, projects: [project, { ...project, projectFile: "b.kicad_pro" }] };
    expect(summary(several)).toContain("stick and 1 more project\n");
  });

  it("explains a missing KiCad without cutting the sentence", () => {
    const text = summary(
      result([
        ["drc.kicad-cli-unavailable", "info", "kicad-cli not available, skipped DRC."],
        ["erc.kicad-cli-unavailable", "info", "kicad-cli not available, skipped ERC."],
      ]),
      60,
    );
    expect(text).toContain("KiCad was not found, so this did not run: KiCad design\nrules, KiCad electrical rules.\n");
    expect(text).toContain("--kicad-cli <path>.");
  });

  it("lists notes when there is nothing else to show", () => {
    expect(summary(result([["acme.info", "info", "Revision is not set"]]))).toContain(
      "Good to know\n  ● Revision is not set",
    );
  });

  it("says that nothing was found and how much was checked", () => {
    expect(summary(result([]))).toContain("Nothing found that blocks an order\n1 check ran.");
  });

  it("does not call a board clear when a check could not run", () => {
    const input = {
      ...result([]),
      notChecked: [{ ruleId: "erc.kicad", project: "stick.kicad_pro", message: "failed" }],
    };
    const text = summary(input);
    expect(text).toContain("Not fully checked");
    expect(text).toContain("Could not be checked: KiCad electrical rules.");
  });

  it("stays on one screen and says how many lines are left out", () => {
    const many = Array.from({ length: 30 }, (_, index): [string, Severity, string] => [
      `acme.rule${index}`,
      index < 15 ? "high" : "medium",
      `Problem ${index} ${"with a long explanation ".repeat(6)}`,
    ]);
    const lines = summary(result(many)).split("\n");
    expect(lines.length).toBeLessThanOrEqual(20);
    expect(Math.max(...lines.map((line) => line.length))).toBeLessThanOrEqual(80);
    expect(lines.join("\n")).toContain("7 more");
    expect(lines.join("\n")).toContain("Look at these: 15 more");
  });

  it("removes control characters that come from a design file", () => {
    expect(summary(result([["acme.gap", "high", "Net \u001b[2J\u0007 name"]]))).toContain("◆ Net name");
  });
});
