import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";
import { runCli } from "../../../src/cli/index.js";
import { cleanKicadCli, writeFixture } from "../rules/helpers.js";

interface ProjectFinding {
  ruleId: string;
  severity: string;
  message: string;
  details?: Record<string, unknown> | undefined;
}

interface ProjectReport {
  ruleProfile?: { id: string; name: string } | undefined;
  releaseMode?: string | undefined;
  findings: ProjectFinding[];
}

interface Scenario {
  name: string;
  files: Record<string, string>;
  boardMtime?: Date | undefined;
  gerberMtime?: Date | undefined;
}

const PROJECT_FILES: Record<string, string> = {
  "board.kicad_pro": "{}",
  "board.kicad_sch": "(kicad_sch)",
  "board.kicad_pcb": '(kicad_pcb (title_block (rev "1.0.0")) (gr_rect (start 0 0) (end 10 10) (layer "Edge.Cuts")))',
};

const CONFIG = `version: 1
rules:
  manufacturing.outputs-present:
    enabled: true
    required: [gerber, drill, position, bom]
fail-on: never
`;

const SCENARIOS: Scenario[] = [
  {
    name: "bom.csv only",
    files: {
      "bom.csv": "Reference,MPN\nR1,\n",
    },
  },
  {
    name: "gerbers without manifest",
    files: {
      "fab/top.gtl": "D10*X0Y0D03*M02*",
    },
    boardMtime: new Date("2020-01-01T00:00:00.000Z"),
    gerberMtime: new Date("2021-01-01T00:00:00.000Z"),
  },
  {
    name: "stale Gerber beside newer board",
    files: {
      "fab/top.gtl": "D10*X0Y0D03*M02*",
    },
    boardMtime: new Date("2021-01-01T00:00:00.000Z"),
    gerberMtime: new Date("2020-01-01T00:00:00.000Z"),
  },
];

async function fakeCli(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "boardreadyops-whole-project-cli-"));
  onTestFinished(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });
  return cleanKicadCli(dir);
}

function capturingStreams(): {
  streams: { stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream };
  stderr: () => string;
} {
  let stderr = "";
  const sink = { write: () => true } as unknown as NodeJS.WritableStream;
  return {
    streams: {
      stdout: sink,
      stderr: {
        write(chunk: string): boolean {
          stderr += chunk;
          return true;
        },
      } as unknown as NodeJS.WritableStream,
    },
    stderr: () => stderr,
  };
}

async function runWholeProject(
  scenario: Scenario,
  mode: "no-config" | "with-config" | "production",
): Promise<ProjectReport> {
  const files = { ...PROJECT_FILES, ...scenario.files };
  if (mode === "with-config") {
    files["boardreadyops.yml"] = CONFIG;
  }
  const root = await writeFixture(files);
  if (scenario.boardMtime && scenario.gerberMtime) {
    const boardPath = path.join(root, "board.kicad_pcb");
    await fs.utimes(boardPath, scenario.boardMtime, scenario.boardMtime);
    const gerberPath = path.join(root, "fab", "top.gtl");
    await fs.utimes(gerberPath, scenario.gerberMtime, scenario.gerberMtime);
  }
  const cli = await fakeCli();
  const reportPath = path.join(root, "boardreadyops-report.json");
  const args = [
    "run",
    root,
    "--kicad-cli",
    cli,
    "--json",
    reportPath,
    "--fail-on",
    "never",
    "--quiet",
    "--no-annotations",
  ];
  if (mode === "production") {
    args.push("--release-mode", "production");
  }
  const io = capturingStreams();
  const exitCode = await runCli(args, io.streams);
  expect(exitCode, io.stderr()).toBe(0);
  return JSON.parse(await fs.readFile(reportPath, "utf8")) as ProjectReport;
}

function ofRule(report: ProjectReport, ruleId: string): ProjectFinding[] {
  return report.findings.filter((finding) => finding.ruleId === ruleId);
}

describe.each(SCENARIOS)("whole-project first-run behavior: $name", (scenario) => {
  it("uses the first-run profile without a config file", async () => {
    const report = await runWholeProject(scenario, "no-config");

    expect(report.ruleProfile).toEqual({ id: "first-run", name: "First-run default" });
    const packageFindings = ofRule(report, "manufacturing.package-completeness");
    expect(packageFindings.length).toBeGreaterThan(0);
    expect(packageFindings.every((finding) => finding.severity === "info")).toBe(true);

    if (scenario.name === "bom.csv only") {
      const mpn = ofRule(report, "bom.missing-mpn");
      expect(mpn).toHaveLength(1);
      expect(mpn[0]).toMatchObject({
        severity: "low",
        details: { references: ["R1"], total: 1 },
      });
      expect(mpn[0]?.details?.reference).toBeUndefined();
      const outputs = ofRule(report, "manufacturing.outputs-present");
      expect(outputs.find((finding) => finding.details?.required === "gerber")).toMatchObject({
        severity: "info",
        message: "Required manufacturing output gerber is missing.",
      });
    } else if (scenario.name === "gerbers without manifest") {
      const provenance = ofRule(report, "release.artifact-provenance");
      expect(provenance).toHaveLength(1);
      expect(provenance[0]).toMatchObject({ severity: "info", details: { status: "missing" } });
    } else {
      const outputs = ofRule(report, "manufacturing.outputs-present");
      expect(outputs.find((finding) => finding.details?.required === "gerber")).toMatchObject({
        severity: "high",
        message: "Required manufacturing output gerber is stale.",
      });
      expect(outputs.find((finding) => finding.details?.required === "drill")?.severity).toBe("info");
    }
  });

  it("uses the standard profile when a configuration file is present", async () => {
    const report = await runWholeProject(scenario, "with-config");

    expect(report.ruleProfile).toEqual({ id: "standard", name: "Standard" });
    const packageFindings = ofRule(report, "manufacturing.package-completeness");
    expect(packageFindings.length).toBeGreaterThan(0);
    expect(packageFindings.every((finding) => finding.severity === "high")).toBe(true);

    if (scenario.name === "bom.csv only") {
      const mpn = ofRule(report, "bom.missing-mpn");
      expect(mpn).toHaveLength(1);
      expect(mpn[0]).toMatchObject({ severity: "high", details: { reference: "R1" } });
      expect(mpn[0]?.details?.references).toBeUndefined();
      const outputs = ofRule(report, "manufacturing.outputs-present");
      expect(outputs.find((finding) => finding.details?.required === "gerber")?.severity).toBe("high");
    } else if (scenario.name === "gerbers without manifest") {
      const provenance = ofRule(report, "release.artifact-provenance");
      expect(provenance).toHaveLength(1);
      expect(provenance[0]).toMatchObject({ severity: "high", details: { status: "missing" } });
    } else {
      const outputs = ofRule(report, "manufacturing.outputs-present");
      expect(outputs.find((finding) => finding.details?.required === "gerber")).toMatchObject({
        severity: "high",
        message: "Required manufacturing output gerber is stale.",
      });
    }
  });

  it("uses the standard profile for --release-mode production without a config file", async () => {
    const report = await runWholeProject(scenario, "production");

    expect(report.ruleProfile).toEqual({ id: "standard", name: "Standard" });
    expect(report.releaseMode).toBe("production");
    const packageFindings = ofRule(report, "manufacturing.package-completeness");
    expect(packageFindings.length).toBeGreaterThan(0);
    expect(packageFindings.every((finding) => finding.severity === "high")).toBe(true);
    expect(packageFindings.some((finding) => finding.details?.missingCategory === "fab-notes")).toBe(true);

    if (scenario.name === "bom.csv only") {
      const mpn = ofRule(report, "bom.missing-mpn");
      expect(mpn).toHaveLength(1);
      expect(mpn[0]).toMatchObject({ severity: "high", details: { reference: "R1" } });
    } else if (scenario.name === "gerbers without manifest") {
      const provenance = ofRule(report, "release.artifact-provenance");
      expect(provenance).toHaveLength(1);
      expect(provenance[0]).toMatchObject({ severity: "high", details: { status: "missing" } });
    } else {
      const provenance = ofRule(report, "release.artifact-provenance");
      expect(provenance).toHaveLength(1);
      expect(provenance[0]).toMatchObject({ severity: "high", details: { status: "missing" } });
      const gerberOutputs = ofRule(report, "manufacturing.outputs-present").filter((finding) =>
        finding.message.includes("gerber"),
      );
      expect(gerberOutputs.every((finding) => finding.severity !== "info")).toBe(true);
    }
  });
});
