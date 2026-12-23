import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { runOnDesign } from "../../../src/kicad/design-process.js";

async function design() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "bro-design-"));
  onTestFinished(() => fs.rm(dir, { recursive: true, force: true }));
  const lock = path.join(dir, "~board.kicad_pro.lck");
  const exists = () =>
    fs.access(lock).then(
      () => true,
      () => false,
    );
  /** Writes a lock like KiCad after a while, and then works until it is ended. */
  const command = (after: number) =>
    `setTimeout(() => require("fs").writeFileSync(${JSON.stringify(lock)}, "lock"), ${after}); setTimeout(() => {}, 30000);`;
  return { file: path.join(dir, "board.kicad_pcb"), lock, exists, command };
}

describe("KiCad commands on a design", () => {
  it("removes the lock of a command that was ended early", async () => {
    const { file, exists, command } = await design();
    const stop = new AbortController();
    const run = runOnDesign(file, process.execPath, ["-e", command(0)], { signal: stop.signal });
    const ended = expect(run).rejects.toThrow();
    await vi.waitFor(async () => expect(await exists()).toBe(true), { timeout: 5000 });
    stop.abort();
    await ended;
    expect(await exists()).toBe(false);
  });

  it("removes the lock of a command that took too long", async () => {
    const { file, exists, command } = await design();
    const result = await runOnDesign(file, process.execPath, ["-e", command(0)], { timeoutMs: 1500 });
    expect(result.timedOut).toBe(true);
    expect(await exists()).toBe(false);
  });

  it("keeps the lock of an open KiCad, from before the command or from later on", async () => {
    const early = await design();
    await fs.writeFile(early.lock, "lock");
    await runOnDesign(early.file, process.execPath, ["-e", "setTimeout(() => {}, 30000)"], { timeoutMs: 300 });
    expect(await early.exists()).toBe(true);

    const late = await design();
    const later = new Date(Date.now() + 60_000);
    const command = `const fs = require("fs"); const f = ${JSON.stringify(late.lock)}; fs.writeFileSync(f, "lock"); const t = new Date(${later.getTime()}); fs.utimesSync(f, t, t); setTimeout(() => {}, 30000);`;
    await runOnDesign(late.file, process.execPath, ["-e", command], { timeoutMs: 1500 });
    expect(await late.exists()).toBe(true);
  });

  describe("view state that kicad-cli writes next to the design", () => {
    const writes = (file: string, after: number, more = "") =>
      `setTimeout(() => { const fs = require("fs"); const f = ${JSON.stringify(file)}; fs.writeFileSync(f, "view"); ${more} }, ${after});`;

    it("is gone after the last of several commands", async () => {
      const { file } = await design();
      const view = file.replace(/pcb$/u, "prl");
      const early = runOnDesign(file, process.execPath, ["-e", writes(view, 0)]);
      const late = runOnDesign(file, process.execPath, ["-e", writes(view, 900)]);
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
      await runOnDesign(open.file, process.execPath, ["-e", writes(shown, 0)]);
      expect(await fs.readFile(shown, "utf8")).toBe("view");

      const later = await design();
      const newer = later.file.replace(/pcb$/u, "prl");
      const future = "const t = new Date(Date.now() + 60000); fs.utimesSync(f, t, t);";
      await runOnDesign(later.file, process.execPath, ["-e", writes(newer, 0, future)]);
      expect(await fs.readFile(newer, "utf8")).toBe("view");
    });
  });

  it("returns the result of a command that ends by itself", async () => {
    const { file } = await design();
    const result = await runOnDesign(file, process.execPath, ["-e", "console.log(1)"]);
    expect([result.code, result.stdout.trim()]).toEqual([0, "1"]);
  });
});
