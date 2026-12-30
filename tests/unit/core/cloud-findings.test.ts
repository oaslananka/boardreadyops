import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  findingsToCheckRunAnnotations,
  findingToCheckRunAnnotation,
  mapFindingsForCloud,
} from "../../../src/core/cloud-findings.js";
import { createFinding } from "../../../src/core/findings.js";
import { clearRulesForTests, registerRule } from "../../../src/core/rule-registry.js";

describe("mapFindingsForCloud", () => {
  it("maps critical severity to error for the cloud wire contract", () => {
    const finding = createFinding({
      ruleId: "rules.example",
      severity: "critical",
      message: "Critical issue",
      project: "board.kicad_pro",
      resource: { path: "board.kicad_pcb", kind: "project" },
    });

    expect(mapFindingsForCloud([finding])).toEqual([
      expect.objectContaining({
        ruleId: "rules.example",
        severity: "error",
        message: "Critical issue",
        path: "board.kicad_pcb",
        project: "board.kicad_pro",
        fingerprint: finding.fingerprint,
      }),
    ]);
  });

  it("keeps symbol-library details local while retaining finding identity", () => {
    const messages = [
      "Library symbol changed: C:/Users/private-person/Private Library/a.kicad_sym",
      "Library symbol missing: /home/private-person/Private Library/b.kicad_sym",
    ];
    const findings = messages.map((message, index) =>
      createFinding({
        ruleId: "erc.lib_symbol_issues",
        severity: "high",
        message,
        project: "hardware/main.kicad_pro",
        resource: {
          path: index === 0 ? "hardware/main.kicad_sch" : "../../private-person/b.kicad_sym",
          kind: "schematic",
        },
        details: { description: message },
      }),
    );
    const mapped = mapFindingsForCloud(findings);
    expect(mapped).toEqual([
      expect.objectContaining({
        ruleId: "erc.lib_symbol_issues",
        severity: "high",
        message: "KiCad reported a symbol library issue. Review the local ERC report for library details.",
        path: "hardware/main.kicad_sch",
        fingerprint: findings[0]?.fingerprint,
      }),
      expect.objectContaining({
        ruleId: "erc.lib_symbol_issues",
        severity: "high",
        message: "KiCad reported a symbol library issue. Review the local ERC report for library details.",
        fingerprint: findings[1]?.fingerprint,
      }),
    ]);
    expect(mapped[1]?.path).toBeUndefined();
    expect(mapped[0]?.fingerprint).not.toBe(mapped[1]?.fingerprint);
    expect(JSON.stringify(mapped)).not.toContain("private-person");
    expect(findings.map((finding) => finding.message)).toEqual(messages);
    expect(findings[1]?.resource.path).toBe("../../private-person/b.kicad_sym");
  });

  it.each([
    "/home/private-person/a.kicad_sym",
    " /home/private-person/a.kicad_sym",
    "C:/Users/private-person/a.kicad_sym",
    String.raw`C:\Users\private-person\a.kicad_sym`,
    String.raw`\\server\private-person\a.kicad_sym`,
    "file:///home/private-person/a.kicad_sym",
    "hardware/../private-person/a.kicad_sym",
    "hardware//main.kicad_sch",
    "hardware/./main.kicad_sch",
    "hardware/main.kicad_sch ",
    `hardware/${"x".repeat(1024)}`,
    `hardware/${String.fromCodePoint(127)}main.kicad_sch`,
  ])("omits noncanonical symbol-library metadata path %s", (path) => {
    const finding = createFinding({
      ruleId: "erc.lib_symbol_issues",
      severity: "high",
      message: "Library issue",
      project: path,
      resource: { path, kind: "schematic" },
    });
    const mapped = mapFindingsForCloud([finding])[0];
    expect(mapped?.path).toBeUndefined();
    expect(mapped?.project).toBeUndefined();
    expect(mapped?.fingerprint).toBe(finding.fingerprint);
  });

  it("passes non-critical severities through unchanged", () => {
    const finding = createFinding({
      ruleId: "rules.example",
      severity: "medium",
      message: "Medium issue",
      resource: { path: "board.kicad_pcb", kind: "project" },
    });

    expect(mapFindingsForCloud([finding])).toEqual([expect.objectContaining({ severity: "medium" })]);
  });

  it("preserves the explicit location region in cloud finding metadata without mutating the source", () => {
    const location = { line: 1, region: { startLine: 4, endLine: 6, startColumn: 2, endColumn: 9 } };
    const finding = createFinding({
      ruleId: "erc.lib_symbol_issues",
      severity: "high",
      message: "Library symbol changed: /home/private-person/Private Library/a.kicad_sym",
      resource: { path: "hardware/main.kicad_sch", kind: "schematic" },
      location,
    });

    const mapped = mapFindingsForCloud([finding])[0];
    expect(mapped).toEqual(
      expect.objectContaining({
        ruleId: finding.ruleId,
        fingerprint: finding.fingerprint,
        path: "hardware/main.kicad_sch",
        message: "KiCad reported a symbol library issue. Review the local ERC report for library details.",
        startLine: 4,
        endLine: 6,
        startColumn: 2,
        endColumn: 9,
      }),
    );
    expect(JSON.stringify(mapped)).not.toContain("private-person");
    expect(finding.location).toEqual(location);
  });

  it("uses a bare line as both start and end and omits absent columns", () => {
    const finding = createFinding({
      ruleId: "bom.missing-mpn",
      severity: "high",
      message: "R1 is missing an MPN.",
      resource: { path: "hardware/bom.csv", kind: "bom" },
      location: { line: 12 },
    });

    const mapped = mapFindingsForCloud([finding])[0];
    expect(mapped).toEqual(
      expect.objectContaining({
        fingerprint: finding.fingerprint,
        path: "hardware/bom.csv",
        startLine: 12,
        endLine: 12,
      }),
    );
    expect(mapped).not.toHaveProperty("startColumn");
    expect(mapped).not.toHaveProperty("endColumn");
  });

  it("maps an empty findings array to an empty result", () => {
    expect(mapFindingsForCloud([])).toEqual([]);
  });

  describe("with a registered rule category", () => {
    beforeEach(() => {
      clearRulesForTests();
      registerRule({
        meta: {
          id: "drc.clearance",
          title: "drc.clearance",
          description: "drc.clearance",
          rationale: "drc.clearance",
          defaultSeverity: "high",
          appliesTo: [],
          configKeys: [],
          kicadVersions: ["10"],
          tags: [],
          category: "electrical",
          evidenceType: "exact",
          fixability: "manual",
          vendorDependence: "none",
        },
        async run() {
          return [];
        },
      });
    });

    afterEach(() => {
      clearRulesForTests();
    });

    it("attaches the finding's rule category from the registry", () => {
      const finding = createFinding({
        ruleId: "drc.clearance",
        severity: "high",
        message: "Clearance violation.",
        resource: { path: "board.kicad_pcb", kind: "pcb" },
      });

      expect(mapFindingsForCloud([finding])).toEqual([expect.objectContaining({ category: "electrical" })]);
    });

    it("omits the category for a finding whose rule id is not registered", () => {
      const finding = createFinding({
        ruleId: "plugin.unknown-rule",
        severity: "high",
        message: "x",
        resource: { path: "board.kicad_pcb", kind: "pcb" },
      });

      expect(mapFindingsForCloud([finding])[0]?.category).toBeUndefined();
    });
  });
});

describe("findingToCheckRunAnnotation", () => {
  it("returns undefined for a finding with no location, since GitHub annotations require a line range", () => {
    const finding = createFinding({
      ruleId: "rules.example",
      severity: "high",
      message: "No location available",
      resource: { path: "board.kicad_pcb", kind: "project" },
    });

    expect(findingToCheckRunAnnotation(finding)).toBeUndefined();
  });

  it("builds an annotation from a simple line location", () => {
    const finding = createFinding({
      ruleId: "bom.missing-mpn",
      severity: "high",
      message: "R1 is missing an MPN.",
      resource: { path: "hardware/bom.csv", kind: "bom" },
      location: { line: 12 },
    });

    expect(findingToCheckRunAnnotation(finding)).toEqual({
      path: "hardware/bom.csv",
      startLine: 12,
      endLine: 12,
      annotationLevel: "failure",
      message: "R1 is missing an MPN.",
      title: "bom.missing-mpn",
    });
  });

  it("prefers a region over a bare line, and carries columns through when present", () => {
    const finding = createFinding({
      ruleId: "design.silkscreen-overlap",
      severity: "medium",
      message: "Silkscreen overlaps courtyard.",
      resource: { path: "hardware/board.kicad_pcb", kind: "pcb" },
      location: { line: 1, region: { startLine: 4, endLine: 6, startColumn: 2, endColumn: 9 } },
    });

    expect(findingToCheckRunAnnotation(finding)).toEqual({
      path: "hardware/board.kicad_pcb",
      startLine: 4,
      endLine: 6,
      startColumn: 2,
      endColumn: 9,
      annotationLevel: "warning",
      message: "Silkscreen overlaps courtyard.",
      title: "design.silkscreen-overlap",
    });
  });

  it.each([
    ["critical", "failure"],
    ["high", "failure"],
    ["medium", "warning"],
    ["low", "notice"],
    ["info", "notice"],
  ] as const)("maps %s severity to annotation level %s", (severity, expectedLevel) => {
    const finding = createFinding({
      ruleId: "rules.example",
      severity,
      message: "message",
      resource: { path: "a.kicad_pcb", kind: "project" },
      location: { line: 1 },
    });

    expect(findingToCheckRunAnnotation(finding)?.annotationLevel).toBe(expectedLevel);
  });
});

describe("findingsToCheckRunAnnotations", () => {
  it("silently drops findings with no location instead of producing an invalid annotation", () => {
    const withLocation = createFinding({
      ruleId: "a",
      severity: "high",
      message: "has location",
      resource: { path: "a.kicad_pcb", kind: "project" },
      location: { line: 1 },
    });
    const withoutLocation = createFinding({
      ruleId: "b",
      severity: "high",
      message: "no location",
      resource: { path: "b.kicad_pcb", kind: "project" },
    });

    const annotations = findingsToCheckRunAnnotations([withLocation, withoutLocation]);

    expect(annotations).toHaveLength(1);
    expect(annotations[0]?.message).toBe("has location");
  });

  it("maps an empty findings array to an empty result", () => {
    expect(findingsToCheckRunAnnotations([])).toEqual([]);
  });
});
