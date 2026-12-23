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

    // The sheet identity is kept in raw data under the `sheet` key only.
    expect(diagnostics.map((d) => (d.raw as { sheet?: string }).sheet)).toEqual(["/", "/Child/"]);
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
      { allowLoose: true },
    );
    expect(diagnostics.map((d) => [d.ruleId, d.message])).toEqual([
      ["x", "diag"],
      ["y", "err"],
      ["z", "warn"],
    ]);
  });

  it("treats a loose entry without usable text as a diagnostic of a KiCad report", () => {
    const diagnostics = parseKicadDiagnostics(
      JSON.stringify({ warnings: [{ type: "unconnected_pin", severity: "error" }] }),
      "drc",
      { allowLoose: true },
    );
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]).toMatchObject({
      ruleId: "unconnected_pin",
      severity: "error",
      message: "KiCad reported unconnected_pin without a description",
    });
  });

  it("rejects the loose diagnostics/errors/warnings format without the allowLoose option", () => {
    expect(() => parseKicadDiagnostics(JSON.stringify({ errors: [] }), "drc")).toThrow(/Unsupported/);
  });
});

describe("parseKicadDiagnostics report validation", () => {
  it("rejects a DRC report document that has no violations list", () => {
    const text = JSON.stringify({
      $schema: "https://schemas.kicad.org/drc.v2.json",
      kicad_version: "11.0.0",
      results: [{ type: "clearance", description: "x" }],
    });
    expect(() => parseKicadDiagnostics(text, "drc")).toThrow(/missing required field "violations"/);
    expect(() => parseKicadDiagnostics(text, "drc")).toThrow(/\$schema: drc\.v2\.json/);
  });

  it("rejects a document that only declares kicad_version", () => {
    expect(() => parseKicadDiagnostics(JSON.stringify({ kicad_version: "10.0.9" }), "drc")).toThrow(
      /Unsupported KiCad DRC report format/,
    );
  });

  it("keeps an entry without usable text as a diagnostic", () => {
    const diagnostics = parseKicadDiagnostics(
      JSON.stringify({
        $schema: "https://schemas.kicad.org/drc.v1.json",
        violations: [{ type: "clearance", severity: "error", items: [] }],
      }),
      "drc",
    );
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]).toMatchObject({
      ruleId: "clearance",
      severity: "error",
      message: "KiCad reported clearance without a description",
    });
  });

  it("rejects an entry with a wrong field type", () => {
    expect(() => parseKicadDiagnostics(JSON.stringify({ violations: [{ type: 5, description: "x" }] }), "drc")).toThrow(
      /Invalid KiCad diagnostic entry: field "type"/,
    );
    expect(() => parseKicadDiagnostics(JSON.stringify({ violations: [{ type: 5, description: "x" }] }), "drc")).toThrow(
      /expected string/,
    );
  });

  it("rejects a violations value that is not a list", () => {
    expect(() => parseKicadDiagnostics(JSON.stringify({ violations: { a: 1 } }), "drc")).toThrow(
      /field "violations" must be a list/,
    );
  });

  it("rejects an entry that is not an object", () => {
    expect(() => parseKicadDiagnostics(JSON.stringify({ violations: [5] }), "drc")).toThrow(/expected an object/);
  });

  it("rejects an entry without any usable field", () => {
    expect(() => parseKicadDiagnostics(JSON.stringify({ violations: [{}] }), "drc")).toThrow(/no usable field/);
  });

  it("rejects an ERC report given with kind drc and a DRC report given with kind erc", () => {
    const ercReport = JSON.stringify({
      $schema: "https://schemas.kicad.org/erc.v1.json",
      sheets: [{ path: "/", violations: [] }],
    });
    expect(() => parseKicadDiagnostics(ercReport, "drc")).toThrow(/Expected a KiCad DRC report but got an ERC report/);
    expect(() => parseKicadDiagnostics(ercReport, "drc")).toThrow(/\$schema: erc\.v1\.json/);

    const drcReport = JSON.stringify({ violations: [] });
    expect(() => parseKicadDiagnostics(drcReport, "erc")).toThrow(/Expected a KiCad ERC report but got a DRC report/);
  });

  it("rejects an ERC report whose sheet has no violations list", () => {
    const ercReport = JSON.stringify({
      $schema: "https://schemas.kicad.org/erc.v1.json",
      sheets: [{ path: "/" }],
    });
    expect(() => parseKicadDiagnostics(ercReport, "erc")).toThrow(/missing required field "violations"/);
    expect(() => parseKicadDiagnostics(ercReport, "erc")).toThrow(/\$schema: erc\.v1\.json/);
  });

  it("takes the kind from the last path part of the $schema URL", () => {
    // A $schema that does not name drc or erc does not identify the kind.
    expect(() =>
      parseKicadDiagnostics(JSON.stringify({ $schema: "https://schemas.kicad.org/other-erc.json" }), "drc"),
    ).toThrow(/cannot determine the report kind/);
    expect(() => parseKicadDiagnostics(JSON.stringify({ $schema: "https://example.com/other.json" }), "drc")).toThrow(
      /cannot determine the report kind/,
    );
    // The $schema decides, even when the other kind's fields are present.
    expect(() =>
      parseKicadDiagnostics(
        JSON.stringify({ $schema: "https://schemas.kicad.org/erc.v1.json", violations: [] }),
        "erc",
      ),
    ).toThrow(/missing required field "sheets"/);
  });

  it("rejects an empty report instead of returning a clean result", () => {
    expect(() => parseKicadDiagnostics("", "drc")).toThrow(/KiCad DRC report is empty/);
    expect(() => parseKicadDiagnostics("   ", "erc")).toThrow(/KiCad ERC report is empty/);
  });

  it("keeps a 1 MB $schema short in the error message", () => {
    const schema = `https://schemas.kicad.org/${"a".repeat(1024 * 1024)}.json`;
    let message = "";
    try {
      parseKicadDiagnostics(JSON.stringify({ $schema: schema }), "drc");
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toContain("cannot determine the report kind");
    expect(message.length).toBeGreaterThan(0);
    expect(message.length).toBeLessThan(300);
  });

  it("removes escape sequences and line breaks from the $schema hint", () => {
    const schema = "https://schemas.kicad.org/\u001b[31mdrc\n::error::x.json";
    let message = "";
    try {
      parseKicadDiagnostics(JSON.stringify({ $schema: schema }), "drc");
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).not.toContain("\u001b[31m");
    expect(message).not.toContain("\n::error::x");
    expect(message).not.toContain("\u001b");
    expect(message).not.toContain("\n");
  });

  it("does not echo the report text for invalid JSON", () => {
    let message = "";
    try {
      parseKicadDiagnostics('{"a": SECRET_NAM', "drc");
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toContain("not valid JSON");
    expect(message).not.toContain("SECRET_NAM");
  });

  it("reports the manager hostile cases as errors or as synthetic diagnostics", () => {
    // 1. A document that only declares $schema and kicad_version.
    expect(() =>
      parseKicadDiagnostics(
        JSON.stringify({
          $schema: "https://schemas.kicad.org/drc.v2.json",
          kicad_version: "11.0.0",
          results: [{ type: "clearance", description: "x" }],
        }),
        "drc",
      ),
    ).toThrow(/missing required field "violations"/);

    // 2. A document that only declares kicad_version.
    expect(() => parseKicadDiagnostics(JSON.stringify({ kicad_version: "10.0.9" }), "drc")).toThrow(
      /Unsupported KiCad DRC report format/,
    );

    // 3. An entry without usable text stays as a diagnostic.
    const withoutText = parseKicadDiagnostics(
      JSON.stringify({ violations: [{ type: "clearance", severity: "error", items: [] }] }),
      "drc",
    );
    expect(withoutText).toHaveLength(1);
    expect(withoutText[0]).toMatchObject({
      ruleId: "clearance",
      severity: "error",
      message: "KiCad reported clearance without a description",
    });

    // 4. A wrong type in one field throws.
    expect(() => parseKicadDiagnostics(JSON.stringify({ violations: [{ type: 5, description: "x" }] }), "drc")).toThrow(
      /Invalid KiCad diagnostic entry: field "type"/,
    );

    // 5. A violations value that is not a list throws.
    expect(() => parseKicadDiagnostics(JSON.stringify({ violations: { a: 1 } }), "drc")).toThrow(
      /field "violations" must be a list/,
    );

    // 6. An ERC report given with kind drc throws.
    expect(() =>
      parseKicadDiagnostics(
        JSON.stringify({ $schema: "https://schemas.kicad.org/erc.v1.json", sheets: [{ path: "/", violations: [] }] }),
        "drc",
      ),
    ).toThrow(/Expected a KiCad DRC report but got an ERC report/);

    // 7. Empty text throws.
    expect(() => parseKicadDiagnostics("", "drc")).toThrow(/KiCad DRC report is empty/);
  });

  it("rejects an entry that is null, an array, or a number", () => {
    expect(() => parseKicadDiagnostics(JSON.stringify({ violations: [null] }), "drc")).toThrow(
      /Invalid KiCad diagnostic entry: expected an object, got null/,
    );
    expect(() => parseKicadDiagnostics(JSON.stringify({ violations: [[1]] }), "drc")).toThrow(
      /Invalid KiCad diagnostic entry: expected an object, got array/,
    );
    expect(() => parseKicadDiagnostics(JSON.stringify({ violations: [42] }), "drc")).toThrow(
      /Invalid KiCad diagnostic entry: expected an object, got number/,
    );
  });

  it("rejects a loose report with an invalid entry", () => {
    expect(() =>
      parseKicadDiagnostics(JSON.stringify({ diagnostics: "not-an-array" }), "drc", { allowLoose: true }),
    ).toThrow(/Unsupported KiCad DRC report format/);
  });

  it("keeps loose entries from errors and warnings lists", () => {
    const diagnostics = parseKicadDiagnostics(
      JSON.stringify({
        errors: [{ type: "err_rule", description: "an error" }],
        warnings: [{ ruleId: "warn_rule", message: "a warning" }],
      }),
      "drc",
      { allowLoose: true },
    );
    expect(diagnostics.map((d) => [d.ruleId, d.message])).toEqual([
      ["err_rule", "an error"],
      ["warn_rule", "a warning"],
    ]);
  });

  it("rejects an ERC sheet that is not an object", () => {
    expect(() =>
      parseKicadDiagnostics(
        JSON.stringify({ $schema: "https://schemas.kicad.org/erc.v1.json", sheets: [null] }),
        "erc",
      ),
    ).toThrow(/sheet entry must be an object/);
  });

  it("rejects a report without $schema that has the wrong structure", () => {
    expect(() => parseKicadDiagnostics(JSON.stringify({ violations: "nope" }), "drc")).toThrow(
      /field "violations" must be a list/,
    );
    expect(() => parseKicadDiagnostics(JSON.stringify({ sheets: {} }), "erc")).toThrow(/field "sheets" must be a list/);
  });

  it("rejects a non-record loose payload when allowLoose is true", () => {
    expect(() => parseKicadDiagnostics(JSON.stringify([1, 2, 3]), "drc", { allowLoose: true })).toThrow(
      /Unsupported KiCad DRC report format/,
    );
  });
});
