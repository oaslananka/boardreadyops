import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { runPipeline } from "../../../src/core/pipeline.js";
import { MAX_KICAD_TEXT_BYTES } from "../../../src/kicad/project-model.js";
import { loadProjectSchematicRows } from "../../../src/rules/bom/schematic-rows.js";
import { writeFixture } from "../rules/helpers.js";

const emptySchematic = "(kicad_sch)";
const emptyBoard = '(kicad_pcb (title_block (rev "")))';

describe("BOM attribution on the run result", () => {
  it("reports one BOM entry per discovered project, keyed by the project file", async () => {
    const root = await writeFixture({
      "hardware/main/main.kicad_pro": "{}",
      "hardware/main/main.kicad_sch": emptySchematic,
      "hardware/main/main.kicad_pcb": emptyBoard,
      "hardware/prototype/prototype.kicad_pro": "{}",
      "hardware/prototype/prototype.kicad_sch": emptySchematic,
      "hardware/prototype/prototype.kicad_pcb": emptyBoard,
    });

    const result = await runPipeline({
      path: root,
      rules: ["release.revision-set"],
      failOn: "never",
    });

    expect(result.boms?.map((bom) => bom.project)).toEqual([
      "hardware/main/main.kicad_pro",
      "hardware/prototype/prototype.kicad_pro",
    ]);
  });

  it("evaluates BOM-eligible components in declared KiCad hierarchical sheets, not unrelated designs", async () => {
    const root = await writeFixture({
      "main.kicad_pro": "{}",
      "main.kicad_sch":
        '(kicad_sch (sheet (property "Sheetname" "Power") (property "Sheetfile" "sch/power.kicad_sch")))',
      "main.kicad_pcb": emptyBoard,
      "sch/power.kicad_sch":
        '(kicad_sch (symbol (in_bom yes) (property "Reference" "U1") (property "MPN" "POWER-IC")) (symbol (in_bom yes) (property "Reference" "R1")) (symbol (in_bom no) (property "Reference" "FID1")) (symbol (property "Reference" "#PWR01")))',
      "sch/unreferenced.kicad_sch": '(kicad_sch (symbol (property "Reference" "U99")))',
      "other/other.kicad_pro": "{}",
      "other/other.kicad_sch": '(kicad_sch (symbol (property "Reference" "U88")))',
      "other/other.kicad_pcb": emptyBoard,
      "boardreadyops.yml": "version: 1\nfail-on: never\n",
    });

    const result = await runPipeline({
      path: root,
      project: "main.kicad_pro",
      rules: ["bom.missing-mpn"],
      failOn: "never",
    });
    expect(result.boms).toHaveLength(1);
    expect(result.boms?.[0]?.components.map((component) => component.reference)).toEqual(["U1", "R1"]);
    expect(result.fabrication.bom.map((row) => row.reference)).toEqual(["R1", "U1"]);
    expect(result.fabrication.bom.every((row) => row.sourcePath === "sch/power.kicad_sch")).toBe(true);
    expect(
      result.findings
        .filter((finding) => finding.ruleId === "bom.missing-mpn")
        .map((finding) => finding.details?.reference),
    ).toEqual(["R1"]);
  });

  it("resolves repeated sheet symbols by the active project and full UUID instance path", async () => {
    const rootId = "00000000-0000-0000-0000-000000000001";
    const left = "00000000-0000-0000-0000-000000000002";
    const right = "00000000-0000-0000-0000-000000000003";
    const root = await writeFixture({
      "main.kicad_pro": "{}",
      "main.kicad_sch": `(kicad_sch (uuid ${rootId}) (sheet (uuid ${left}) (property "Sheetfile" "channel.kicad_sch")) (sheet (uuid ${right}) (property "Sheetfile" "channel.kicad_sch")))`,
      "main.kicad_pcb": emptyBoard,
      "channel.kicad_sch": `(kicad_sch (symbol (property "Reference" "R99") (instances (project "foreign" (path "/${rootId}/${left}" (reference "R88"))) (project "main" (path "/${rootId}/${left}" (reference "R1")) (path "/${rootId}/${right}" (reference "R2"))))))`,
      "boardreadyops.yml": "version: 1\nfail-on: never\n",
    });
    const result = await runPipeline({ path: root, rules: ["bom.missing-mpn"], failOn: "never" });
    expect(result.boms?.[0]?.components.map((component) => component.reference)).toEqual(["R1", "R2"]);
    expect(
      result.findings
        .filter((finding) => finding.ruleId === "bom.missing-mpn")
        .map((finding) => finding.details?.reference),
    ).toEqual(["R1", "R2"]);
  });

  it("accepts a unique unnamed KiCad project instance at the exact sheet path without borrowing named foreign references", async () => {
    const rootId = "00000000-0000-0000-0000-000000000001";
    const pageId = "00000000-0000-0000-0000-000000000002";
    const root = await writeFixture({
      "main.kicad_pro": "{}",
      "main.kicad_sch": `(kicad_sch (uuid ${rootId}) (sheet (uuid ${pageId}) (property "Sheetfile" "child.kicad_sch")))`,
      "main.kicad_pcb": emptyBoard,
      "child.kicad_sch": `(kicad_sch (symbol (property "Reference" "D3") (instances (project "" (path "/${rootId}/${pageId}" (reference "D3"))) (project "foreign" (path "/${rootId}/${pageId}" (reference "D99"))))))`,
    });
    const result = await runPipeline({ path: root, rules: ["bom.missing-mpn"], failOn: "never" });
    expect(result.boms?.[0]?.components.map((row) => row.reference)).toEqual(["D3"]);
  });

  it("follows nested legacy sheet declarations and excludes library definitions and DNP findings", async () => {
    const root = await writeFixture({
      "main.kicad_pro": "{}",
      "main.kicad_sch": '(kicad_sch (sheet (property "Sheetfile" "sch/power.kicad_sch")))',
      "main.kicad_pcb": emptyBoard,
      "sch/power.kicad_sch": '(kicad_sch (sheet (property "Sheet file" "nested/detail.kicad_sch")))',
      "sch/nested/detail.kicad_sch":
        '(kicad_sch (lib_symbols (symbol "Fake" (property "Reference" "U99"))) (symbol (property "Reference" "R1") (dnp yes)) (symbol (property "Reference" "U1") (property "MPN" "ACTUAL")))',
    });
    const result = await runPipeline({ path: root, rules: ["bom.missing-mpn"], failOn: "never" });
    expect(result.boms?.[0]?.components.map(({ reference, dnp }) => [reference, dnp])).toEqual([
      ["R1", true],
      ["U1", false],
    ]);
    expect(result.findings.filter((finding) => finding.ruleId === "bom.missing-mpn")).toEqual([]);
  });

  it.each([
    "../outside.kicad_sch",
    "other/other.kicad_sch",
    "missing.kicad_sch",
    "main.kicad_sch",
    "C:/external.kicad_sch",
  ])("records unsafe, missing or cyclic sheet references as not checked: %s", async (reference) => {
    const root = await writeFixture({
      "main/main.kicad_pro": "{}",
      "main/main.kicad_sch": `(kicad_sch (sheet (property "Sheetfile" "${reference}")))`,
      "main/main.kicad_pcb": emptyBoard,
      "outside.kicad_sch": '(kicad_sch (symbol (property "Reference" "U99")))',
      "main/other/other.kicad_pro": "{}",
      "main/other/other.kicad_sch": '(kicad_sch (symbol (property "Reference" "U88")))',
    });
    const result = await runPipeline({
      path: root,
      project: "main/main.kicad_pro",
      rules: ["bom.missing-mpn"],
      failOn: "never",
    });
    expect(result.notChecked).toEqual([
      expect.objectContaining({
        ruleId: "bom.missing-mpn",
        project: "main/main.kicad_pro",
        message: expect.stringContaining("BOM schematic hierarchy"),
      }),
    ]);
    expect(result.findings.filter((finding) => finding.ruleId === "bom.missing-mpn")).toEqual([]);
    expect(result.summary.failed).toBe(true);
    expect(result.readiness?.status).toBe("blocked");
  });

  it("records duplicate designators across repeated sheet instances as not checked rather than double counting them", async () => {
    const rootId = "00000000-0000-0000-0000-000000000001";
    const left = "00000000-0000-0000-0000-000000000002";
    const right = "00000000-0000-0000-0000-000000000003";
    const root = await writeFixture({
      "main.kicad_pro": "{}",
      "main.kicad_sch": `(kicad_sch (uuid ${rootId}) (sheet (uuid ${left}) (property "Sheetfile" "child.kicad_sch")) (sheet (uuid ${right}) (property "Sheetfile" "child.kicad_sch")))`,
      "main.kicad_pcb": emptyBoard,
      "child.kicad_sch": `(kicad_sch (symbol (property "Reference" "R1") (instances (project "main" (path "/${rootId}/${left}" (reference "R1")) (path "/${rootId}/${right}" (reference "R1"))))))`,
    });
    const result = await runPipeline({ path: root, rules: ["bom.missing-mpn"], failOn: "never" });
    expect(result.notChecked).toEqual([
      expect.objectContaining({
        ruleId: "bom.missing-mpn",
        message: expect.stringContaining("BOM schematic hierarchy"),
      }),
    ]);
    expect(result.summary.failed).toBe(true);
  });

  it("records repeated sheet references that have no instance-level designators as not checked", async () => {
    const root = await writeFixture({
      "main.kicad_pro": "{}",
      "main.kicad_sch":
        '(kicad_sch (sheet (property "Sheetfile" "child.kicad_sch")) (sheet (property "Sheetfile" "child.kicad_sch")))',
      "main.kicad_pcb": emptyBoard,
      "child.kicad_sch": '(kicad_sch (symbol (property "Reference" "R1")))',
    });
    const result = await runPipeline({ path: root, rules: ["bom.missing-mpn"], failOn: "never" });
    expect(result.notChecked).toEqual([
      expect.objectContaining({
        ruleId: "bom.missing-mpn",
        message: expect.stringContaining("BOM schematic hierarchy"),
      }),
    ]);
    expect(result.summary.failed).toBe(true);
  });

  it("records a declared sheet inside a directory alias pointing outside the project as not checked", async () => {
    const root = await writeFixture({
      "main/main.kicad_pro": "{}",
      "main/main.kicad_sch": '(kicad_sch (sheet (property "Sheetfile" "linked/child.kicad_sch")))',
      "main/main.kicad_pcb": emptyBoard,
      "foreign/child.kicad_sch": '(kicad_sch (symbol (property "Reference" "R99")))',
    });
    await fs.symlink(
      path.join(root, "foreign"),
      path.join(root, "main", "linked"),
      process.platform === "win32" ? "junction" : "dir",
    );
    const result = await runPipeline({
      path: root,
      project: "main/main.kicad_pro",
      rules: ["bom.missing-mpn"],
      failOn: "never",
    });
    expect(result.notChecked).toEqual([
      expect.objectContaining({
        ruleId: "bom.missing-mpn",
        message: expect.stringContaining("BOM schematic hierarchy"),
      }),
    ]);
    expect(result.summary.failed).toBe(true);
  });

  it("records malformed declared pages as not checked instead of returning partial BOM evidence", async () => {
    const root = await writeFixture({
      "main.kicad_pro": "{}",
      "main.kicad_sch": '(kicad_sch (sheet (property "Sheetfile" "child.kicad_sch")))',
      "main.kicad_pcb": emptyBoard,
      "child.kicad_sch": '(kicad_sch (symbol (property "Reference" "R1"))',
    });
    const result = await runPipeline({ path: root, rules: ["bom.missing-mpn"], failOn: "never" });
    expect(result.notChecked).toEqual([
      expect.objectContaining({ ruleId: "bom.missing-mpn", message: expect.stringContaining("malformed schematic") }),
    ]);
    expect(result.summary.failed).toBe(true);
  });

  it("records excessive sheet fan-out as not checked before reading the declared children", async () => {
    const root = await writeFixture({
      "main.kicad_pro": "{}",
      "main.kicad_sch": `(kicad_sch ${Array.from({ length: 500 }, (_, index) => `(sheet (property "Sheetfile" "child${index}.kicad_sch"))`).join(" ")})`,
      "main.kicad_pcb": emptyBoard,
    });
    const result = await runPipeline({ path: root, rules: ["bom.missing-mpn"], failOn: "never" });
    expect(result.notChecked).toEqual([
      expect.objectContaining({ ruleId: "bom.missing-mpn", message: expect.stringContaining("maximum sheet count") }),
    ]);
    expect(result.summary.failed).toBe(true);
  });

  it("does not present partial schematic BOM evidence in a non-BOM scan of a broken hierarchy", async () => {
    const root = await writeFixture({
      "main.kicad_pro": "{}",
      "main.kicad_sch":
        '(kicad_sch (symbol (property "Reference" "R1")) (sheet (property "Sheetfile" "missing.kicad_sch")))',
      "main.kicad_pcb": emptyBoard,
    });
    const result = await runPipeline({ path: root, rules: ["release.revision-set"], failOn: "never" });
    expect(result.fabrication.bom).toEqual([]);
    expect(result.fabrication.outputs.find((output) => output.kind === "bom")?.files).toEqual([]);
    expect(result.boms?.[0]?.components).toEqual([]);
    expect(result.notChecked ?? []).toEqual([]);
  });

  it("records a named foreign symbol instance as not checked even at the expected sheet path", async () => {
    const id = "00000000-0000-0000-0000-000000000001";
    const root = await writeFixture({
      "main.kicad_pro": "{}",
      "main.kicad_sch": `(kicad_sch (uuid ${id}) (symbol (property "Reference" "R1") (instances (project "foreign" (path "/${id}" (reference "R9"))))))`,
      "main.kicad_pcb": emptyBoard,
    });
    const result = await runPipeline({ path: root, rules: ["bom.missing-mpn"], failOn: "never" });
    expect(result.notChecked).toEqual([
      expect.objectContaining({
        ruleId: "bom.missing-mpn",
        message: expect.stringContaining("instance reference is missing or ambiguous"),
      }),
    ]);
    expect(result.summary.failed).toBe(true);
  });

  it("records a sheet without a declared filename as not checked", async () => {
    const root = await writeFixture({
      "main.kicad_pro": "{}",
      "main.kicad_sch": '(kicad_sch (sheet (property "Sheetname" "Missing")))',
      "main.kicad_pcb": emptyBoard,
    });
    const result = await runPipeline({ path: root, rules: ["bom.missing-mpn"], failOn: "never" });
    expect(result.notChecked).toEqual([
      expect.objectContaining({
        ruleId: "bom.missing-mpn",
        message: expect.stringContaining("missing its declared filename"),
      }),
    ]);
    expect(result.summary.failed).toBe(true);
  });

  it("records a same-path duplicate sheet UUID as not checked", async () => {
    const rootId = "00000000-0000-0000-0000-000000000001";
    const pageId = "00000000-0000-0000-0000-000000000002";
    const root = await writeFixture({
      "main.kicad_pro": "{}",
      "main.kicad_sch": `(kicad_sch (uuid ${rootId}) (sheet (uuid ${pageId}) (property "Sheetfile" "a.kicad_sch")) (sheet (uuid ${pageId}) (property "Sheetfile" "b.kicad_sch")))`,
      "main.kicad_pcb": emptyBoard,
      "a.kicad_sch": "(kicad_sch)",
      "b.kicad_sch": "(kicad_sch)",
    });
    const result = await runPipeline({ path: root, rules: ["bom.missing-mpn"], failOn: "never" });
    expect(result.notChecked).toEqual([
      expect.objectContaining({
        ruleId: "bom.missing-mpn",
        message: expect.stringContaining("BOM schematic hierarchy"),
      }),
    ]);
    expect(result.summary.failed).toBe(true);
  });

  it("keeps hostile fan-out from producing partial BOM evidence even during a non-BOM scan", async () => {
    const root = await writeFixture({
      "main.kicad_pro": "{}",
      "main.kicad_sch": `(kicad_sch ${Array.from({ length: 500 }, (_, index) => `(sheet (property "Sheetfile" "child${index}.kicad_sch"))`).join(" ")})`,
      "main.kicad_pcb": emptyBoard,
    });
    const result = await runPipeline({ path: root, rules: ["release.revision-set"], failOn: "never" });
    expect(result.fabrication.bom).toEqual([]);
    expect(result.boms?.[0]?.components).toEqual([]);
    expect(result.notChecked).toEqual([
      expect.objectContaining({
        ruleId: "bom.evidence",
        project: "main.kicad_pro",
        message: expect.stringContaining("maximum sheet count"),
      }),
    ]);
    expect(result.summary.failed).toBe(true);
    expect(result.readiness?.status).toBe("blocked");
  });

  it("does not add a duplicate BOM-evidence not-checked entry when a full run already reported the hierarchy", async () => {
    const root = await writeFixture({
      "main.kicad_pro": "{}",
      "main.kicad_sch": `(kicad_sch ${Array.from({ length: 500 }, (_, index) => `(sheet (property "Sheetfile" "child${index}.kicad_sch"))`).join(" ")})`,
      "main.kicad_pcb": emptyBoard,
    });
    const result = await runPipeline({ path: root, failOn: "never" });
    const notChecked = result.notChecked ?? [];
    const bomEvidence = notChecked.filter((entry) => entry.ruleId === "bom.evidence");
    const bomRuleEntries = notChecked.filter(
      (entry) => entry.ruleId.startsWith("bom.") && entry.ruleId !== "bom.evidence",
    );
    expect(bomRuleEntries.length).toBeGreaterThan(0);
    expect(bomEvidence).toEqual([]);
    expect(result.summary.failed).toBe(true);
    expect(result.readiness?.status).toBe("blocked");
  });

  it("rejects non-file and oversized schematic pages before reading their contents", async () => {
    const root = await writeFixture({
      "main.kicad_pro": "{}",
      "main.kicad_sch": '(kicad_sch (sheet (property "Sheetfile" "child.kicad_sch")))',
    });
    const project = {
      root: ".",
      projectFile: "main.kicad_pro",
      schematicFiles: ["main.kicad_sch"],
      boardFiles: [],
      jobsetFiles: [],
    };
    const child = path.join(root, "child.kicad_sch");
    await fs.mkdir(child);
    await expect(loadProjectSchematicRows(root, project)).rejects.toThrow("BOM schematic hierarchy");
    await fs.rmdir(child);
    await fs.writeFile(child, "(kicad_sch)");
    await fs.truncate(child, MAX_KICAD_TEXT_BYTES + 1);
    await expect(loadProjectSchematicRows(root, project)).rejects.toThrow("maximum file size");
  });

  it("rejects an aggregate byte budget overflow before reading the next page", async () => {
    const root = await writeFixture({
      "main.kicad_pro": "{}",
      "main.kicad_sch":
        '(kicad_sch (sheet (property "Sheetfile" "a.kicad_sch")) (sheet (property "Sheetfile" "b.kicad_sch")))',
      "a.kicad_sch": "(kicad_sch)",
      "b.kicad_sch": "(kicad_sch)",
    });
    const project = {
      root: ".",
      projectFile: "main.kicad_pro",
      schematicFiles: ["main.kicad_sch"],
      boardFiles: [],
      jobsetFiles: [],
    };
    const stat = fs.stat.bind(fs);
    const spy = vi.spyOn(fs, "stat").mockImplementation(async (file, options) => {
      const result = await stat(file, options);
      if (typeof file === "string" && file.endsWith(".kicad_sch"))
        Object.defineProperty(result, "size", { value: MAX_KICAD_TEXT_BYTES });
      return result;
    });
    try {
      await expect(loadProjectSchematicRows(root, project)).rejects.toThrow("maximum total size");
    } finally {
      spy.mockRestore();
    }
  });

  it("rejects a child page inside another project even without a same-named companion", async () => {
    const root = await writeFixture({
      "main.kicad_pro": "{}",
      "main.kicad_sch": '(kicad_sch (sheet (property "Sheetfile" "foreign/child.kicad_sch")))',
      "foreign/other.kicad_pro": "{}",
      "foreign/child.kicad_sch": '(kicad_sch (symbol (property "Reference" "R99")))',
    });
    await expect(
      loadProjectSchematicRows(root, {
        root: ".",
        projectFile: "main.kicad_pro",
        schematicFiles: ["main.kicad_sch"],
        boardFiles: [],
        jobsetFiles: [],
      }),
    ).rejects.toThrow("BOM schematic hierarchy");
  });

  it("rejects excessive root pages and an aliased project root", async () => {
    const root = await writeFixture({ "foreign/main.kicad_pro": "{}", "foreign/main.kicad_sch": "(kicad_sch)" });
    const project = {
      root: "foreign",
      projectFile: "foreign/main.kicad_pro",
      schematicFiles: Array.from({ length: 501 }, () => "foreign/main.kicad_sch"),
      boardFiles: [],
      jobsetFiles: [],
    };
    await expect(loadProjectSchematicRows(root, project)).rejects.toThrow("maximum sheet count");
    await fs.symlink(
      path.join(root, "foreign"),
      path.join(root, "alias"),
      process.platform === "win32" ? "junction" : "dir",
    );
    await expect(
      loadProjectSchematicRows(root, {
        ...project,
        root: "alias",
        projectFile: "alias/main.kicad_pro",
        schematicFiles: ["alias/main.kicad_sch"],
      }),
    ).rejects.toThrow("BOM schematic hierarchy");
  });

  it("keeps an explicit populated CSV authoritative even when a declared schematic page is missing", async () => {
    const root = await writeFixture({
      "main.kicad_pro": "{}",
      "main.kicad_sch": '(kicad_sch (sheet (property "Sheetfile" "missing.kicad_sch")))',
      "main.kicad_pcb": emptyBoard,
      "export.csv": "Reference,MPN\nU1,EXPORTED-PART\nR1,\n",
      "boardreadyops.yml": "version: 1\nfail-on: never\n",
    });
    const result = await runPipeline({ path: root, bom: "export.csv", rules: ["bom.missing-mpn"], failOn: "never" });
    expect(result.boms?.[0]?.components.map((row) => row.reference)).toEqual(["U1", "R1"]);
    expect(
      result.findings
        .filter((finding) => finding.ruleId === "bom.missing-mpn")
        .map((finding) => finding.details?.reference),
    ).toEqual(["R1"]);
    const resultWithBrokenHierarchy = await runPipeline({
      path: root,
      bom: "export.csv",
      rules: ["bom.identity-conflicts"],
      failOn: "never",
    });
    expect(resultWithBrokenHierarchy.notChecked).toEqual([
      expect.objectContaining({
        ruleId: "bom.identity-conflicts",
        message: expect.stringContaining("BOM schematic hierarchy"),
      }),
    ]);
    expect(resultWithBrokenHierarchy.summary.failed).toBe(true);
  });

  it("keeps a project with no resolvable BOM as an empty entry rather than omitting it", async () => {
    const root = await writeFixture({
      "hardware/main/main.kicad_pro": "{}",
      "hardware/main/main.kicad_sch": emptySchematic,
      "hardware/main/main.kicad_pcb": emptyBoard,
    });

    const result = await runPipeline({
      path: root,
      rules: ["release.revision-set"],
      failOn: "never",
    });

    expect(result.boms).toHaveLength(1);
    expect(result.boms?.[0]?.project).toBe("hardware/main/main.kicad_pro");
    expect(result.boms?.[0]?.components).toEqual([]);
  });

  it("keeps the run alive and the entry empty when the configured BOM path is unreadable", async () => {
    const root = await writeFixture({
      "main.kicad_pro": "{}",
      "main.kicad_sch": emptySchematic,
      "main.kicad_pcb": '(kicad_pcb (title_block (rev "v1.0")))',
      "boardreadyops.yml": ["version: 1", "projects:", "  - path: .", "    bom: stale.csv", "fail-on: never"].join(
        "\n",
      ),
    });

    const result = await runPipeline({ path: root, rules: ["design.board-outline"], failOn: "never" });

    expect(result.boms).toHaveLength(1);
    expect(result.boms?.[0]?.components).toEqual([]);
  });

  it("honours a per-project BOM override so each board gets its own components", async () => {
    const root = await writeFixture({
      "hardware/main/main.kicad_pro": "{}",
      "hardware/main/main.kicad_sch": emptySchematic,
      "hardware/main/main.kicad_pcb": emptyBoard,
      "hardware/prototype/prototype.kicad_pro": "{}",
      "hardware/prototype/prototype.kicad_sch": emptySchematic,
      "hardware/prototype/prototype.kicad_pcb": emptyBoard,
      "boms/main.csv": ["Reference,MPN", "U1,MAIN-PART-1"].join("\n"),
      "boms/prototype.csv": ["Reference,MPN", "U9,PROTO-PART-9"].join("\n"),
      "boardreadyops.yml": [
        "version: 1",
        "projects:",
        "  - path: hardware/main",
        "    bom: boms/main.csv",
        "  - path: hardware/prototype",
        "    bom: boms/prototype.csv",
        "fail-on: never",
      ].join("\n"),
    });

    const result = await runPipeline({ path: root, rules: ["release.revision-set"], failOn: "never" });

    const byProject = new Map(result.boms?.map((bom) => [bom.project, bom.components]) ?? []);
    expect(byProject.get("hardware/main/main.kicad_pro")?.map((row) => row.mpn)).toEqual(["MAIN-PART-1"]);
    expect(byProject.get("hardware/prototype/prototype.kicad_pro")?.map((row) => row.mpn)).toEqual(["PROTO-PART-9"]);
  });

  it("carries each project's resolved release mode with its BOM snapshot", async () => {
    const root = await writeFixture({
      "hardware/main/main.kicad_pro": "{}",
      "hardware/main/main.kicad_sch": emptySchematic,
      "hardware/main/main.kicad_pcb": emptyBoard,
      "hardware/prototype/prototype.kicad_pro": "{}",
      "hardware/prototype/prototype.kicad_sch": emptySchematic,
      "hardware/prototype/prototype.kicad_pcb": emptyBoard,
      "boardreadyops.yml": [
        "version: 1",
        "releaseMode: pilot",
        "projects:",
        "  - path: hardware/main",
        "    releaseMode: production",
        "  - path: hardware/prototype",
        "    releaseMode: prototype",
        "fail-on: never",
      ].join("\n"),
    });

    const result = await runPipeline({ path: root, rules: ["release.revision-set"], failOn: "never" });
    const modes = new Map(result.boms?.map((bom) => [bom.project, bom.releaseMode]) ?? []);

    expect(modes.get("hardware/main/main.kicad_pro")).toBe("production");
    expect(modes.get("hardware/prototype/prototype.kicad_pro")).toBe("prototype");
  });

  it("carries the resolved component rows for a project that has a BOM", async () => {
    const root = await writeFixture({
      "hardware/main/main.kicad_pro": "{}",
      "hardware/main/main.kicad_sch": emptySchematic,
      "hardware/main/main.kicad_pcb": emptyBoard,
      "hardware/main/bom.csv": [
        "Reference,Value,MPN,Manufacturer,Quantity",
        "U1,STM32F103,STM32F103C8T6,ST,1",
        "R1,10k,RC0603FR-0710KL,Yageo,4",
      ].join("\n"),
    });

    const result = await runPipeline({
      path: root,
      rules: ["release.revision-set"],
      failOn: "never",
    });

    const components = result.boms?.[0]?.components ?? [];
    expect(components.map((component) => component.reference)).toEqual(["U1", "R1"]);
    expect(components[0]?.mpn).toBe("STM32F103C8T6");
  });

  it("does not lend one board's BOM to a sibling board that has none", async () => {
    const root = await writeFixture({
      "hardware/mainboard/mainboard.kicad_pro": "{}",
      "hardware/mainboard/mainboard.kicad_sch": emptySchematic,
      "hardware/mainboard/mainboard.kicad_pcb": emptyBoard,
      "hardware/mainboard/bom.csv": ["Reference,MPN", "U1,MAINBOARD-ONLY-PART"].join("\n"),
      "hardware/sensor/sensor.kicad_pro": "{}",
      "hardware/sensor/sensor.kicad_sch": emptySchematic,
      "hardware/sensor/sensor.kicad_pcb": emptyBoard,
    });

    const result = await runPipeline({ path: root, rules: ["release.revision-set"], failOn: "never" });

    const byProject = new Map(result.boms?.map((bom) => [bom.project, bom.components]) ?? []);
    expect(byProject.get("hardware/mainboard/mainboard.kicad_pro")?.map((row) => row.mpn)).toEqual([
      "MAINBOARD-ONLY-PART",
    ]);
    expect(byProject.get("hardware/sensor/sensor.kicad_pro")).toEqual([]);
  });

  it("does not republish unrecognised source columns from the BOM", async () => {
    const root = await writeFixture({
      "main.kicad_pro": "{}",
      "main.kicad_sch": emptySchematic,
      "main.kicad_pcb": emptyBoard,
      "bom.csv": [
        "Reference,MPN,Internal Cost,Supplier Notes",
        "U1,STM32F103C8T6,42.50,confidential-vendor-terms",
      ].join("\n"),
    });

    const result = await runPipeline({ path: root, rules: ["release.revision-set"], failOn: "never" });

    const serialized = JSON.stringify(result.boms);
    expect(serialized).not.toContain("confidential-vendor-terms");
    expect(serialized).not.toContain("42.50");
    expect(result.boms?.[0]?.components[0]?.mpn).toBe("STM32F103C8T6");
  });
});
