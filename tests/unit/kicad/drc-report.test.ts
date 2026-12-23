import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseKicadDiagnostics } from "../../../src/kicad/parsers/drc-report.js";

const fixture = (name: string) => path.resolve("tests/fixtures/kicad/reports", name);

describe("parseKicadDiagnostics (real KiCad 10 reports)", () => {
  it("ignores switched-off checks from a clean DRC report", async () => {
    const report = await fs.readFile(fixture("drc-clean.json"), "utf8");
    const parsed = JSON.parse(report) as { ignored_checks?: Array<{ key: string }>; violations: unknown[] };
    expect(parsed.violations).toEqual([]);
    expect(parsed.ignored_checks?.length).toBeGreaterThan(0);

    const diagnostics = parseKicadDiagnostics(report, "drc");

    expect(diagnostics).toEqual([]);
  });

  it("reports unconnected_items together with violations", async () => {
    const report = await fs.readFile(fixture("drc-violations-and-unconnected.json"), "utf8");
    const diagnostics = parseKicadDiagnostics(report, "drc");

    const types = diagnostics.map((d) => d.ruleId);
    expect(types).toContain("lib_footprint_issues");
    expect(types).toContain("unconnected_items");
    // Both a violation and an unconnected item must be present.
    expect(diagnostics.filter((d) => d.ruleId === "lib_footprint_issues")).toHaveLength(1);
    expect(diagnostics.filter((d) => d.ruleId === "unconnected_items")).toHaveLength(1);
  });

  it("reports only unconnected_items when there are no violations", async () => {
    const report = await fs.readFile(fixture("drc-unconnected-only.json"), "utf8");
    const diagnostics = parseKicadDiagnostics(report, "drc");

    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]).toMatchObject({
      ruleId: "unconnected_items",
      severity: "error",
      message: "Missing connection between items",
    });
  });

  it("reports ERC violations from multiple sheets and keeps the sheet path", async () => {
    const report = await fs.readFile(fixture("erc-multi-sheet.json"), "utf8");
    const diagnostics = parseKicadDiagnostics(report, "erc");

    expect(diagnostics).toHaveLength(2);
    expect(diagnostics.map((d) => d.ruleId)).toEqual(["label_dangling", "label_dangling"]);

    const sheetPaths = diagnostics.map(
      (d) => (d.raw as { sheet?: string; sheetPath?: string }).sheet ?? (d.raw as { sheetPath?: string }).sheetPath,
    );
    expect(sheetPaths).toEqual(["/", "/Child/"]);

    // The sheet identity must be preserved in raw data.
    for (const diagnostic of diagnostics) {
      expect(diagnostic.raw).toHaveProperty("sheet");
    }
  });

  it("treats an unknown JSON document as an error, not a clean result", () => {
    expect(() => parseKicadDiagnostics(JSON.stringify({ foo: "bar", nested: { x: 1 } }), "drc")).toThrow(
      /unsupported|unknown|unrecognized|not a.*kicad/i,
    );
    expect(() => parseKicadDiagnostics(JSON.stringify([1, 2, 3]), "erc")).toThrow(
      /unsupported|unknown|unrecognized|not a.*kicad/i,
    );
    expect(() => parseKicadDiagnostics(JSON.stringify("hello"), "drc")).toThrow(
      /unsupported|unknown|unrecognized|not a.*kicad/i,
    );
  });

  it("keeps the loose diagnostics/errors/warnings format as an explicit branch", () => {
    const diagnostics = parseKicadDiagnostics(
      JSON.stringify({
        diagnostics: [{ ruleId: "x", message: "diag" }],
        errors: [{ ruleId: "y", message: "err" }],
        warnings: [{ ruleId: "z", description: "warn" }],
      }),
      "drc",
    );
    expect(diagnostics.map((d) => [d.ruleId, d.message])).toEqual([
      ["x", "diag"],
      ["y", "err"],
      ["z", "warn"],
    ]);
  });
});
