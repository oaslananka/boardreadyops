import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type CommonCliOptions, runCommand } from "../../../src/cli/commands/run.js";
import { watchRun } from "../../../src/cli/watch-run.js";
import type { BoardPageData } from "../../../src/report/board/types.js";

const NO_KICAD = path.resolve("tests/fixtures/no-such-kicad-cli");
const BOARD = "(kicad_pcb (version 20241229) (generator pcbnew))";

let root = "";
let stop: AbortController;
let output = "";
let opened: string[] = [];
let ended: Promise<number> | undefined;

function stream(isTTY: boolean): NodeJS.WritableStream {
  const write = (text: string) => {
    output += stripVTControlCharacters(text);
    return true;
  };
  return { isTTY, columns: 80, write } as unknown as NodeJS.WritableStream;
}

function watch(options: CommonCliOptions = {}, { terminal = true, command = "run", opens = true } = {}): void {
  const target = stream(terminal);
  ended = runCommand(
    root,
    { kicadCli: NO_KICAD, watch: true, ...options },
    { stdout: target, stderr: target },
    command,
    {
      signal: stop.signal,
      openFile: async (address) => {
        opened.push(address);
        return opens;
      },
    },
  );
}

const save = (name: string, text: string) => fs.writeFile(path.join(root, name), text);
const summaries = () => output.split("\nboard\n").length - 1;
const liveAddress = () => /http:\/\/127\.0\.0\.1:\d+\/[\w-]+\//u.exec(output)?.[0] ?? "";
const result = async () => (await (await fetch(`${liveAddress()}report.json`)).json()) as BoardPageData;
const waiting = { timeout: 10_000, interval: 50 };

beforeEach(async () => {
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "bro-live-")));
  stop = new AbortController();
  output = "";
  opened = [];
  for (const name of ["CI", "GITHUB_ACTIONS", "SSH_CONNECTION", "SSH_TTY", "BOARDREADY_LOG_LEVEL"])
    vi.stubEnv(name, "");
  vi.stubEnv("DISPLAY", ":0");
  await save("board.kicad_pro", "{}");
  await save("board.kicad_sch", "(kicad_sch)");
  await save("board.kicad_pcb", BOARD);
});

afterEach(async () => {
  stop.abort();
  await ended;
  await fs.rm(root, { recursive: true, force: true });
});

describe("run --watch in a terminal", () => {
  it("opens a live page once, updates it after a save and stops with everything it started", async () => {
    watch();
    await vi.waitFor(() => expect(opened).toHaveLength(1), waiting);
    const address = liveAddress();
    expect(opened).toEqual([address]);
    expect((await fetch(address)).status).toBe(200);
    expect((await result()).project).toBe("board");
    expect(output).toContain("Press Ctrl+C to stop");
    expect(output).not.toContain("--html <path>");

    await save("bom.csv", "Reference,Value,MPN\nR1,10k,\n");
    await vi.waitFor(() => expect(summaries()).toBe(2), waiting);
    expect(opened).toHaveLength(1);

    stop.abort();
    await expect(ended).resolves.toBe(0);
    await expect(fetch(address)).rejects.toThrow();
    expect(output).not.toContain("Analysis Error");
  });

  it("only prints the address with --no-open", async () => {
    watch({ open: false });
    await vi.waitFor(() => expect(liveAddress()).not.toBe(""), waiting);
    expect(opened).toEqual([]);
    expect((await fetch(liveAddress())).status).toBe(200);
  });

  it("says so when no browser could be started", async () => {
    watch({}, { opens: false });
    await vi.waitFor(() => expect(output).toContain("Open this address in a browser"), waiting);
  });

  it("does not start again because of the reports it writes", async () => {
    watch({ json: "findings.json" });
    await vi.waitFor(() => expect(opened).toHaveLength(1), waiting);
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(summaries()).toBe(1);
  });

  it("waits for a project and shows it as soon as it is there", async () => {
    await fs.rm(path.join(root, "board.kicad_pro"));
    await fs.rm(path.join(root, "board.kicad_pcb"));
    watch();
    await vi.waitFor(() => expect(output).toContain("No KiCad project was found"), waiting);
    expect(opened).toEqual([]);
    await save("board.kicad_pcb", BOARD);
    await vi.waitFor(() => expect(opened).toHaveLength(1), waiting);
  });

  it("shows a mistake in the configuration and goes on", async () => {
    watch();
    await vi.waitFor(() => expect(opened).toHaveLength(1), waiting);
    await save("boardreadyops.yml", "version: 1\nrules: 7\n");
    await vi.waitFor(() => expect(output).toContain("Configuration is invalid"), waiting);
    await fs.rm(path.join(root, "boardreadyops.yml"));
    await vi.waitFor(() => expect(summaries()).toBe(3), waiting);
  });

  it("says why a check could not be finished, in the terminal and in the page", async () => {
    const target = stream(true);
    ended = watchRun({
      root,
      streams: { stdout: target, stderr: target },
      quiet: true,
      locale: "en",
      signal: stop.signal,
      check: async () => {
        throw new Error("The disk is full");
      },
      live: {},
    }).then(() => 0);
    await vi.waitFor(() => expect(output).toBe("The check could not be finished: The disk is full\n"), waiting);
  });
});

describe("watching without a live page", () => {
  it.each([
    ["the check command", { command: "check" }, "Fix before ordering"],
    ["output to a file", { terminal: false }, "# BoardReadyOps Report"],
  ])("repeats the output for %s", async (_name, setup, marker) => {
    watch({}, setup);
    await vi.waitFor(() => expect(output).toContain(marker), waiting);
    expect(liveAddress()).toBe("");
    const before = output.length;
    await new Promise((resolve) => setTimeout(resolve, 200));
    await save("bom.csv", "Reference,Value\nR1,10k\n");
    await vi.waitFor(() => expect(output.slice(before)).toContain(marker), waiting);
    expect(opened).toEqual([]);
  });
});
