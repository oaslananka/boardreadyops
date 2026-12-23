import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { orderCommand } from "../../../src/cli/commands/order.js";

vi.mock("../../../src/core/pipeline.js", () => ({
  canonicalRoot: async (p: string) => path.resolve(p),
  runPipeline: async () => ({
    summary: { failed: false },
    notChecked: [],
    findings: [],
  }),
}));
vi.mock("../../../src/kicad/cli.js", () => ({
  detectKicadCli: async () => ({ found: true, path: "/fake/kicad-cli", version: "10.0.9" }),
}));
vi.mock("../../../src/kicad/pcb.js", () => ({
  parsePcb: vi.fn(),
}));
vi.mock("../../../src/kicad/schematic.js", () => ({
  readComponentPartNumbers: async () => new Map(),
}));

import { parsePcb } from "../../../src/kicad/pcb.js";

const mockParsePcb = vi.mocked(parsePcb);

const STREAMS: { stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream } = {
  stdout: process.stdout,
  stderr: process.stderr,
};

async function makeProject(boardText = "(kicad_pcb)") {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "bro-cli-order-"));
  await fs.writeFile(path.join(root, "board.kicad_pcb"), boardText, "utf8");
  await fs.writeFile(path.join(root, "board.kicad_sch"), "(kicad_sch)", "utf8");
  await fs.writeFile(
    path.join(root, "board.kicad_pro"),
    '(kicad_pro (version 20250114) (uuid "cccc") (schematic board.kicad_sch) (board board.kicad_pcb))',
    "utf8",
  );
  return root;
}

describe("order command CLI validation", () => {
  let tempRoot: string;
  afterEach(async () => {
    if (tempRoot) {
      await fs.rm(tempRoot, { recursive: true, force: true });
      tempRoot = "";
    }
    vi.resetAllMocks();
  });

  it("refuses --out that is an existing folder and leaves the folder intact", async () => {
    tempRoot = await makeProject();
    const folder = path.join(tempRoot, "docs");
    await fs.mkdir(folder, { recursive: true });
    const marker = path.join(folder, "keep-me.txt");
    await fs.writeFile(marker, "keep", "utf8");
    const code = await orderCommand(tempRoot, { for: "jlcpcb", out: folder }, STREAMS);
    expect(code).toBe(2);
    expect(await fs.readFile(marker, "utf8")).toBe("keep");
  });

  it("requires --for and exits 2", async () => {
    tempRoot = await makeProject();
    const code = await orderCommand(tempRoot, {}, STREAMS);
    expect(code).toBe(2);
  });

  it("rejects an unknown profile and exits 2", async () => {
    tempRoot = await makeProject();
    const code = await orderCommand(tempRoot, { for: "nosuchprofile" }, STREAMS);
    expect(code).toBe(2);
  });

  it("exits 1 when the board cannot be read, naming the reason", async () => {
    tempRoot = await makeProject();
    mockParsePcb.mockRejectedValueOnce(new Error("cannot parse the board"));
    const code = await orderCommand(tempRoot, { for: "jlcpcb" }, STREAMS);
    expect(code).toBe(1);
  });

  it("exits 2 when two projects exist without --project", async () => {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "bro-cli-order-"));
    for (const name of ["a", "b"]) {
      await fs.writeFile(path.join(tempRoot, `${name}.kicad_pcb`), "(kicad_pcb)", "utf8");
      await fs.writeFile(path.join(tempRoot, `${name}.kicad_sch`), "(kicad_sch)", "utf8");
      await fs.writeFile(path.join(tempRoot, `${name}.kicad_pro`), `(kicad_pro (version 20250114))`, "utf8");
    }
    const code = await orderCommand(tempRoot, { for: "jlcpcb" }, STREAMS);
    expect(code).toBe(2);
  });
});
