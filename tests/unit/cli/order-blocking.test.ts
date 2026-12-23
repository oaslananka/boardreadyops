import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const { runOrderPackageMock } = vi.hoisted(() => ({
  runOrderPackageMock: vi.fn(async (_ctx?: unknown) => 0),
}));

vi.mock("../../../src/core/pipeline.js", () => ({
  canonicalRoot: async (p: string) => path.resolve(p),
  runPipeline: async () => ({
    summary: { failed: true },
    notChecked: [],
    findings: [
      {
        ruleId: "erc.unconnected-power",
        severity: "error",
        message: "Power pin not driven",
        resource: { path: "board.kicad_sch" },
      },
    ],
  }),
}));
vi.mock("../../../src/kicad/cli.js", () => ({
  detectKicadCli: async () => ({ found: true, path: "/fake/kicad-cli", version: "10.0.9" }),
}));
vi.mock("../../../src/kicad/pcb.js", () => ({
  parsePcb: vi.fn(async () => ({ layerNames: [], copperLayers: [], footprints: [] })),
}));
vi.mock("../../../src/kicad/schematic.js", () => ({
  readComponentPartNumbers: async () => new Map(),
}));
vi.mock("../../../src/release/order-package.js", () => ({
  runOrderPackage: (ctx: unknown) => runOrderPackageMock(ctx),
}));

import { orderCommand } from "../../../src/cli/commands/order.js";

async function makeProject() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "bro-cli-order-"));
  await fs.writeFile(path.join(root, "board.kicad_pcb"), "(kicad_pcb)", "utf8");
  await fs.writeFile(path.join(root, "board.kicad_sch"), "(kicad_sch)", "utf8");
  await fs.writeFile(
    path.join(root, "board.kicad_pro"),
    '(kicad_pro (version 20250114) (uuid "cccc") (schematic board.kicad_sch) (board board.kicad_pcb))',
    "utf8",
  );
  return root;
}

describe("order command blocking findings", () => {
  let tempRoot = "";
  afterEach(async () => {
    if (tempRoot) {
      await fs.rm(tempRoot, { recursive: true, force: true });
      tempRoot = "";
    }
    runOrderPackageMock.mockClear();
  });

  it("stops on blocking finding, names it, and does not create a ZIP", async () => {
    tempRoot = await makeProject();
    const out = path.join(tempRoot, "out.zip");
    const err: string[] = [];
    const streams = {
      stdout: process.stdout,
      stderr: {
        write: (s: string) => {
          err.push(s);
          return true;
        },
      },
    } as unknown as { stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream };
    const code = await orderCommand(tempRoot, { for: "jlcpcb", out }, streams);
    expect(code).toBe(1);
    expect(runOrderPackageMock).not.toHaveBeenCalled();
    expect(err.join("")).toContain("erc.unconnected-power");
    await expect(fs.stat(out)).rejects.toBeTruthy();
  });
});
