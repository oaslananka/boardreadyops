import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parsePcb } from "../../../src/kicad/pcb.js";
import { runOrderPackage } from "../../../src/release/order-package.js";
import type { OrderBoardFacts } from "../../../src/release/order-package-board.js";
import { countDrillHoles, placementFittedReferences } from "../../../src/release/order-package-compare.js";
import { orderProfile } from "../../../src/release/order-package-profiles.js";

function kicadCliPath(): string | undefined {
  const env = process.env.KICAD_CLI?.trim();
  if (env) return env;
  try {
    execFileSync("kicad-cli", ["--version"], { stdio: "ignore" });
    return "kicad-cli";
  } catch {
    return undefined;
  }
}

function hasStats(cliPath: string): boolean {
  try {
    execFileSync(cliPath, ["pcb", "export", "stats", "--help"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

const cli = kicadCliPath();
const canRun = Boolean(cli && hasStats(cli!));

async function makeProject(root: string): Promise<{ boardFile: string; schematicFile: string; sourceBoard: string }> {
  const srcDir = path.resolve("examples/golden-demo/fixed");
  const boardFile = path.join(root, "demo.kicad_pcb");
  const schematicFile = path.join(root, "demo.kicad_sch");
  const projectFile = path.join(root, "demo.kicad_pro");
  let board = await fs.readFile(path.join(srcDir, "demo.kicad_pcb"), "utf8");
  // Put R2 on the back side so the board has parts on both sides.
  board = board.replace(
    '(footprint "Resistor_SMD:R_0603" (layer "F.Cu") (at 10 5) (property "Reference" "R2"))',
    '(footprint "Resistor_SMD:R_0603" (layer "B.Cu") (at 10 5) (property "Reference" "R2"))',
  );
  await fs.writeFile(boardFile, board, "utf8");
  await fs.writeFile(schematicFile, await fs.readFile(path.join(srcDir, "demo.kicad_sch"), "utf8"));
  await fs.writeFile(projectFile, await fs.readFile(path.join(srcDir, "demo.kicad_pro"), "utf8"));
  return { boardFile, schematicFile, sourceBoard: boardFile };
}

async function collectFacts(cliPath: string, boardFile: string): Promise<OrderBoardFacts> {
  const board = await parsePcb(boardFile);
  // export stats
  const out = path.join(path.dirname(boardFile), "stats.json");
  execFileSync(cliPath, ["pcb", "export", "stats", "--format", "json", "--units", "mm", "--output", out, boardFile]);
  const json = JSON.parse(await fs.readFile(out, "utf8")) as {
    board?: { width?: string; height?: string; board_thickness?: string };
    components?: { tht?: { total?: number }; smd?: { total?: number }; unspecified?: { total?: number } };
    drill_holes?: Array<{ count?: number; plated?: boolean; start_layer?: string; stop_layer?: string }>;
  };
  const { requiredOrderGerberLayers } = await import("../../../src/release/order-package-board.js");
  return {
    layerNames: board.layerNames,
    copperLayers: board.copperLayers,
    requiredGerberLayers: requiredOrderGerberLayers(board.layerNames),
    revision: board.revision,
    width: json.board?.width ?? undefined,
    height: json.board?.height ?? undefined,
    thickness: json.board?.board_thickness ?? undefined,
    componentCounts: {
      tht: json.components?.tht?.total ?? 0,
      smd: json.components?.smd?.total ?? 0,
      unspecified: json.components?.unspecified?.total ?? 0,
    },
    drillHoles: (json.drill_holes ?? []).map((h) => ({
      count: h.count ?? 0,
      plated: h.plated ?? false,
      ...(h.start_layer ? { startLayer: h.start_layer } : {}),
      ...(h.stop_layer ? { stopLayer: h.stop_layer } : {}),
    })),
    footprints: board.footprints,
  };
}

describe.skipIf(!canRun)("order package real kicad-cli", () => {
  it("creates packages for jlcpcb/pcbway/generic and compares holes and placements with board", async () => {
    const cliPath = cli!;
    for (const profileId of ["jlcpcb", "pcbway", "generic"] as const) {
      const root = await fs.mkdtemp(path.join(os.tmpdir(), `bro-real-${profileId}-`));
      const { boardFile, schematicFile } = await makeProject(root);
      const facts = await collectFacts(cliPath, boardFile);
      const out = path.join(root, `${profileId}.zip`);
      const streams = { stdout: process.stdout, stderr: process.stderr };
      const code = await runOrderPackage({
        root,
        profile: orderProfile(profileId)!,
        boardFile,
        schematicFile,
        facts,
        partNumbers: new Map([["R1", "C12345"]]),
        cliPath,
        out,
        streams,
      });
      expect(code).toBe(0);
      const zip = await fs.readFile(out);
      // extract by simple central dir read
      const entries = await unzipEntries(zip);
      const names = entries.map((e) => e.name);

      // placement must contain every fitted footprint reference
      const posEntry =
        entries.find((e) => e.name === "positions.csv") ?? entries.find((e) => e.name.endsWith("positions.csv"));
      expect(posEntry).toBeDefined();
      const posText = posEntry?.data.toString("utf8");
      const fitted = placementFittedReferences(facts);
      for (const ref of fitted) {
        expect(posText).toContain(ref);
      }

      // drill hole counts must match board stats
      for (const group of facts.drillHoles) {
        const expected = group.count ?? 0;
        const drillName = group.plated
          ? names.find((n) => /-PTH\.drl$/i.test(n))
          : names.find((n) => /-NPTH\.drl$/i.test(n));
        if (expected <= 0) continue;
        expect(drillName).toBeDefined();
        const drill = entries.find((e) => e.name === drillName)!.data.toString("utf8");
        expect(countDrillHoles(drill)).toBe(expected);
      }

      // BOM contains fitted refs
      const bom = entries.find((e) => e.name === "bom.csv")!;
      expect(bom).toBeDefined();
      const bomText = bom.data.toString("utf8");
      expect(bomText).toContain("R1");
      expect(bomText).toContain("R2");
      expect(bomText).toContain("C1");
    }
  }, 120000);
});

async function unzipEntries(zip: Buffer): Promise<Array<{ name: string; data: Buffer }>> {
  const entries: Array<{ name: string; data: Buffer }> = [];
  let eocd = zip.length - 22;
  while (eocd > 0 && zip.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  const centralStart = zip.readUInt32LE(eocd + 16);
  const centralSize = zip.readUInt32LE(eocd + 12);
  let p = centralStart;
  const end = centralStart + centralSize;
  while (p < end) {
    const nameLen = zip.readUInt16LE(p + 28);
    const extraLen = zip.readUInt16LE(p + 30);
    const commentLen = zip.readUInt16LE(p + 32);
    const dataLen = zip.readUInt32LE(p + 24);
    const localHeaderOffset = zip.readUInt32LE(p + 42);
    const name = zip.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    const localNameLen = zip.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zip.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    entries.push({ name, data: zip.subarray(dataStart, dataStart + dataLen) });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}
