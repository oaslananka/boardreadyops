import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { runCli } from "../../../src/cli/index.js";

const fixtureRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../fixtures/projects/safe-basic");
const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) await fs.rm(dir, { recursive: true, force: true });
  }
});

function captureStreams() {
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
    stdoutText: () => stdout,
    stderrText: () => stderr,
  };
}

async function prepareProject(): Promise<{ root: string; sha: string }> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "brops-release-archive-"));
  tempDirs.push(root);
  await fs.cp(fixtureRoot, root, { recursive: true });
  await fs.writeFile(path.join(root, ".gitignore"), "build/\n", "utf8");
  execFileSync("git", ["init", "--quiet"], { cwd: root });
  execFileSync("git", ["add", "."], { cwd: root });
  execFileSync(
    "git",
    ["-c", "user.email=fixture@example.invalid", "-c", "user.name=Fixture", "commit", "--quiet", "-m", "fixture"],
    { cwd: root },
  );
  const sha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  return { root, sha };
}

async function writeFakeKicadCli(version: string): Promise<string> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "brops-fake-kicad-cli-"));
  tempDirs.push(root);
  const script = path.join(root, "fake-kicad-cli.mjs");
  await fs.writeFile(
    script,
    `#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
const args = process.argv.slice(2);
if (args[0] === "version") {
  process.stdout.write(${JSON.stringify(version)} + "\\n");
  process.exit(0);
}
const output = args[args.indexOf("--output") + 1];
if (args[1] === "export" && args[2] === "gerbers" && output) {
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, "board-F_Cu.gbr"), "G04 fake gerber*");
  process.exit(0);
}
if (args[1] === "export" && args[2] === "drill" && output) {
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, "board.drl"), "M48\\nM30\\n");
  process.exit(0);
}
process.exit(1);
`,
    "utf8",
  );
  if (process.platform === "win32") {
    const wrapper = path.join(root, "fake-kicad-cli.cmd");
    await fs.writeFile(wrapper, '@echo off\r\nnode "%~dp0fake-kicad-cli.mjs" %*\r\n', "utf8");
    return wrapper;
  }
  await fs.chmod(script, 0o755);
  return script;
}

describe("release archive --kicad-cli option", () => {
  it("uses the explicit path, accepts a KiCad 11 release candidate, and keeps its full version in provenance", async () => {
    const { root, sha } = await prepareProject();
    const cli = await writeFakeKicadCli("11.0.0-rc1");
    const io = captureStreams();

    const code = await runCli(
      ["release", "archive", root, "--reviewed-source-sha", sha, "--kicad-cli", cli],
      io.streams,
    );

    expect(code, io.stderrText()).toBe(0);
    expect(io.stdoutText()).toContain("unsigned; no release approval");
    const manifest = JSON.parse(
      await fs.readFile(path.join(root, "build", "boardreadyops-manufacturing", "outputs", "manifest.json"), "utf8"),
    ) as { kicadVersion?: string };
    expect(manifest.kicadVersion).toBe("11.0.0-rc1");
  });

  it("rejects an unsupported explicit version and names supported versions", async () => {
    const { root, sha } = await prepareProject();
    const cli = await writeFakeKicadCli("12.0.0");
    const io = captureStreams();

    const code = await runCli(
      ["release", "archive", root, "--reviewed-source-sha", sha, "--kicad-cli", cli],
      io.streams,
    );

    expect(code).toBe(3);
    expect(io.stderrText()).toContain("10.0.x");
    expect(io.stderrText()).toContain("11.x");
    expect(io.stderrText()).toContain("12.0.0");
    expect(io.stdoutText()).toBe("");
  });
});
