import type { WatchListener } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { followProject, isDesignFile } from "../../../src/cli/project-watch.js";

describe("files that start a new check", () => {
  it.each([
    "board.kicad_pcb",
    "sheets/power.kicad_sch",
    "board.kicad_pro",
    "board.kicad_dru",
    "fp-lib-table",
    "sym-lib-table",
    "boardreadyops.yml",
    "bom\\board.csv",
    "pins.json",
  ])("%s", (file) => {
    expect(isDesignFile(file)).toBe(true);
  });

  it.each([
    "board.kicad_prl",
    "~board.kicad_pcb.lck",
    "_autosave-board.kicad_pcb",
    "notes.txt",
    "node_modules/a/package.json",
    "sub/node_modules/a/package.json",
    ".git/x.json",
    "sub/.history/board.kicad_pcb",
    "build/report.json",
    "dist\\report.json",
    "coverage/x.json",
  ])("not %s", (file) => {
    expect(isDesignFile(file)).toBe(false);
  });
});

describe("following a project", () => {
  let root = "";
  let stop: AbortController;
  let runs: AbortSignal[] = [];
  let finish: (() => void)[] = [];
  let errors: unknown[] = [];
  let following: Promise<void> | undefined;

  const save = (name: string, text: string) => fs.writeFile(path.join(root, name), text);
  const pause = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

  beforeEach(async () => {
    root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "bro-watch-")));
    stop = new AbortController();
    runs = [];
    finish = [];
    errors = [];
    await save("board.kicad_pcb", "one");
  });

  afterEach(async () => {
    stop.abort();
    for (const end of finish) end();
    await following;
    await fs.rm(root, { recursive: true, force: true });
  });

  function follow(
    run?: (signal: AbortSignal) => Promise<void>,
    ownFiles: string[] = [],
    watch?: Parameters<typeof followProject>[0]["watch"],
  ): void {
    following = followProject({
      ...(watch ? { watch } : {}),
      root,
      signal: stop.signal,
      quietMs: 60,
      isOwnFile: (file) => ownFiles.includes(file),
      onError: (error) => errors.push(error),
      run: (signal) => {
        runs.push(signal);
        if (run) return run(signal);
        return new Promise((resolve, reject) => {
          finish.push(resolve);
          signal.addEventListener("abort", () => reject(signal.reason));
        });
      },
    });
  }

  it("starts one run for several quick saves and ends the run they made old", async () => {
    let tell: WatchListener<string> = () => undefined;
    follow(undefined, [], (_folder, _options, listener) => {
      tell = listener;
      return { close: vi.fn() };
    });
    await vi.waitFor(() => expect(runs).toHaveLength(1));
    await save("board.kicad_pcb", "two");
    await save("board.kicad_pro", "two");
    await save("board.kicad_pcb", "three");
    // Model a notification burst explicitly instead of assuming three asynchronous
    // writes finish within the 60ms quiet window on a contended CI runner.
    tell("change", "board.kicad_pcb");
    tell("rename", "board.kicad_pro");
    tell("change", "board.kicad_pcb");
    await vi.waitFor(() => expect(runs).toHaveLength(2));
    expect(runs[0]?.aborted).toBe(true);
    expect(runs[1]?.aborted).toBe(false);
    await pause(250);
    expect(runs).toHaveLength(2);
    expect(errors).toEqual([]);
  });

  it("ignores its own reports, other files and saves without a change", async () => {
    const report = path.join(root, "findings.json");
    follow(async () => undefined, [report]);
    await vi.waitFor(() => expect(runs).toHaveLength(1));
    await pause(100);
    await save("board.kicad_pcb", "two");
    await vi.waitFor(() => expect(runs).toHaveLength(2));
    await save("board.kicad_pcb", "two");
    await save("findings.json", "{}");
    await save("notes.txt", "x");
    await pause(300);
    expect(runs).toHaveLength(2);
  });

  it("does not take a save from before the first run for a new one", async () => {
    // macOS also reports what happened shortly before the watching began.
    let tell: WatchListener<string> = () => undefined;
    const closed = vi.fn();
    follow(
      async () => undefined,
      [],
      (_folder, _options, listener) => {
        tell = listener;
        return { close: closed };
      },
    );
    await vi.waitFor(() => expect(runs).toHaveLength(1));
    tell("rename", "board.kicad_pcb");
    await pause(200);
    expect(runs).toHaveLength(1);
    await save("board.kicad_pcb", "two");
    tell("change", "board.kicad_pcb");
    await vi.waitFor(() => expect(runs).toHaveLength(2));
    stop.abort();
    await following;
    expect(closed).toHaveBeenCalledOnce();
  });

  it("goes on after a failed run and reports it", async () => {
    let first = true;
    follow(async () => {
      if (first) {
        first = false;
        throw new Error("broken");
      }
    });
    await vi.waitFor(() => expect(errors).toHaveLength(1));
    await pause(100);
    await save("board.kicad_pcb", "two");
    await vi.waitFor(() => expect(runs).toHaveLength(2));
    expect(errors).toEqual([new Error("broken")]);
  });

  it("ends the current run and itself when it is stopped", async () => {
    follow();
    await vi.waitFor(() => expect(runs).toHaveLength(1));
    stop.abort();
    await following;
    expect(runs[0]?.aborted).toBe(true);
    expect(errors).toEqual([]);
    await save("board.kicad_pcb", "two");
    await pause(200);
    expect(runs).toHaveLength(1);
  });
});
