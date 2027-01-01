import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import packageJson from "../../../package.json" with { type: "json" };
import { supportsDoctorNodeVersion } from "../../../src/cli/commands/doctor.js";
import { runCli } from "../../../src/cli/index.js";
import { runProcess } from "../../../src/util/process.js";

function streams(isTTY = false) {
  const written = { out: "", err: "" };
  const target = (key: "out" | "err") =>
    ({
      isTTY,
      columns: 80,
      write(value: string) {
        written[key] += value;
        return true;
      },
    }) as unknown as NodeJS.WritableStream;
  return { stdout: target("out"), stderr: target("err"), written };
}

async function temporaryFolder() {
  const dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "boardreadyops-first-run-")));
  onTestFinished(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}

/** A program called `npm` that says the given version. */
async function fakeNpm(dir: string, version: string) {
  if (process.platform === "win32") {
    await fs.writeFile(path.join(dir, "npm.cmd"), `@echo off\r\necho ${version}\r\n`, "utf8");
  } else {
    await fs.writeFile(path.join(dir, "npm"), `#!/bin/sh\necho ${version}\n`, { mode: 0o755 });
  }
}

async function doctorRuntime() {
  const io = streams();
  expect(await runCli(["doctor", "--check", "runtime"], io)).toBe(0);
  return io.written.out;
}

/** Runs the published CLI in an isolated process with the given cwd and PATH folder. */
async function doctorRuntimeIn(cwd: string, pathFolder: string) {
  const env: NodeJS.ProcessEnv = { ...process.env, VITEST: "" };
  for (const key of Object.keys(env)) {
    if (/^path$/iu.test(key)) delete env[key];
  }
  env.PATH = pathFolder;
  const result = await runProcess(
    process.execPath,
    [path.resolve("dist/cli/index.cjs"), "doctor", "--check", "runtime"],
    { cwd, env, timeoutMs: 10_000 },
  );
  expect(result.error).toBeUndefined();
  expect(result.code).toBe(0);
  return result.stdout;
}

describe("doctor on a new computer", () => {
  it("accepts exactly the Node.js majors that the package declares", () => {
    const declared = [...packageJson.engines.node.matchAll(/\^(\d+)/g)].map((match) => Number(match[1]));
    const accepted = Array.from({ length: 30 }, (_, major) => major).filter((major) =>
      supportsDoctorNodeVersion(`${major}.0.0`),
    );

    expect(accepted).toEqual(declared);
  });

  it("finds npm in a folder of the PATH", async () => {
    const dir = await temporaryFolder();
    await fakeNpm(dir, "9.8.7");
    vi.stubEnv("PATH", dir);

    expect(await doctorRuntime()).toContain("npm: v9.8.7");
  });

  it("does not run an npm that only lies in the project folder", async () => {
    const project = await temporaryFolder();
    const emptyPath = await temporaryFolder();
    const trustedPath = await temporaryFolder();
    await fakeNpm(project, "6.6.6");
    await fakeNpm(trustedPath, "9.8.7");

    // The malicious local npm is a real, runnable program when its folder is on PATH.
    const localOnPath = await doctorRuntimeIn(project, project);
    expect(localOnPath).toContain("npm: v6.6.6");

    // Positive control: the isolated CLI resolves a PATH npm even while the
    // same project folder holds a malicious local npm.
    const withPathNpm = await doctorRuntimeIn(project, trustedPath);
    expect(withPathNpm).toContain("npm: v9.8.7");
    expect(withPathNpm).not.toContain("6.6.6");

    // With no npm on PATH, the project-local npm must stay unexecuted.
    const said = await doctorRuntimeIn(project, emptyPath);
    expect(said).not.toContain("6.6.6");
    expect(said).toContain("npm not found.");
  }, 15_000);
});

describe("a folder that is not there", () => {
  it("is named as missing, not as a folder without a KiCad project", async () => {
    const dir = await temporaryFolder();
    const io = streams(true);

    await runCli([path.join(dir, "no-such-folder"), "--no-open"], io);

    expect(io.written.out).toContain("This folder does not exist:");
    expect(io.written.out).not.toContain("No KiCad project was found");
  });
});

describe("boardreadyops --help", () => {
  it("says for every command what it is for", async () => {
    const io = streams();
    expect(await runCli(["--help"], io)).toBe(0);

    const listed = io.written.out.split("Commands:\n")[1] ?? "";
    const undescribed = listed
      .split("\n")
      .filter((line) => /^ {2}\S/.test(line) && !/\S {2,}\S/.test(line.trim()))
      .map((line) => line.trim().split(" ")[0]);
    // A description that does not fit beside the command starts on the next, deeper line.
    const lines = listed.split("\n");
    const withoutText = undescribed.filter((name) => {
      const index = lines.findIndex((line) => line.startsWith(`  ${name} `) || line === `  ${name}`);
      return !/^ {8,}\S/.test(lines[index + 1] ?? "");
    });

    expect(withoutText).toEqual([]);
  });
});
