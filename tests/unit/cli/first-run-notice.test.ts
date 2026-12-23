import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";
import { runCli } from "../../../src/cli/index.js";
import { t } from "../../../src/i18n/t.js";

const NOTICE = t("report.ruleProfile.firstRunNotice", {}, "en");

async function runProject(args: string[], config?: string) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "boardreadyops-first-run-notice-"));
  onTestFinished(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(path.join(dir, "board.kicad_pro"), "{}", "utf8");
  await fs.writeFile(path.join(dir, "board.kicad_sch"), "(kicad_sch)", "utf8");
  await fs.writeFile(path.join(dir, "board.kicad_pcb"), "(kicad_pcb)", "utf8");
  if (config !== undefined) {
    await fs.writeFile(path.join(dir, "boardreadyops.yml"), config, "utf8");
  }
  const text = { stdout: "", stderr: "" };
  const capture = (name: "stdout" | "stderr") =>
    ({
      write(value: string) {
        text[name] += value;
        return true;
      },
    }) as NodeJS.WritableStream;
  await runCli(["run", dir, "--no-annotations", ...args], { stdout: capture("stdout"), stderr: capture("stderr") });
  return text;
}

function count(text: string): number {
  return text.split(NOTICE).length - 1;
}

describe("first-run notice in the terminal", () => {
  it("shows the notice once when the report itself goes to the terminal", async () => {
    const { stdout, stderr } = await runProject([]);
    expect(count(stdout)).toBe(1);
    expect(count(stderr)).toBe(0);
  });

  it("shows the notice once after the status line when the report goes to a file", async () => {
    const { stdout, stderr } = await runProject(["--json", "report.json"]);
    expect(count(stdout)).toBe(0);
    expect(count(stderr)).toBe(1);
    expect(stderr.indexOf(NOTICE)).toBeGreaterThan(stderr.search(/Scan complete|Preflight/));
  });

  it.each([
    ["machine-readable output", ["--format", "json"]],
    ["quiet output", ["--quiet", "--json", "report.json"]],
    ["the strict production mode", ["--release-mode", "production", "--json", "report.json"]],
  ])("stays silent on the terminal for %s", async (_name, args) => {
    const { stderr } = await runProject(args);
    expect(count(stderr)).toBe(0);
  });

  it("does not repeat a report that is written to standard output", async () => {
    const { stdout, stderr } = await runProject(["--markdown", "-"]);
    expect(count(stdout) + count(stderr)).toBe(1);
  });

  it("stays silent when a configuration file exists", async () => {
    const { stdout, stderr } = await runProject(["--json", "report.json"], "version: 1\n");
    expect(count(stdout) + count(stderr)).toBe(0);
  });
});
