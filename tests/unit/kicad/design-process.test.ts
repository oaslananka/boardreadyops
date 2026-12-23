import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { runOnDesign } from "../../../src/kicad/design-process.js";

/** Stands in for kicad-cli: writes a file after a while and then works on. The file, when, its age and for how long are arguments. */
const WRITER = `
const fs = require("fs");
const [file, after, ahead, work] = process.argv.slice(1);
setTimeout(() => {
  fs.writeFileSync(file, "view");
  const time = new Date(Date.now() + Number(ahead));
  if (Number(ahead) > 0) fs.utimesSync(file, time, time);
}, Number(after));
setTimeout(() => {}, Number(work));
`;
const MINUTE = 60_000;

function writer(file: string, { after = 0, ahead = 0, work = 0 } = {}): string[] {
  return ["-e", WRITER, file, String(after), String(ahead), String(work)];
}

async function design() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "bro-design-"));
  onTestFinished(() => fs.rm(dir, { recursive: true, force: true }));
  const lock = path.join(dir, "~board.kicad_pro.lck");
  const exists = () =>
    fs.access(lock).then(
      () => true,
      () => false,
    );
  return { file: path.join(dir, "board.kicad_pcb"), lock, exists };
}

describe("KiCad commands on a design", () => {
  it("removes the lock of a command that was ended early", async () => {
    const { file, lock, exists } = await design();
    const stop = new AbortController();
    const run = runOnDesign(file, process.execPath, writer(lock, { work: MINUTE }), { signal: stop.signal });
    const ended = expect(run).rejects.toThrow();
    await vi.waitFor(async () => expect(await exists()).toBe(true), { timeout: 5000 });
    stop.abort();
    await ended;
    expect(await exists()).toBe(false);
  });

  it("removes the lock of a command that took too long", async () => {
    const { file, lock, exists } = await design();
    const result = await runOnDesign(file, process.execPath, writer(lock, { work: MINUTE }), { timeoutMs: 1500 });
    expect(result.timedOut).toBe(true);
    expect(await exists()).toBe(false);
  });

  it("keeps the lock of an open KiCad, from before the command or from later on", async () => {
    const early = await design();
    await fs.writeFile(early.lock, "lock");
    await runOnDesign(early.file, process.execPath, ["-e", "setTimeout(() => {}, 30000)"], { timeoutMs: 300 });
    expect(await early.exists()).toBe(true);

    const late = await design();
    await runOnDesign(late.file, process.execPath, writer(late.lock, { ahead: MINUTE, work: MINUTE }), {
      timeoutMs: 1500,
    });
    expect(await late.exists()).toBe(true);
  });

  describe("view state that kicad-cli writes next to the design", () => {
    it("is gone after the last of several commands", async () => {
      const { file } = await design();
      const view = file.replace(/pcb$/u, "prl");
      const early = runOnDesign(file, process.execPath, writer(view));
      const late = runOnDesign(file, process.execPath, writer(view, { after: 900 }));
      await Promise.all([early, late]);
      await expect(fs.access(view)).rejects.toThrow();
    });

    it("stays when it was there before, when KiCad has the project open or when it is newer", async () => {
      const before = await design();
      const own = before.file.replace(/pcb$/u, "prl");
      await fs.writeFile(own, "mine");
      await runOnDesign(before.file, process.execPath, ["-e", ""]);
      expect(await fs.readFile(own, "utf8")).toBe("mine");

      const open = await design();
      const shown = open.file.replace(/pcb$/u, "prl");
      await fs.writeFile(open.lock, "lock");
      await runOnDesign(open.file, process.execPath, writer(shown));
      expect(await fs.readFile(shown, "utf8")).toBe("view");

      const later = await design();
      const newer = later.file.replace(/pcb$/u, "prl");
      await runOnDesign(later.file, process.execPath, writer(newer, { ahead: MINUTE }));
      expect(await fs.readFile(newer, "utf8")).toBe("view");
    });
  });

  it("returns the result of a command that ends by itself", async () => {
    const { file } = await design();
    const result = await runOnDesign(file, process.execPath, ["-e", "console.log(1)"]);
    expect([result.code, result.stdout.trim()]).toEqual([0, "1"]);
  });
});
