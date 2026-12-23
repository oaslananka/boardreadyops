import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/core/pipeline.js", () => ({
  canonicalRoot: async (p: string) => path.resolve(p),
  runPipeline: async () => ({ summary: { failed: false }, notChecked: [], findings: [] }),
}));
vi.mock("../../../src/kicad/cli.js", () => ({
  detectKicadCli: async () => ({ found: true, path: "/fake/kicad-cli", version: "9.0.1" }),
}));
vi.mock("../../../src/kicad/pcb.js", () => ({
  parsePcb: vi.fn(async () => ({ layerNames: [], copperLayers: [], footprints: [] })),
}));
vi.mock("../../../src/kicad/schematic.js", () => ({ readComponentPartNumbers: async () => new Map() }));
vi.mock("../../../src/util/process.js", () => ({
  runProcess: async () => ({ code: 2, stdout: "", stderr: "Unknown command: stats" }),
}));

import { orderCommand } from "../../../src/cli/commands/order.js";

describe("order command stats requirement", () => {
  let tempRoot = "";
  afterEach(async () => {
    if (tempRoot) {
      await fs.rm(tempRoot, { recursive: true, force: true });
      tempRoot = "";
    }
  });

  it("exits 3 when pcb export stats is not available", async () => {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "bro-cli-order-"));
    await fs.writeFile(path.join(tempRoot, "board.kicad_pcb"), "(kicad_pcb)", "utf8");
    await fs.writeFile(path.join(tempRoot, "board.kicad_sch"), "(kicad_sch)", "utf8");
    await fs.writeFile(
      path.join(tempRoot, "board.kicad_pro"),
      '(kicad_pro (version 20250114) (uuid "cccc") (schematic board.kicad_sch) (board board.kicad_pcb))',
      "utf8",
    );
    const streams = { stdout: process.stdout, stderr: process.stderr } as unknown as {
      stdout: NodeJS.WritableStream;
      stderr: NodeJS.WritableStream;
    };
    const code = await orderCommand(tempRoot, { for: "jlcpcb" }, streams);
    expect(code).toBe(3);
  });
});
