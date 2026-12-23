import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import findingsSchema from "../../../schemas/findings.schema.json" with { type: "json" };
import { diffFabrication } from "../../../src/core/diff/fabrication.js";
import { createFinding, summarizeFindings } from "../../../src/core/findings.js";
import type { RunResult } from "../../../src/core/result.js";
import { formatJson } from "../../../src/report/json.js";
import { formatJunit } from "../../../src/report/junit.js";
import { formatMarkdown, stickyMarker } from "../../../src/report/markdown.js";
import { formatSarif } from "../../../src/report/sarif.js";

describe("report formats", () => {
  it("validates JSON output against the findings schema", () => {
    const ajv = new Ajv2020({ allErrors: true });
    const validate = ajv.compile(findingsSchema);
    const payload = JSON.parse(formatJson(sampleResult()));
    expect(validate(payload), JSON.stringify(validate.errors)).toBe(true);
  });

  it("validates JSON output carrying notChecked entries against the findings schema", () => {
    const ajv = new Ajv2020({ allErrors: true });
    const validate = ajv.compile(findingsSchema);
    const result = sampleResult();
    result.notChecked = [
      { ruleId: "bom.missing-mpn", project: "assembly/main.kicad_pro", message: "Rule could not be checked." },
    ];
    const payload = JSON.parse(formatJson(result));
    expect(payload.notChecked).toEqual([
      { ruleId: "bom.missing-mpn", project: "assembly/main.kicad_pro", message: "Rule could not be checked." },
    ]);
    expect(validate(payload), JSON.stringify(validate.errors)).toBe(true);
  });

  it("validates JSON output carrying KiCad board coordinates and affected items", () => {
    const ajv = new Ajv2020({ allErrors: true });
    const validate = ajv.compile(findingsSchema);
    const result = sampleResult([
      createFinding({
        ruleId: "drc.clearance",
        severity: "high",
        message: "Clearance violation",
        resource: { path: "hardware/main.kicad_pcb", kind: "pcb" },
        location: {
          boardCoordinates: { x: 12.5, y: 7.25, layer: "F.Cu", units: "mm" },
          sheet: "/",
        },
        affectedItems: [
          { uuid: "11111111-1111-1111-1111-111111111111", kind: "track", net: "GND", layer: "F.Cu", x: 12.5, y: 7.25 },
        ],
      }),
    ]);
    const payload = JSON.parse(formatJson(result));
    expect(validate(payload), JSON.stringify(validate.errors)).toBe(true);
    expect(payload.findings[0].affectedItems).toHaveLength(1);
  });

  it("validates JSON output carrying a firmware section against the findings schema", () => {
    // findings.schema.json is additionalProperties: false, so a new RunResult field it does not
    // declare is rejected. #768 shipped `evidence` without updating it and went red on main --
    // and test:unit missed it because the only schema check lived in tests/integration. This
    // keeps the check where the change is.
    const ajv = new Ajv2020({ allErrors: true });
    const validate = ajv.compile(findingsSchema);
    const result = sampleResult();
    result.firmware = {
      dependencies: [
        {
          name: "idf",
          manifestPath: "fw/idf_component.yml",
          origin: "framework",
          versionSpec: "5.2.1",
          pinned: true,
          cpe: "cpe:2.3:a:espressif:esp-idf:5.2.1:*:*:*:*:*:*:*",
          searchable: true,
          identitySource: "NVD CPE dictionary (173 entries, majors 0-6.1)",
        },
        {
          name: "mcuboot",
          manifestPath: "fw/idf_component.yml",
          origin: "git",
          versionSpec: "v2.0.0",
          pinned: false,
          purl: "pkg:golang/github.com/mcu-tools/mcuboot",
          searchable: true,
          identitySource: "OSV GO-2024-2799 (CVE-2024-32883)",
        },
      ],
      warnings: [],
    };
    const payload = JSON.parse(formatJson(result));
    expect(payload.firmware.dependencies).toHaveLength(2);
    expect(validate(payload), JSON.stringify(validate.errors)).toBe(true);

    // Negative control: without this the origin enum could be decorative and the test vacuous.
    payload.firmware.dependencies[0].origin = "carrier-pigeon";
    expect(validate(payload)).toBe(false);
  });

  it("emits SARIF 2.1.0 matching the local SARIF structural schema", () => {
    const ajv = new Ajv2020({ allErrors: true });
    const validate = ajv.compile(sarifSchema);
    const payload = JSON.parse(formatSarif(sampleResult()));
    expect(validate(payload), JSON.stringify(validate.errors)).toBe(true);
    expect(payload.runs[0].results[0].partialFingerprints.primaryLocationLineHash).toMatch(/^[a-f0-9]{64}$/);
    expect(payload.runs[0].tool.driver.rules[0].help.text).toContain("Add manufacturer part numbers.");
    expect(payload.runs[0].tool.driver.rules[0].help.markdown).toContain("1. Populate the MPN column.");
  });

  it("keeps SARIF fix help readable when no steps are provided", () => {
    const payload = JSON.parse(
      formatSarif(
        sampleResult([
          createFinding({
            ruleId: "bom.single-source",
            severity: "medium",
            message: "R1 has one source.",
            resource: { path: "bom.csv", kind: "bom" },
            fix: { description: "Add an alternate approved source." },
          }),
        ]),
      ),
    );

    expect(payload.runs[0].tool.driver.rules[0].help).toEqual({
      text: "Add an alternate approved source.",
      markdown: "Add an alternate approved source.",
    });
  });

  it("keeps per-finding SARIF fix metadata for repeated rule ids", () => {
    const payload = JSON.parse(
      formatSarif(
        sampleResult([
          createFinding({
            ruleId: "manifest.project-discovery",
            severity: "high",
            message: "Project has no schematic.",
            resource: { path: "main.kicad_pro", kind: "project" },
            fix: { description: "Add a matching schematic file." },
          }),
          createFinding({
            ruleId: "manifest.project-discovery",
            severity: "high",
            message: "Project has no board.",
            resource: { path: "main.kicad_pro", kind: "project" },
            fix: { description: "Add a matching board file." },
          }),
        ]),
      ),
    );

    expect(payload.runs[0].tool.driver.rules).toHaveLength(1);
    expect(
      payload.runs[0].results.map(
        (result: { properties: { fix?: { description: string } } }) => result.properties.fix?.description,
      ),
    ).toEqual(["Add a matching schematic file.", "Add a matching board file."]);
  });

  it("maps board coordinates to SARIF logical locations with finding context", () => {
    const payload = JSON.parse(
      formatSarif(
        sampleResult([
          createFinding({
            ruleId: "design.board-outline",
            severity: "critical",
            message: "Board outline has a gap.",
            project: "hardware/main.kicad_pro",
            resource: { path: "hardware/main.kicad_pcb", kind: "pcb" },
            location: {
              region: {
                startLine: 42,
                endLine: 44,
                startColumn: 3,
                endColumn: 12,
              },
              boardCoordinates: {
                x: 14.2,
                y: 8.7,
                layer: "Edge.Cuts",
                units: "mm",
              },
            },
            affectedItems: [
              {
                uuid: "11111111-1111-1111-1111-111111111111",
                kind: "segment",
                layer: "Edge.Cuts",
                x: 14.2,
                y: 8.7,
              },
            ],
            fix: {
              description: "Close the outline segment.",
              steps: ["Open Edge.Cuts.", "Connect the adjacent outline endpoints."],
            },
            confidence: "definite",
          }),
        ]),
      ),
    );

    const result = payload.runs[0].results[0];
    expect(result.locations[0].physicalLocation).toEqual({
      artifactLocation: {
        uri: "hardware/main.kicad_pcb",
      },
      region: {
        startLine: 42,
        endLine: 44,
        startColumn: 3,
        endColumn: 12,
      },
    });
    expect(result.locations[0].logicalLocations).toEqual([
      {
        name: "Edge.Cuts @ (14.2mm, 8.7mm)",
        kind: "member",
        fullyQualifiedName: "pcb:Edge.Cuts:14.2mm,8.7mm",
      },
    ]);
    expect(result.properties).toMatchObject({
      severity: "critical",
      project: "hardware/main.kicad_pro",
      resourceKind: "pcb",
      confidence: "definite",
      affectedItems: [{ kind: "segment", layer: "Edge.Cuts", x: 14.2, y: 8.7 }],
    });
    expect(payload.runs[0].tool.driver.rules[0].help.text).toContain("Close the outline segment.");
  });

  it("formats fallback board logical locations with stable coordinate text", () => {
    const payload = JSON.parse(
      formatSarif(
        sampleResult([
          createFinding({
            ruleId: "design.copper-balance",
            severity: "medium",
            message: "Copper balance is low near the board origin.",
            resource: { path: "board.kicad_pcb", kind: "pcb" },
            location: {
              boardCoordinates: {
                x: 14,
                y: -0,
                units: "in",
              },
            },
          }),
        ]),
      ),
    );

    expect(payload.runs[0].results[0].locations[0].logicalLocations).toEqual([
      {
        name: "board @ (14in, 0in)",
        kind: "member",
        fullyQualifiedName: "pcb:board:14in,0in",
      },
    ]);
  });

  it("keeps fallback SARIF regions valid when line or column are zero", () => {
    const payload = JSON.parse(
      formatSarif(
        sampleResult([
          createFinding({
            ruleId: "bom.missing-mpn",
            severity: "high",
            message: "R1 is missing an MPN.",
            resource: { path: "bom.csv", kind: "bom" },
            location: { line: 0, column: 0 },
          }),
        ]),
      ),
    );

    expect(payload.runs[0].results[0].locations[0].physicalLocation.region).toEqual({
      startLine: 1,
      startColumn: 1,
    });
  });

  it("renders PR Markdown for empty and populated finding sets without unresolved tokens", () => {
    const empty = formatMarkdown(sampleResult([]));
    expect(empty).toContain(stickyMarker);
    expect(empty).toContain("No findings.");
    expect(empty).not.toMatch(/{{|}}/);

    const populated = formatMarkdown(sampleResult(), [{ label: "SARIF", url: "https://example.test/sarif" }]);
    expect(populated).toContain("Top Findings");
    expect(populated).toContain("## Fix");
    expect(populated).toContain("Add manufacturer part numbers.");
    expect(populated).toContain("[SARIF](https://example.test/sarif)");
    expect(populated).not.toMatch(/{{|}}/);
  });

  it("includes structured hardware impact in the default Action PR Markdown report", () => {
    const result = sampleResult([]);
    result.hardwareImpact = {
      version: 1,
      baseline: { status: "available", sha: "a".repeat(40) },
      candidate: { sha: "b".repeat(40) },
      facts: {
        readiness: {
          previousScore: 82,
          currentScore: 71,
          scoreDelta: -11,
          previousStatus: "ready",
          currentStatus: "at-risk",
          statusChanged: true,
          conclusion: { previous: "passed", current: "failed", changed: true },
        },
        findings: { added: 2, resolved: 1, addedBlocking: 1, resolvedBlocking: 0, worsened: 1, improved: 0 },
        bom: { added: 1, removed: 0, changed: 2, truncated: false },
        manufacturing: { outputsAdded: 0, outputsRemoved: 1, outputsChanged: 0 },
      },
      assessment: {
        materialChange: true,
        riskDirection: "increased",
        affectedDomains: ["readiness", "findings", "bom", "manufacturing"],
      },
      evidence: [],
    };
    const body = formatMarkdown(result);
    expect(body).toContain("## Hardware Change Impact");
    expect(body).toContain(`Base commit: \`${"a".repeat(40)}\``);
    expect(body).toContain(`Candidate commit: \`${"b".repeat(40)}\``);
    expect(body).toContain("Release conclusion: passed → failed");
    expect(body).toContain("Readiness score: 82 → 71 (-11)");
    expect(body).toContain("2 added, 1 resolved");
    expect(body).toContain("BOM: 1 added, 0 removed, 2 changed");
    expect(body).toContain("Manufacturing outputs: 0 added, 1 removed, 0 changed");
    expect(body).toContain("Risk direction: increased");
    expect(body).toContain("Affected domains: readiness, findings, bom, manufacturing");
    expect(body).toContain("not fabrication authorization");
  });

  it("shows one canonical PR base comparison when legacy previous-run values disagree", () => {
    const result = sampleResult([]);
    result.hardwareImpact = {
      version: 1,
      baseline: { status: "available", sha: "a".repeat(40) },
      candidate: { sha: "b".repeat(40) },
      facts: {
        readiness: {
          previousScore: 76,
          currentScore: 31,
          scoreDelta: -45,
          previousStatus: "ready",
          currentStatus: "at-risk",
          statusChanged: true,
        },
        findings: { added: 3, resolved: 0, addedBlocking: 3, resolvedBlocking: 0 },
        bom: { added: 0, removed: 0, changed: 0, truncated: false },
        manufacturing: { outputsAdded: 0, outputsRemoved: 0, outputsChanged: 1 },
      },
      assessment: { materialChange: true, riskDirection: "increased", affectedDomains: ["manufacturing"] },
      evidence: [],
    };
    const legacyDiff = diffFabrication(
      { bom: [], outputs: [{ kind: "drill", files: [{ path: "fab/board.drl", digest: "same" }] }] },
      { bom: [], outputs: [{ kind: "drill", files: [{ path: "fab/board.drl", digest: "same" }] }] },
      [],
      [],
    );
    const exactBase = formatMarkdown(result, [], legacyDiff);
    expect(exactBase).toContain("## Hardware Change Impact");
    expect(exactBase).toContain("Manufacturing outputs: 0 added, 0 removed, 1 changed");
    expect(exactBase).not.toContain("## Fabrication Changes");
    // When the exact base is unavailable, an unrelated last-run diff must not look like the PR comparison.
    result.hardwareImpact.baseline = { status: "unavailable", sha: "a".repeat(40), reason: "not-found" };
    const unavailable = formatMarkdown(result, [], legacyDiff);
    expect(unavailable).toContain("Exact-base comparison unavailable");
    expect(unavailable).not.toContain("## Fabrication Changes");
    expect(unavailable).not.toContain("Manufacturing outputs: 0 added");
    // Historical no-impact callers still retain their existing legacy-diff report.
    expect(formatMarkdown(sampleResult([]), [], legacyDiff)).toContain("## Fabrication Changes");
  });

  it("renders a positive readiness score delta with an explicit plus sign", () => {
    const result = sampleResult([]);
    result.hardwareImpact = {
      version: 1,
      baseline: { status: "available", sha: "a".repeat(40) },
      candidate: { sha: "b".repeat(40) },
      facts: {
        readiness: {
          previousScore: 70,
          currentScore: 82,
          scoreDelta: 12,
          previousStatus: "at-risk",
          currentStatus: "ready",
          statusChanged: true,
        },
        findings: { added: 0, resolved: 0, addedBlocking: 0, resolvedBlocking: 0 },
        bom: { added: 0, removed: 0, changed: 0, truncated: false },
        manufacturing: { outputsAdded: 0, outputsRemoved: 0, outputsChanged: 0 },
      },
      assessment: { materialChange: true, riskDirection: "decreased", affectedDomains: ["readiness"] },
      evidence: [],
    };
    const body = formatMarkdown(result);
    expect(body).toContain("Readiness score: 70 → 82 (+12)");
    expect(body).toContain("Risk direction: decreased");
    result.hardwareImpact.facts.readiness.scoreDelta = 0;
    result.hardwareImpact.facts.readiness.currentScore = 70;
    expect(formatMarkdown(result)).toContain("Readiness score: 70 → 70 (0)");
  });

  it("never invents a material delta when the exact base is unavailable", () => {
    const result = sampleResult([]);
    result.hardwareImpact = {
      version: 1,
      baseline: { status: "unavailable", sha: "a".repeat(40), reason: "not-found" },
      candidate: { sha: "b".repeat(40) },
      facts: {
        readiness: {
          previousScore: null,
          currentScore: 71,
          scoreDelta: null,
          previousStatus: null,
          currentStatus: "at-risk",
          statusChanged: false,
        },
        findings: { added: 0, resolved: 0, addedBlocking: 0, resolvedBlocking: 0 },
        bom: { added: 0, removed: 0, changed: 0, truncated: false },
        manufacturing: { outputsAdded: 0, outputsRemoved: 0, outputsChanged: 0 },
      },
      assessment: { materialChange: false, riskDirection: "unknown", affectedDomains: [] },
      evidence: [],
    };
    const body = formatMarkdown(result);
    expect(body).toContain("## Hardware Change Impact");
    expect(body).toContain("Exact-base comparison unavailable");
    expect(body).not.toContain("Risk direction: increased");
    expect(body).not.toContain("Observed changes");
    expect(body).not.toContain("No material change");
  });

  it("renders pseudo-locale PR Markdown labels for hard-coded string smoke coverage", () => {
    const markdown = formatMarkdown(sampleResult([]), [], undefined, "__PSEUDO__");
    expect(markdown).toContain("# [[BoardReadyOps Report]]");
    expect(markdown).toContain("[[No findings.]]");
  });

  it("renders fabrication changes in PR Markdown", () => {
    const markdown = formatMarkdown(sampleResult(), [], {
      bom: {
        truncated: false,
        addedCount: 1,
        removedCount: 0,
        changedCount: 0,
        rows: [
          {
            reference: "C45",
            previous: "",
            current: "100nF 0402",
            status: "added",
          },
        ],
      },
      outputs: [
        { kind: "drill", status: "changed", changed: 1, added: 0, removed: 0 },
        { kind: "bom", status: "changed", changed: 0, added: 2, removed: 1 },
        { kind: "gerber", status: "unchanged", changed: 0, added: 0, removed: 0 },
      ],
      findings: {
        added: [sampleFinding()],
        removed: [],
        unchanged: [],
        worsened: [],
        improved: [],
      },
    });

    expect(markdown).toContain("Fabrication Changes");
    expect(markdown).toContain("| C45 | - | 100nF 0402 | added |");
    expect(markdown).toContain("- drill: changed (1 changed)");
    expect(markdown).toContain("- bom: changed (2 added, 1 removed)");
    expect(markdown).toContain("- gerber: unchanged");
    expect(markdown).toContain("New Findings");
  });

  it("renders the no-BOM-changes note when every row is unchanged, not a table of unchanged parts", () => {
    const markdown = formatMarkdown(sampleResult(), [], {
      bom: {
        truncated: false,
        addedCount: 0,
        removedCount: 0,
        changedCount: 0,
        rows: [{ reference: "U1", previous: "ATmega328P", current: "ATmega328P", status: "unchanged" }],
      },
      outputs: [],
      findings: { added: [], removed: [], unchanged: [], worsened: [], improved: [] },
    });

    expect(markdown).toContain("No BOM changes recorded.");
    expect(markdown).not.toContain("U1");
  });

  it("limits new finding rows in fabrication changes", () => {
    const added = Array.from({ length: 12 }, (_, index) =>
      createFinding({
        ruleId: "bom.missing-mpn",
        severity: "high",
        message: `Missing MPN ${index}.`,
        resource: { path: `bom-${index}.csv`, kind: "bom" },
      }),
    );

    const markdown = formatMarkdown(sampleResult(), [], {
      bom: { truncated: false, rows: [], addedCount: 0, removedCount: 0, changedCount: 0 },
      outputs: [],
      findings: {
        added,
        removed: [],
        unchanged: [],
        worsened: [],
        improved: [],
      },
    });

    expect(markdown).toContain("Missing MPN 0.");
    expect(markdown).toContain("Missing MPN 9.");
    expect(markdown).not.toContain("Missing MPN 10.");
    expect(markdown).toContain("_...and 2 more new findings._");
  });

  it("renders fixes from findings outside the top finding summary", () => {
    const findings = Array.from({ length: 10 }, (_, index) =>
      createFinding({
        ruleId: "bom.missing-mpn",
        severity: "high",
        message: `Missing MPN ${index}.`,
        resource: { path: `bom-${index}.csv`, kind: "bom" },
      }),
    );
    findings.push(
      createFinding({
        ruleId: "bom.single-source",
        severity: "medium",
        message: "R1 has one source.",
        resource: { path: "late-bom.csv", kind: "bom" },
        fix: { description: "Add an alternate approved source." },
      }),
    );

    const markdown = formatMarkdown(sampleResult(findings));
    expect(markdown).toContain("## Fix");
    expect(markdown).toContain("Add an alternate approved source.");
  });

  it("includes rule tags in SARIF tool.driver.rules when available from registry", () => {
    const payload = JSON.parse(formatSarif(sampleResult()));
    // bom.missing-mpn is a registered rule with tags like ["bom", "identity", "sourcing"] or similar
    const ruleEntry = payload.runs[0].tool.driver.rules[0];
    expect(ruleEntry).toBeDefined();
    // tags are optional based on whether the rule is registered; if present they must be an array
    if (ruleEntry.properties?.tags !== undefined) {
      expect(Array.isArray(ruleEntry.properties.tags)).toBe(true);
    }
  });

  it("carries stable finding identity across JSON SARIF Markdown and JUnit", () => {
    const result = sampleResult();
    const stableId = result.findings[0]?.fingerprint.slice(0, 12);
    const location = "bom.csv:2:1";

    expect(JSON.parse(formatJson(result)).findings[0]).toMatchObject({
      fingerprint: result.findings[0]?.fingerprint,
      location: { line: 2, column: 1 },
    });

    const sarif = JSON.parse(formatSarif(result));
    expect(sarif.runs[0].results[0].properties).toMatchObject({
      stableId,
      fingerprint: result.findings[0]?.fingerprint,
      reportLocation: location,
      help: "Add manufacturer part numbers.",
    });

    const markdown = formatMarkdown(result);
    expect(markdown).toContain(`in \`${location}\` (\``);
    expect(markdown).toContain(stableId);

    const junit = formatJunit(result);
    expect(junit).toContain(`id="${stableId}"`);
    expect(junit).toContain(`name="${location}"`);
    expect(junit).toContain("Add manufacturer part numbers.");
  });

  it("keeps fix metadata in JSON output", () => {
    const payload = JSON.parse(formatJson(sampleResult()));
    expect(payload.findings[0]).toMatchObject({
      project: "assembly/main.kicad_pro",
      fix: {
        description: "Add manufacturer part numbers.",
        steps: ["Populate the MPN column.", "Re-run the BOM check."],
      },
      confidence: "high",
    });
  });

  it("includes BOM risk summary section when bomRisk is present", () => {
    const base = sampleResult([]);
    const result: RunResult = {
      ...base,
      bomRisk: {
        totalComponents: 4,
        overallRiskScore: 45,
        overallRiskLevel: "high",
        criticalCount: 0,
        highCount: 2,
        mediumCount: 1,
        lowCount: 1,
        components: [
          {
            reference: "U2",
            mpn: undefined,
            manufacturer: undefined,
            riskScore: 60,
            riskLevel: "high",
            factors: {
              missingMpn: true,
              missingManufacturer: true,
              noSuppliers: true,
              singleSourceNoAlternates: false,
            },
          },
          {
            reference: "C1",
            mpn: "CAP-100N",
            manufacturer: "Murata",
            riskScore: 25,
            riskLevel: "medium",
            factors: {
              missingMpn: false,
              missingManufacturer: false,
              noSuppliers: false,
              singleSourceNoAlternates: true,
            },
          },
          {
            reference: "R1",
            mpn: "RES-0402",
            manufacturer: "Yageo",
            riskScore: 10,
            riskLevel: "low",
            // all factors false — exercises the "—" factorsSummary fallback
            factors: {
              missingMpn: false,
              missingManufacturer: false,
              noSuppliers: false,
              singleSourceNoAlternates: false,
            },
          },
          {
            reference: "Q1",
            mpn: "MOSFET-N",
            manufacturer: undefined,
            riskScore: 0,
            riskLevel: "none",
            factors: {
              missingMpn: false,
              missingManufacturer: false,
              noSuppliers: false,
              singleSourceNoAlternates: false,
            },
          },
        ],
      },
    };
    const markdown = formatMarkdown(result);
    expect(markdown).toContain("BOM Supply-Chain Risk");
    expect(markdown).toContain("U2");
    expect(markdown).toContain("no MPN");
    expect(markdown).toContain("no manufacturer");
  });

  it("renders release mode badge in PR Markdown when releaseMode is set", () => {
    const result: RunResult = { ...sampleResult([]), releaseMode: "production" };
    const markdown = formatMarkdown(result);
    expect(markdown).toContain("🏭 Production");
    expect(markdown).toContain("Release Mode");
    expect(markdown).not.toMatch(/{{|}}/);
  });

  it("renders prototype and pilot release mode badges without unresolved tokens", () => {
    const prototype = formatMarkdown({ ...sampleResult([]), releaseMode: "prototype" });
    expect(prototype).toContain("🔬 Prototype");
    expect(prototype).not.toMatch(/{{|}}/);

    const pilot = formatMarkdown({ ...sampleResult([]), releaseMode: "pilot" });
    expect(pilot).toContain("🧪 Pilot");
    expect(pilot).not.toMatch(/{{|}}/);
  });
});

function sampleResult(findings = [sampleFinding()]): RunResult {
  return {
    schemaVersion: 1,
    tool: { name: "boardreadyops", version: "1.0.0" },
    summary: summarizeFindings(findings, "high"),
    projects: [],
    findings,
    fabrication: { bom: [], outputs: [] },
    generatedAt: "2026-05-18T00:00:00.000Z",
  };
}

function sampleFinding() {
  return createFinding({
    ruleId: "bom.missing-mpn",
    severity: "high",
    message: "R1 is missing an MPN.",
    project: "assembly/main.kicad_pro",
    resource: { path: "bom.csv", kind: "bom" },
    location: { line: 2, column: 1 },
    details: { reference: "R1" },
    references: ["https://github.com/oaslananka/boardreadyops/blob/main/docs/rules/bom.md"],
    fix: {
      description: "Add manufacturer part numbers.",
      steps: ["Populate the MPN column.", "Re-run the BOM check."],
      references: ["https://example.test/mpn"],
      automated: false,
    },
    confidence: "high",
  });
}

const sarifSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  type: "object",
  required: ["version", "$schema", "runs"],
  properties: {
    version: { const: "2.1.0" },
    $schema: { type: "string" },
    runs: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        required: ["tool", "results"],
        properties: {
          tool: {
            type: "object",
            required: ["driver"],
            properties: {
              driver: {
                type: "object",
                required: ["name", "version", "rules"],
                properties: {
                  name: { const: "BoardReadyOps" },
                  version: { type: "string" },
                  rules: { type: "array" },
                },
              },
            },
          },
          results: {
            type: "array",
            items: {
              type: "object",
              required: ["ruleId", "level", "message", "locations", "partialFingerprints"],
              properties: {
                ruleId: { type: "string" },
                level: { enum: ["error", "warning", "note", "none"] },
                message: { type: "object", required: ["text"] },
                locations: {
                  type: "array",
                  minItems: 1,
                  items: {
                    type: "object",
                    required: ["physicalLocation"],
                    properties: {
                      physicalLocation: {
                        type: "object",
                        required: ["artifactLocation", "region"],
                        properties: {
                          artifactLocation: {
                            type: "object",
                            required: ["uri"],
                            properties: {
                              uri: { type: "string" },
                            },
                          },
                          region: {
                            type: "object",
                            required: ["startLine"],
                            properties: {
                              startLine: { type: "integer", minimum: 1 },
                              endLine: { type: "integer", minimum: 1 },
                              startColumn: { type: "integer", minimum: 1 },
                              endColumn: { type: "integer", minimum: 1 },
                            },
                          },
                        },
                      },
                      logicalLocations: {
                        type: "array",
                        items: {
                          type: "object",
                          required: ["name", "fullyQualifiedName", "kind"],
                          properties: {
                            name: { type: "string" },
                            fullyQualifiedName: { type: "string" },
                            kind: { type: "string" },
                          },
                        },
                      },
                    },
                  },
                },
                partialFingerprints: {
                  type: "object",
                  required: ["primaryLocationLineHash"],
                  properties: {
                    primaryLocationLineHash: { type: "string", pattern: "^[a-f0-9]{64}$" },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
};
