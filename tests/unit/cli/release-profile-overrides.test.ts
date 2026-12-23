import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { releaseDiffCommand, releasePackCommand } from "../../../src/cli/commands/release.js";
import { writeFixture } from "../rules/helpers.js";

function streams(): {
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

async function projectFixture(): Promise<string> {
  return writeFixture({
    "board.kicad_pro": "{}",
    "board.kicad_sch": "(kicad_sch)",
    "board.kicad_pcb": '(kicad_pcb (title_block (rev "1.0.0")))',
    "bom.csv": "Reference,MPN\nR1,\n",
  });
}

interface Report {
  ruleProfile?: { id: string; name: string };
  findings: Array<{ ruleId: string; severity: string; details?: Record<string, unknown> }>;
}

describe("release command standard profile overrides", () => {
  it("forces the standard profile for release pack without a config file", async () => {
    const root = await projectFixture();
    const io = streams();

    const code = await releasePackCommand(
      root,
      { rule: ["bom.missing-mpn"], output: "build/bundle", failOn: "never", quiet: true },
      io.streams,
    );

    expect(code, io.stderr()).toBe(0);
    const report = JSON.parse(
      await fs.readFile(path.join(root, "build/bundle/reports/boardreadyops-report.json"), "utf8"),
    ) as Report;
    expect(report.ruleProfile).toEqual({ id: "standard", name: "Standard" });
    const finding = report.findings.find((entry) => entry.ruleId === "bom.missing-mpn");
    expect(finding).toMatchObject({ severity: "high", details: { reference: "R1" } });
    expect(finding?.details?.references).toBeUndefined();
  });

  it("forces the standard profile for release diff without a config file", async () => {
    const root = await projectFixture();
    const previous = path.join(root, "previous.json");
    await fs.writeFile(previous, JSON.stringify({ fabrication: { bom: [], outputs: [] }, findings: [] }), "utf8");
    const io = streams();

    const code = await releaseDiffCommand(
      previous,
      root,
      { rule: ["bom.missing-mpn"], failOn: "never", format: "json", quiet: true },
      io.streams,
    );

    expect(code, io.stderr()).toBe(0);
    const diff = JSON.parse(io.stdout()) as {
      fabrication: {
        findings: {
          added: Array<{ ruleId: string; severity: string; details?: Record<string, unknown> }>;
        };
      };
    };
    const added = diff.fabrication.findings.added.find((entry) => entry.ruleId === "bom.missing-mpn");
    expect(added).toMatchObject({ severity: "high", details: { reference: "R1" } });
    expect(added?.details?.references).toBeUndefined();
  });
});
