import fs from "node:fs/promises";
import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import findingsSchema from "../../../schemas/findings.schema.json" with { type: "json" };
import { runCli } from "../../../src/cli/index.js";
import type { BoardReadyOpsConfig } from "../../../src/core/config.js";
import { createFinding, type Finding, fingerprintFor } from "../../../src/core/findings.js";
import { runPipeline } from "../../../src/core/pipeline.js";
import {
  applyRuleProfileConfig,
  applyRuleProfileFindings,
  type RuleProfileId,
  resolveRuleProfile,
  sanitizeProfileReference,
} from "../../../src/core/profiles.js";
import { boardPageData } from "../../../src/report/board/data.js";
import { boardPageHtml } from "../../../src/report/board/page.js";
import { formatJson } from "../../../src/report/json.js";
import { formatMarkdown } from "../../../src/report/markdown.js";
import { formatReviewComment } from "../../../src/report/review-comment.js";
import { writeFixture } from "../rules/helpers.js";

function missingMpnFiles(): Record<string, string> {
  return {
    "hardware/alpha/alpha.kicad_pro": "{}",
    "hardware/alpha/alpha.kicad_sch":
      '(kicad_sch (symbol (in_bom yes) (property "Reference" "R1")) (symbol (in_bom yes) (property "Reference" "C2")) (symbol (in_bom yes) (property "Reference" "U1") (property "MPN" "KNOWN")))',
    "hardware/alpha/alpha.kicad_pcb": '(kicad_pcb (title_block (rev "1.0.0")))',
    "hardware/beta/beta.kicad_pro": "{}",
    "hardware/beta/beta.kicad_sch": '(kicad_sch (symbol (in_bom yes) (property "Reference" "R9")))',
    "hardware/beta/beta.kicad_pcb": '(kicad_pcb (title_block (rev "1.0.0")))',
  };
}

function basicProjectFiles(): Record<string, string> {
  return {
    "board.kicad_pro": "{}",
    "board.kicad_sch":
      '(kicad_sch (symbol (in_bom yes) (property "Reference" "R1")) (symbol (in_bom yes) (property "Reference" "R2")))',
    "board.kicad_pcb": '(kicad_pcb (title_block (rev "1.0.0")))',
  };
}

function memoryStreams(): { stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream } {
  const sink = { write: () => true } as unknown as NodeJS.WritableStream;
  return { stdout: sink, stderr: sink };
}

function capturingStreams(): {
  streams: { stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream };
  stdout: () => string;
  stderr: () => string;
} {
  let stdout = "";
  let stderr = "";
  return {
    streams: {
      stdout: {
        write(chunk: string): boolean {
          stdout += chunk;
          return true;
        },
      } as unknown as NodeJS.WritableStream,
      stderr: {
        write(chunk: string): boolean {
          stderr += chunk;
          return true;
        },
      } as unknown as NodeJS.WritableStream,
    },
    stdout: () => stdout,
    stderr: () => stderr,
  };
}

const FIRST_RUN_NOTICE =
  "No configuration file found. Missing part numbers and release files are listed as next steps and do not block. Add boardreadyops.yml (`boardreadyops init`) for the strict checks.";

describe("named rule profiles", () => {
  it("uses the first-run default to group missing MPNs per project when no config or release mode is given", async () => {
    const root = await writeFixture(missingMpnFiles());

    const result = await runPipeline({ path: root, rules: ["bom.missing-mpn"], failOn: "high" });

    expect(result.ruleProfile).toEqual({ id: "first-run", name: "First-run default" });
    expect(result.summary).toMatchObject({
      total: 2,
      critical: 0,
      high: 0,
      medium: 0,
      low: 2,
      info: 0,
      maxSeverity: "low",
      failed: false,
    });
    const findings = result.findings.filter((finding) => finding.ruleId === "bom.missing-mpn");
    expect(findings).toHaveLength(2);
    expect(findings.every((finding) => finding.severity === "low")).toBe(true);
    const alpha = findings.find((finding) => finding.project === "hardware/alpha/alpha.kicad_pro");
    expect(alpha).toMatchObject({
      resource: { path: "hardware/alpha/alpha.kicad_pro", kind: "project" },
      details: { references: ["C2", "R1"], total: 2 },
      confidence: "high",
    });
    expect(alpha?.details?.reference).toBeUndefined();
    expect(alpha?.message).toBe("2 components are missing an MPN: C2, R1.");
    expect(alpha?.fix?.description).toBeTruthy();
    expect(alpha?.references?.length).toBeGreaterThan(0);
    expect(alpha?.fingerprint).toMatch(/^[a-f0-9]{64}$/);
    const beta = findings.find((finding) => finding.project === "hardware/beta/beta.kicad_pro");
    expect(beta).toMatchObject({
      details: { references: ["R9"], total: 1 },
      message: "1 component is missing an MPN: R9.",
    });
  });

  it("keeps first-run fabrication and release gaps as non-blocking info next steps", async () => {
    const root = await writeFixture({
      "board.kicad_pro": "{}",
      "board.kicad_sch": "(kicad_sch)",
      "board.kicad_pcb": "(kicad_pcb)",
    });

    const result = await runPipeline({
      path: root,
      rules: [
        "manufacturing.outputs-present",
        "manufacturing.fab-notes",
        "release.changelog-present",
        "release.revision-set",
      ],
      failOn: "high",
    });

    expect(result.ruleProfile).toEqual({ id: "first-run", name: "First-run default" });
    expect(result.findings.every((finding) => finding.severity === "info")).toBe(true);
    expect(result.summary).toMatchObject({ total: 7, info: 7, maxSeverity: "info", failed: false });
    const requiredOutputs = result.findings
      .filter((finding) => finding.ruleId === "manufacturing.outputs-present")
      .map((finding) => finding.details?.required);
    expect(requiredOutputs).toEqual(["bom", "drill", "gerber", "position"]);
    expect(result.findings.filter((finding) => finding.ruleId === "manufacturing.fab-notes")).toHaveLength(1);
    expect(result.findings.filter((finding) => finding.ruleId === "release.changelog-present")).toHaveLength(1);
    expect(result.findings.filter((finding) => finding.ruleId === "release.revision-set")).toHaveLength(1);
  });

  it("keeps the severity of other first-run findings", async () => {
    const root = await writeFixture({
      "board.kicad_pro": "{}",
      "board.kicad_pcb": `(kicad_pcb
        (title_block (rev "1.0.0"))
        (gr_line (start 0 0) (end 10 0) (layer "Edge.Cuts"))
        (footprint "Resistor_SMD:R_0805" (property "Reference" "R1"))
      )`,
      "bom.csv": "Reference,Value,Footprint\nR1,10k,Resistor_SMD:R_0603\n",
    });

    const result = await runPipeline({
      path: root,
      rules: ["design.board-outline", "bom.footprint-mismatch"],
      failOn: "high",
    });

    expect(result.ruleProfile?.id).toBe("first-run");
    expect(result.findings.find((finding) => finding.ruleId === "design.board-outline")?.severity).toBe("high");
    expect(result.findings.find((finding) => finding.ruleId === "bom.footprint-mismatch")?.severity).toBe("medium");
    expect(result.summary.failed).toBe(true);
  });

  it("uses the standard profile when a configuration file is present", async () => {
    const root = await writeFixture({
      ...basicProjectFiles(),
      "boardreadyops.yml": "version: 1\nfail-on: high\n",
    });

    const result = await runPipeline({ path: root, rules: ["bom.missing-mpn"], failOn: "high" });

    expect(result.ruleProfile).toEqual({ id: "standard", name: "Standard" });
    expect(result.findings).toHaveLength(2);
    expect(result.findings.every((finding) => finding.severity === "high")).toBe(true);
    expect(result.findings.map((finding) => finding.details?.reference).sort()).toEqual(["R1", "R2"]);
  });

  it.each(["pilot", "production"] as const)(
    "uses the standard profile for an explicit %s release mode without a config file",
    async (releaseMode) => {
      const root = await writeFixture(basicProjectFiles());

      const result = await runPipeline({
        path: root,
        rules: ["bom.missing-mpn"],
        releaseMode,
        failOn: "high",
      });

      expect(result.ruleProfile).toEqual({ id: "standard", name: "Standard" });
      expect(result.releaseMode).toBe(releaseMode);
      expect(result.findings).toHaveLength(2);
      expect(result.findings.every((finding) => finding.severity === "high")).toBe(true);
      expect(result.findings.map((finding) => finding.details?.reference).sort()).toEqual(["R1", "R2"]);
    },
  );

  it("uses the standard profile for --release-mode production on the CLI without a config file", async () => {
    const root = await writeFixture(basicProjectFiles());

    const exitCode = await runCli(
      [
        "run",
        root,
        "--release-mode",
        "production",
        "--rule",
        "bom.missing-mpn",
        "--fail-on",
        "high",
        "--json",
        "report.json",
        "--quiet",
        "--no-annotations",
      ],
      memoryStreams(),
    );
    const report = JSON.parse(await fs.readFile(`${root}/report.json`, "utf8")) as {
      ruleProfile: { id: string; name: string };
      releaseMode?: string;
      findings: Array<{ severity: string; details?: { reference?: string; references?: string[] } }>;
    };

    expect(exitCode).toBe(1);
    expect(report.ruleProfile).toEqual({ id: "standard", name: "Standard" });
    expect(report.releaseMode).toBe("production");
    expect(report.findings).toHaveLength(2);
    expect(report.findings.every((finding) => finding.severity === "high")).toBe(true);
    expect(report.findings.map((finding) => finding.details?.reference).sort()).toEqual(["R1", "R2"]);
  });

  it("sanitizes and bounds design references before grouping them", async () => {
    const root = await writeFixture({
      "bad.kicad_pro": "{}",
      "bad.kicad_sch": "(kicad_sch)",
      "bad.kicad_pcb": '(kicad_pcb (title_block (rev "1.0.0")))',
      "bom.csv": `Reference,MPN\n"R1\u0000\u001b[31m",\n"${"X".repeat(100)}",\n`,
    });

    const result = await runPipeline({ path: root, rules: ["bom.missing-mpn"], failOn: "high" });
    const finding = result.findings.find((entry) => entry.ruleId === "bom.missing-mpn");

    expect(finding?.severity).toBe("low");
    const references = finding?.details?.references as string[] | undefined;
    expect(Array.isArray(references)).toBe(true);
    expect(references).toHaveLength(2);
    expect(references?.some(containsControlCharacter)).toBe(false);
    expect(references?.every((reference) => reference.length <= 64)).toBe(true);
    expect(references).toContain("R1 [31m");
    expect(containsControlCharacter(finding?.message ?? "")).toBe(false);
    expect(sanitizeProfileReference("R1\u001b[31m")).toBe("R1 [31m");
    expect(sanitizeProfileReference(` ${"Y".repeat(100)} `)).toHaveLength(64);
    expect(sanitizeProfileReference("\u0000")).toBe("unknown");
    expect(sanitizeProfileReference("   ")).toBe("unknown");
    expect(sanitizeProfileReference(123)).toBe("unknown");
  });

  it("resolves profile overrides and rejects unknown profile ids", () => {
    expect(resolveRuleProfile({ configured: true, explicitReleaseMode: true, override: "standard" }).id).toBe(
      "standard",
    );
    expect(() =>
      resolveRuleProfile({
        configured: false,
        explicitReleaseMode: false,
        override: "unknown" as unknown as RuleProfileId,
      }),
    ).toThrow(TypeError);
  });

  it("overlays first-run output requirements without trusting malformed rule config", () => {
    const firstRun = resolveRuleProfile({ configured: false, explicitReleaseMode: false });
    const configured = applyRuleProfileConfig(
      {
        version: 1,
        rules: { "manufacturing.outputs-present": { required: ["gerber", 7, "pdf"] } },
      } as unknown as BoardReadyOpsConfig,
      firstRun,
    );
    expect(configured.rules?.["manufacturing.outputs-present"]).toEqual({
      enabled: true,
      required: ["gerber", "pdf", "drill", "position", "bom"],
    });

    const nonArrayRequired = applyRuleProfileConfig(
      {
        version: 1,
        rules: { "manufacturing.outputs-present": { required: "gerber" } },
      } as unknown as BoardReadyOpsConfig,
      firstRun,
    );
    expect(nonArrayRequired.rules?.["manufacturing.outputs-present"]).toEqual({
      required: ["gerber", "drill", "position", "bom"],
      enabled: true,
    });

    for (const malformed of [null, [], "disabled", true]) {
      const config = {
        version: 1,
        rules: { "manufacturing.outputs-present": malformed },
      } as unknown as BoardReadyOpsConfig;
      expect(applyRuleProfileConfig(config, firstRun).rules?.["manufacturing.outputs-present"]).toEqual({
        enabled: true,
        required: ["gerber", "drill", "position", "bom"],
      });
    }

    expect(applyRuleProfileConfig({ version: 1 }, firstRun).rules?.["manufacturing.outputs-present"]).toEqual({
      enabled: true,
      required: ["gerber", "drill", "position", "bom"],
    });
  });

  it("groups findings without project metadata and bounds reference details and messages", () => {
    const firstRun = resolveRuleProfile({ configured: false, explicitReleaseMode: false });
    const source = (reference: unknown): Finding =>
      createFinding({
        ruleId: "bom.missing-mpn",
        severity: "high",
        message: "missing",
        resource: { path: "bom.csv", kind: "bom" },
        details: reference === undefined ? {} : { reference },
      });
    const findings = Array.from({ length: 210 }, (_, index) => source(`R${String(index + 1).padStart(3, "0")}`));
    findings.push(source("R001"), source(undefined), source(42));

    const grouped = applyRuleProfileFindings(firstRun, findings);
    const finding = grouped[0];

    expect(grouped).toHaveLength(1);
    expect(finding?.severity).toBe("low");
    expect(finding?.project).toBeUndefined();
    expect(finding?.resource).toEqual({ path: "bom.csv", kind: "bom" });
    expect(finding?.references).toBeUndefined();
    expect(finding?.fix).toBeUndefined();
    expect(finding?.confidence).toBeUndefined();
    const references = finding?.details?.references as string[] | undefined;
    expect(references).toHaveLength(200);
    expect(finding?.details?.total).toBe(211);
    expect(references?.[0]).toBe("R001");
    expect(finding?.message).toBe(
      "211 components are missing an MPN: R001, R002, R003, R004, R005, R006, R007, R008, and 203 more.",
    );
  });

  it("reports the first-run notice in Markdown, HTML, review, and terminal output while keeping JSON profile metadata", async () => {
    const root = await writeFixture(basicProjectFiles());
    const result = await runPipeline({ path: root, rules: ["bom.missing-mpn"], failOn: "high" });

    const json = JSON.parse(formatJson(result)) as {
      ruleProfile?: { id: string; name: string };
      findings: Array<{ details?: Record<string, unknown> }>;
    };
    expect(json.ruleProfile).toEqual({ id: "first-run", name: "First-run default" });
    expect(json.findings[0]?.details).toEqual({ references: ["R1", "R2"], total: 2 });

    const validate = new Ajv2020({ allErrors: true }).compile(findingsSchema);
    expect(validate(json), JSON.stringify(validate.errors)).toBe(true);

    expect(formatMarkdown(result)).toContain(FIRST_RUN_NOTICE);
    expect(boardPageHtml(boardPageData({ result }))).toContain(FIRST_RUN_NOTICE);
    expect(formatReviewComment({ result, data: boardPageData({ result }) })).toContain(FIRST_RUN_NOTICE);
    expect(formatMarkdown(result)).not.toContain("**Rule Profile:**");
    expect(boardPageHtml(boardPageData({ result }))).not.toContain("Rule profile:");
    expect(formatReviewComment({ result, data: boardPageData({ result }) })).not.toContain(
      "rule profile First-run default",
    );

    const io = capturingStreams();
    const exitCode = await runCli(
      ["run", root, "--rule", "bom.missing-mpn", "--fail-on", "never", "--quiet", "--no-annotations"],
      io.streams,
    );
    expect(exitCode, io.stderr()).toBe(0);
    expect(io.stdout()).toContain(FIRST_RUN_NOTICE);
  });

  it("keeps standard human-facing output unchanged while JSON still records the standard profile", async () => {
    const root = await writeFixture({
      ...basicProjectFiles(),
      "boardreadyops.yml": "version: 1\nfail-on: high\n",
    });
    const result = await runPipeline({ path: root, rules: ["bom.missing-mpn"], failOn: "high" });

    const json = JSON.parse(formatJson(result)) as { ruleProfile?: { id: string; name: string } };
    expect(json.ruleProfile).toEqual({ id: "standard", name: "Standard" });
    for (const output of [
      formatMarkdown(result),
      boardPageHtml(boardPageData({ result })),
      formatReviewComment({ result, data: boardPageData({ result }) }),
    ]) {
      expect(output).not.toContain(FIRST_RUN_NOTICE);
      expect(output).not.toContain("Rule Profile");
      expect(output).not.toContain("Rule profile");
      expect(output).not.toContain("rule profile");
    }

    const io = capturingStreams();
    const exitCode = await runCli(
      ["run", root, "--rule", "bom.missing-mpn", "--fail-on", "never", "--quiet", "--no-annotations"],
      io.streams,
    );
    expect(exitCode, io.stderr()).toBe(0);
    expect(io.stdout()).not.toContain(FIRST_RUN_NOTICE);
    expect(io.stdout()).not.toContain("Rule Profile");
  });

  it("downgrades only missing presence findings and keeps stale provenance and outputs strict", () => {
    const firstRun = resolveRuleProfile({ configured: false, explicitReleaseMode: false });
    const make = (ruleId: string, message: string, details?: Record<string, unknown>): Finding =>
      createFinding({
        ruleId,
        severity: "high",
        message,
        resource: { path: ".", kind: "manifest" },
        ...(details === undefined ? {} : { details }),
      });
    const findings = [
      make("manufacturing.outputs-present", "Required manufacturing output gerber is missing.", { required: "gerber" }),
      make("manufacturing.outputs-present", "Required manufacturing output gerber is stale.", { required: "gerber" }),
      make("manufacturing.package-completeness", "Release package is missing Drill files (drill).", {
        missingCategory: "drill",
      }),
      make("manufacturing.package-completeness", "Release package is incomplete."),
      make("release.artifact-provenance", "Missing provenance manifest.", { status: "missing" }),
      make("release.artifact-provenance", "Stale provenance.", { status: "mismatch", sourceFingerprintMatch: false }),
      make("release.artifact-provenance", "Unsupported provenance.", { status: "unsupported" }),
      make("release.artifact-provenance", "Modified artifact.", {
        status: "mismatch",
        artifactMismatches: ["top.gtl"],
      }),
      make("release.artifact-provenance", "Failed verification.", { status: "mismatch", reasons: ["invalid"] }),
    ];

    const byMessage = new Map(
      applyRuleProfileFindings(firstRun, findings).map((finding) => [finding.message, finding.severity] as const),
    );

    expect(byMessage.get("Required manufacturing output gerber is missing.")).toBe("info");
    expect(byMessage.get("Required manufacturing output gerber is stale.")).toBe("high");
    expect(byMessage.get("Release package is missing Drill files (drill).")).toBe("info");
    expect(byMessage.get("Release package is incomplete.")).toBe("high");
    expect(byMessage.get("Missing provenance manifest.")).toBe("info");
    expect(byMessage.get("Stale provenance.")).toBe("high");
    expect(byMessage.get("Unsupported provenance.")).toBe("high");
    expect(byMessage.get("Modified artifact.")).toBe("high");
    expect(byMessage.get("Failed verification.")).toBe("high");
  });

  it("sorts grouped MPN references naturally and keeps total unique count before the detail cap", () => {
    const firstRun = resolveRuleProfile({ configured: false, explicitReleaseMode: false });
    const source = (reference: string): Finding =>
      createFinding({
        ruleId: "bom.missing-mpn",
        severity: "high",
        message: "missing",
        resource: { path: "bom.csv", kind: "bom" },
        details: { reference },
      });

    const grouped = applyRuleProfileFindings(firstRun, [source("C10"), source("C2"), source("C1"), source("C2")]);
    expect(grouped).toHaveLength(1);
    expect(grouped[0]?.details).toEqual({ references: ["C1", "C2", "C10"], total: 3 });
    expect(grouped[0]?.message).toBe("3 components are missing an MPN: C1, C2, C10.");
  });

  it("uses one stable fingerprint per grouped MPN project regardless of the reference count", () => {
    const firstRun = resolveRuleProfile({ configured: false, explicitReleaseMode: false });
    const source = (project: string, reference: string): Finding =>
      createFinding({
        ruleId: "bom.missing-mpn",
        severity: "high",
        message: "missing",
        project,
        resource: { path: project, kind: "project" },
        details: { reference },
      });
    const projectA = "hardware/alpha/alpha.kicad_pro";
    const projectB = "hardware/beta/beta.kicad_pro";

    const twoReferences = applyRuleProfileFindings(firstRun, [source(projectA, "R1"), source(projectA, "R2")])[0];
    const threeReferences = applyRuleProfileFindings(firstRun, [
      source(projectA, "R1"),
      source(projectA, "R2"),
      source(projectA, "C1"),
    ])[0];
    const otherProject = applyRuleProfileFindings(firstRun, [source(projectB, "R1")])[0];

    expect(twoReferences?.fingerprint).toBe(threeReferences?.fingerprint);
    expect(twoReferences?.fingerprint).toBe(
      fingerprintFor({
        ruleId: "bom.missing-mpn",
        severity: "low",
        message: "Missing manufacturer part number",
        project: projectA,
        resource: { path: projectA, kind: "project" },
      }),
    );
    expect(twoReferences?.fingerprint).not.toBe(otherProject?.fingerprint);
  });
});

function containsControlCharacter(value: string): boolean {
  return [...value].some((char) => {
    const code = char.codePointAt(0) ?? 0;
    return code <= 0x1f || (code >= 0x7f && code <= 0x9f) || code === 0x2028 || code === 0x2029;
  });
}
