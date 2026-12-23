import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { type CommonCliOptions, runCommand } from "../../../src/cli/commands/run.js";
import { t } from "../../../src/i18n/t.js";

const NO_KICAD = path.resolve("tests/fixtures/no-such-kicad-cli");

function stream(isTTY: boolean) {
  const written = { text: "" };
  const target = {
    isTTY,
    columns: 80,
    write(value: string) {
      written.text += value;
      return true;
    },
  };
  return { target: target as unknown as NodeJS.WritableStream, written };
}

async function workspace(files: Record<string, string>) {
  // The command shows the real path, and the temporary folder can have a short name or be a link.
  const dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "boardreadyops-one-command-")));
  onTestFinished(() => fs.rm(dir, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(files)) await fs.writeFile(path.join(dir, name), text, "utf8");
  return dir;
}

const BOARD = {
  "board.kicad_pro": "{}",
  "board.kicad_sch": "(kicad_sch)",
  "board.kicad_pcb": "(kicad_pcb)",
};

interface Setup {
  files?: Record<string, string>;
  terminal?: boolean;
  command?: string;
  opens?: boolean;
}

async function run(options: CommonCliOptions, setup: Setup = {}) {
  const dir = await workspace(setup.files ?? BOARD);
  const stdout = stream(setup.terminal ?? true);
  const stderr = stream(setup.terminal ?? true);
  const opened: string[] = [];
  const code = await runCommand(
    dir,
    { kicadCli: NO_KICAD, ...options },
    { stdout: stdout.target, stderr: stderr.target },
    setup.command ?? "run",
    {
      openFile: async (file) => {
        opened.push(file);
        return setup.opens ?? true;
      },
    },
  );
  for (const file of opened) {
    if (!file.startsWith(dir)) onTestFinished(() => fs.rm(path.dirname(file), { recursive: true, force: true }));
  }
  return {
    dir,
    code,
    opened,
    raw: stdout.written.text,
    stdout: stripVTControlCharacters(stdout.written.text),
    stderr: stripVTControlCharacters(stderr.written.text),
  };
}

beforeEach(() => {
  for (const name of ["CI", "GITHUB_ACTIONS", "SSH_CONNECTION", "SSH_TTY", "NO_COLOR", "FORCE_COLOR", "TERM"]) {
    vi.stubEnv(name, "");
  }
  vi.stubEnv("BOARDREADY_LOG_LEVEL", "");
  vi.stubEnv("DISPLAY", ":0");
});

describe("one command in a terminal", () => {
  it("checks the board, shows one screen and opens the report without a configuration file", async () => {
    const result = await run({});
    expect(result.opened).toHaveLength(1);
    const page = await fs.readFile(result.opened[0] ?? "", "utf8");
    expect(page).toMatch(/^<!doctype html>/iu);
    expect(result.stdout).toContain(result.opened[0]);
    expect(result.stdout.trimEnd().split("\n").length).toBeLessThanOrEqual(24);
    expect(result.stdout).not.toContain("# BoardReadyOps Report");
    expect(result.stdout).not.toContain("<!--");
    expect(result.stdout).not.toContain("::");
    expect(result.stderr).not.toContain("cli.command.start");
    expect(await fs.readdir(result.dir)).toEqual(Object.keys(BOARD).toSorted());
  });

  it("says what to do when KiCad is not there", async () => {
    const { stdout } = await run({});
    expect(stdout).toContain("KiCad was not found");
    expect(stdout).toContain("https://www.kicad.org/download/");
    expect(stdout).toContain("--kicad-cli");
  });

  it("says what to do in a folder without a project and opens nothing", async () => {
    const result = await run({}, { files: { "notes.txt": "x" } });
    expect(result.code).toBe(1);
    expect(result.stdout).toContain("No KiCad project was found in this folder");
    expect(result.stdout).toContain(".kicad_pro");
    expect(result.opened).toEqual([]);
  });

  it("writes the page to the given place and opens that one", async () => {
    const result = await run({ html: "out/board.html" });
    expect(result.opened).toEqual([path.join(result.dir, "out", "board.html")]);
  });

  it("uses the place from the configuration", async () => {
    const files = { ...BOARD, "boardreadyops.yml": "version: 1\nreport:\n  html: build/page.html\n" };
    const result = await run({}, { files });
    expect(result.opened).toEqual([path.join(result.dir, "build", "page.html")]);
  });

  it("names the file when no browser could be started", async () => {
    const result = await run({ html: "board.html" }, { opens: false });
    expect(result.stdout).toContain("Open this file in a browser");
    expect(result.stdout).toContain(path.join(result.dir, "board.html"));
  });

  it("does not draw the board with --no-open and says how to get the page", async () => {
    const result = await run({ open: false });
    expect(result.opened).toEqual([]);
    expect(result.stdout).toContain("--html");
  });

  it("writes the page without opening it with --no-open --html", async () => {
    const result = await run({ open: false, html: "board.html" });
    expect(result.opened).toEqual([]);
    await expect(fs.stat(path.join(result.dir, "board.html"))).resolves.toBeDefined();
  });

  it.each([
    ["in CI", { CI: "true" }],
    ["in a remote shell", { SSH_CONNECTION: "10.0.0.1 1 10.0.0.2 22" }],
  ])("never opens a browser %s", async (_name, env) => {
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    const result = await run({ html: "board.html" });
    expect(result.opened).toEqual([]);
    await expect(fs.stat(path.join(result.dir, "board.html"))).resolves.toBeDefined();
  });

  it("does not open a page for the check command or when only other reports are wanted", async () => {
    expect((await run({}, { command: "check" })).opened).toEqual([]);
    const other = await run({ json: "result.json" });
    expect(other.opened).toEqual([]);
    expect(other.stdout).toContain(path.join(other.dir, "result.json"));
  });

  it("keeps a report on standard output free of other text", async () => {
    const result = await run({ format: "json" });
    expect(() => JSON.parse(result.stdout)).not.toThrow();
    expect(result.opened).toEqual([]);
  });

  it.each([
    [{}, true],
    [{ color: "never" as const }, false],
  ])("uses colour only when it is wanted: %o", async (options, coloured) => {
    const { raw } = await run(options);
    expect(raw.includes("\u001b[")).toBe(coloured);
  });

  it("respects NO_COLOR", async () => {
    vi.stubEnv("NO_COLOR", "1");
    expect((await run({})).raw).not.toContain("\u001b[");
  });
});

describe("one command outside a terminal", () => {
  it("prints the Markdown report as before and opens nothing", async () => {
    const result = await run({}, { terminal: false });
    expect(result.opened).toEqual([]);
    expect(result.stdout).toContain("# BoardReadyOps Report");
    expect(result.stderr).toContain("cli.command.start");
    expect(result.raw).not.toContain("\u001b[");
  });

  it("writes the page that was asked for instead of the Markdown report", async () => {
    const result = await run({ html: true }, { terminal: false });
    expect(result.stdout).toBe("");
    await expect(fs.stat(path.join(result.dir, "boardreadyops.report.html"))).resolves.toBeDefined();
  });

  it("prints annotations only in GitHub Actions", async () => {
    expect((await run({}, { terminal: false })).stderr).not.toContain("::notice");
    vi.stubEnv("GITHUB_ACTIONS", "true");
    expect((await run({}, { terminal: false })).stderr).toContain("::notice");
    expect((await run({ annotations: false }, { terminal: false })).stderr).not.toContain("::notice");
  });

  it("says what to do when KiCad is required and missing", async () => {
    const result = await run({ requireKicad: true }, { terminal: false });
    expect(result.code).toBe(3);
    expect(result.stderr).toContain(t("cli.error.environment.kicadMissing", {}, "en"));
    expect(result.stderr).toContain("--kicad-cli");
  });
});
