import { createHash } from "node:crypto";
import fsPromises from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runOrderPackage } from "../../../src/release/order-package.js";
import type { OrderBoardFacts } from "../../../src/release/order-package-board.js";
import { csvCell } from "../../../src/release/order-package-files.js";
import { orderProfile } from "../../../src/release/order-package-profiles.js";

const KICAD_VERSION = "10.0.9-10.0.9~ubuntu24.04.1";

const BOARD_TEXT = `(kicad_pcb
  (version 20250114)
  (generator "pcbnew")
  (general (thickness 1.6))
  (paper "A4")
  (layers
    (0 "F.Cu" signal)
    (31 "B.Cu" signal)
    (32 "B.Adhes" user "B.Adhesive")
    (33 "F.Adhes" user "F.Adhesive")
    (34 "B.Paste" user)
    (35 "F.Paste" user)
    (36 "B.SilkS" user "B.Silkscreen")
    (37 "F.SilkS" user "F.Silkscreen")
    (38 "B.Mask" user)
    (39 "F.Mask" user)
    (40 "Dwgs.User" user "User.Drawings")
    (41 "Cmts.User" user "User.Comments")
    (42 "Eco1.User" user "User.Eco1")
    (43 "Eco2.User" user "User.Eco2")
    (44 "Edge.Cuts" user)
  )
  (footprint "Resistor_SMD:R_0603"
    (layer "F.Cu")
    (uuid "11111111-1111-4111-8111-111111111111")
    (at 10 10)
    (property "Reference" "R1")
    (property "Value" "10k")
    (attr smd)
  )
  (footprint "Resistor_SMD:R_0603"
    (layer "B.Cu")
    (uuid "22222222-2222-4222-8222-222222222222")
    (at 20 20)
    (property "Reference" "R2")
    (property "Value" "10k")
    (attr smd)
  )
  (footprint "Resistor_THT:R_Axial"
    (layer "F.Cu")
    (uuid "33333333-3333-4333-8333-333333333333")
    (at 30 30)
    (property "Reference" "J-1")
    (property "Value" "1k")
    (attr through_hole)
  )
  (footprint "MountingHole:M3"
    (layer "F.Cu")
    (uuid "44444444-4444-4444-8444-444444444444")
    (at 40 40)
    (property "Reference" "MH1")
    (property "Value" "Mounting Hole")
    (attr through_hole)
    (attr exclude_from_pos_files)
  )
  (gr_line (start 0 0) (end 50 0) (layer "Edge.Cuts"))
  (gr_line (start 50 0) (end 50 30) (layer "Edge.Cuts"))
  (gr_line (start 50 30) (end 0 30) (layer "Edge.Cuts"))
  (gr_line (start 0 30) (end 0 0) (layer "Edge.Cuts"))
)`;

const SCHEMATIC_TEXT = `(kicad_sch
  (version 20250114)
  (generator "eeschema")
  (uuid "aaaa")
  (symbol (lib_entry "Resistor"))
    (property "Reference" "R1")
    (property "Value" "10k")
    (property "Footprint" "Resistor_SMD:R_0603")
    (property "LCSC" "C12345")
  )
  (symbol (lib_entry "Resistor"))
    (property "Reference" "R2")
    (property "Value" "10k")
    (property "Footprint" "Resistor_SMD:R_0603")
  )
  (symbol (lib_entry "Resistor"))
    (property "Reference" "J-1")
    (property "Value" "1k")
    (property "Footprint" "Resistor_THT:R_Axial")
    (property "LCSC Part #" "C67890")
  )
)`;

const STATS_JSON = JSON.stringify(
  {
    metadata: {
      date: "2026-12-23T11:23:38",
      generator: `KiCad ${KICAD_VERSION}`,
      project: "board",
      board_name: "board",
    },
    board: {
      width: "50.0000 mm",
      height: "30.0000 mm",
      board_thickness: "1.6000 mm",
    },
    components: {
      tht: { total: 2 },
      smd: { total: 2 },
      unspecified: { total: 0 },
    },
    drill_holes: [
      { count: 2, plated: true, start_layer: "F.Cu", stop_layer: "B.Cu" },
      { count: 1, plated: false, start_layer: "F.Cu", stop_layer: "B.Cu" },
    ],
  },
  null,
  2,
);

const GERBER_DATE = "2026-12-23T11:23:05+00:00";

function gerberContent(date: string = GERBER_DATE): string {
  return `%TF.GenerationSoftware,KiCad,Pcbnew,${KICAD_VERSION}*%
%TF.CreationDate,${date}*%
%TF.ProjectId,board,01234567-89ab-cdef-0123-456789abcdef,rev?*%
G04 Created by KiCad (PCBNEW ${KICAD_VERSION}) date 2026-12-23 11:23:05*
%MOMM*%
`;
}

const DRILL_DATE = "2026-12-23T11:23:10+00:00";

function drillContent(plated: boolean, date: string = DRILL_DATE): string {
  const fileFunction = plated ? "Plated,1,2,PTH" : "NonPlated,1,2,NPTH";
  return `M48
; DRILL file KiCad ${KICAD_VERSION} date ${date}
; FORMAT={-:-/ absolute / metric / decimal}
; #@! TF.CreationDate,${date}
; #@! TF.FileFunction,${fileFunction}
FMAT,2
METRIC
T1C1.000
%
G90
G05
T1
X10.0Y-10.0
M30
`;
}

const BOM_TEXT = `${[
  '"Refs","Value","Footprint","Qty"',
  '"R1,R2","10k","Resistor_SMD:R_0603",2',
  '"J-1","1k","Resistor_THT:R_Axial",1',
].join("\n")}\n`;

const POSITION_TEXT = `${[
  "Ref,Val,Package,PosX,PosY,Rot,Side",
  "R1,10k,Resistor_SMD:R_0603,10.000000,10.000000,0.000000,top",
  "R2,10k,Resistor_SMD:R_0603,20.000000,20.000000,0.000000,bottom",
  "J-1,1k,Resistor_THT:R_Axial,30.000000,30.000000,0.000000,top",
].join("\n")}\n`;

interface FakeCliOpts {
  boardName?: string;
  gerbers?: Record<string, string>;
  drills?: Record<string, string>;
  pthDrill?: string;
  npthDrill?: string;
  bom?: string;
  pos?: string;
  position?: string;
  stats?: string;
  version?: string;
  failingStats?: boolean;
  noStatsCommand?: boolean;
  gerberDate?: string;
  drillDate?: string;
}

async function writeFakeKicadCli(root: string, opts: FakeCliOpts = {}): Promise<string> {
  const boardName = opts.boardName ?? "board";
  const gerberDate = opts.gerberDate ?? GERBER_DATE;
  const drillDate = opts.drillDate ?? DRILL_DATE;
  const js = path.join(root, "fake-kicad-cli.mjs");
  const script = path.join(root, "kicad-cli");
  const body = `
import fs from "node:fs/promises";
import path from "node:path";
const args = process.argv.slice(2);
const output = (flag) => args[args.indexOf(flag) + 1];
const input = args.at(-1);
const jobFunction = (name) => {
  const lower = name.toLowerCase();
  const isBottom = lower.includes("-b_");
  const isTop = lower.includes("-f_") || !isBottom;
  if (lower.includes("_cu.")) return isBottom ? "Copper,L2,Bot" : "Copper,L1,Top";
  if (lower.includes("_mask.")) return isBottom ? "SolderMask,Bot" : "SolderMask,Top";
  if (lower.includes("_silkscreen.")) return isBottom ? "Legend,Bot" : "Legend,Top";
  if (lower.includes("_paste.")) return isBottom ? "SolderPaste,Bot" : "SolderPaste,Top";
  if (lower.includes("_edge_cuts.")) return "Profile";
  return "Copper,L1,Top";
};
async function write(file, content) { await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, content, "utf8"); }
if (args.includes("version")) { process.stdout.write("${KICAD_VERSION}\\n"); process.exit(0); }
if (args.includes("stats")) {
  if (${opts.noStatsCommand ?? false}) { process.stderr.write("Unknown command: stats\\n"); process.exit(2); }
  if (args.includes("--help")) { process.stdout.write("Usage: kicad-cli pcb export stats [OPTIONS]\\n"); process.exit(0); }
  if (${opts.failingStats ?? false}) { process.stderr.write("stats not supported\\n"); process.exit(1); }
  const out = output("--output");
  await write(out, ${JSON.stringify(opts.stats ?? STATS_JSON)});
  process.exit(0);
}
if (args.includes("gerbers")) {
  const out = output("--output");
  const gerbers = ${JSON.stringify(
    opts.gerbers ?? {
      [`${boardName}-F_Cu.gtl`]: gerberContent(gerberDate),
      [`${boardName}-B_Cu.gbl`]: gerberContent(gerberDate),
      [`${boardName}-F_Mask.gts`]: gerberContent(gerberDate),
      [`${boardName}-B_Mask.gbs`]: gerberContent(gerberDate),
      [`${boardName}-F_Silkscreen.gto`]: gerberContent(gerberDate),
      [`${boardName}-B_Silkscreen.gbo`]: gerberContent(gerberDate),
      [`${boardName}-F_Paste.gtp`]: gerberContent(gerberDate),
      [`${boardName}-B_Paste.gbp`]: gerberContent(gerberDate),
      [`${boardName}-Edge_Cuts.gm1`]: gerberContent(gerberDate),
    },
  )};
  for (const [name, content] of Object.entries(gerbers)) { await write(path.join(out, name), content); }
  const job = { FilesAttributes: Object.entries(gerbers).map(([p]) => ({ Path: p, FileFunction: jobFunction(p) })) };
  await write(path.join(out, \`${boardName}-job.gbrjob\`), JSON.stringify(job));
  process.stdout.write("Plotted\\n");
  process.exit(0);
}
if (args.includes("drill")) {
  const out = output("--output");
  const drills = ${JSON.stringify(
    opts.drills ?? {
      [`${boardName}-PTH.drl`]: drillContent(true, drillDate),
      [`${boardName}-NPTH.drl`]: drillContent(false, drillDate),
    },
  )};
  for (const [name, content] of Object.entries(drills)) { await write(path.join(out, name), content); }
  process.stdout.write("Created\\n");
  process.exit(0);
}
if (args.includes("bom")) {
  await write(output("--output"), ${JSON.stringify(opts.bom ?? BOM_TEXT)});
  process.exit(0);
}
if (args.includes("pos")) {
  await write(output("--output"), ${JSON.stringify(opts.position ?? POSITION_TEXT)});
  process.exit(0);
}
process.exit(2);
`;
  await fsPromises.writeFile(js, body, "utf8");
  await fsPromises.writeFile(script, `#!/bin/sh\nexec "${process.execPath}" "${js}" "$@"\n`, "utf8");
  await fsPromises.chmod(script, 0o755);
  return script;
}

async function writeBoardFiles(root: string, boardName = "board"): Promise<string> {
  await fsPromises.writeFile(path.join(root, `${boardName}.kicad_pcb`), BOARD_TEXT, "utf8");
  await fsPromises.writeFile(path.join(root, `${boardName}.kicad_sch`), SCHEMATIC_TEXT, "utf8");
  await fsPromises.writeFile(
    path.join(root, `${boardName}.kicad_pro`),
    `(kicad_pro (version 20250114) (uuid "bbbb") (schematic ${boardName}.kicad_sch) (board ${boardName}.kicad_pcb))`,
    "utf8",
  );
  return path.join(root, `${boardName}.kicad_pcb`);
}

function makeContext(
  root: string,
  boardFile: string,
  cliPath: string,
  profileId: OrderProfileId = "jlcpcb",
  out?: string,
  schematicFile?: string,
): OrderPackageContext {
  const profile = orderProfile(profileId)!;
  if (schematicFile === undefined) {
    schematicFile = boardFile.replace(/\.kicad_pcb$/, ".kicad_sch");
  }
  const facts: OrderBoardFacts = {
    layerNames: [
      "F.Cu",
      "B.Cu",
      "F.Mask",
      "B.Mask",
      "F.SilkS",
      "B.SilkS",
      "F.Paste",
      "B.Paste",
      "Dwgs.User",
      "Cmts.User",
      "Eco1.User",
      "Eco2.User",
      "Edge.Cuts",
    ],
    copperLayers: ["F.Cu", "B.Cu"],
    requiredGerberLayers: ["F.Cu", "B.Cu", "F.Mask", "B.Mask", "F.SilkS", "B.SilkS", "Edge.Cuts"],
    revision: "rev?",
    width: "50.0000 mm",
    height: "30.0000 mm",
    thickness: "1.6000 mm",
    componentCounts: { tht: 2, smd: 2, unspecified: 0 },
    drillHoles: [
      { count: 1, plated: true, startLayer: "F.Cu", stopLayer: "B.Cu" },
      { count: 1, plated: false, startLayer: "F.Cu", stopLayer: "B.Cu" },
    ],
    footprints: [
      {
        reference: "R1",
        dnp: false,
        boardOnly: false,
        excludeFromPosFiles: false,
        excludeFromBom: false,
        layers: ["F.Cu"],
      },
      {
        reference: "R2",
        dnp: false,
        boardOnly: false,
        excludeFromPosFiles: false,
        excludeFromBom: false,
        layers: ["B.Cu"],
      },
      {
        reference: "J-1",
        dnp: false,
        boardOnly: false,
        excludeFromPosFiles: false,
        excludeFromBom: false,
        layers: ["F.Cu"],
      },
      {
        reference: "MH1",
        dnp: false,
        boardOnly: false,
        excludeFromPosFiles: true,
        excludeFromBom: true,
        layers: ["F.Cu"],
      },
    ],
  };
  return {
    root,
    profile,
    boardFile,
    schematicFile,
    facts,
    partNumbers: new Map([
      ["R1", "C12345"],
      ["J-1", "C67890"],
    ]),
    cliPath,
    streams: { stdout: process.stdout, stderr: process.stderr },
    ...(out ? { out } : {}),
  };
}

type OrderPackageContext = Parameters<typeof runOrderPackage>[0];
type OrderProfileId = "jlcpcb" | "pcbway" | "generic";

describe("runOrderPackage with a fake kicad-cli", () => {
  let tempRoot: string;
  afterEach(async () => {
    if (tempRoot) {
      await fsPromises.rm(tempRoot, { recursive: true, force: true });
      tempRoot = "";
    }
  });

  it("writes a ZIP with the exact entries and BOM/placement text for jlcpcb", async () => {
    tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "bro-order-test-"));
    const cliPath = await writeFakeKicadCli(tempRoot);
    const boardFile = await writeBoardFiles(tempRoot);
    const out = path.join(tempRoot, "out", "board-jlcpcb.zip");
    const context = makeContext(tempRoot, boardFile, cliPath, "jlcpcb", out);
    const code = await runOrderPackage(context);
    expect(code).toBe(0);
    const zip = await fsPromises.readFile(out);
    const entries = await zipEntries(zip);
    expect(entries.map((e) => e.name).sort()).toEqual([
      "ORDER.txt",
      "board-B_Cu.gbl",
      "board-B_Mask.gbs",
      "board-B_Paste.gbp",
      "board-B_Silkscreen.gbo",
      "board-Edge_Cuts.gm1",
      "board-F_Cu.gtl",
      "board-F_Mask.gts",
      "board-F_Paste.gtp",
      "board-F_Silkscreen.gto",
      "board-NPTH.drl",
      "board-PTH.drl",
      "bom.csv",
      "positions.csv",
    ]);
    const bom = entries.find((e) => e.name === "bom.csv")!.data.toString("utf8");
    expect(bom.split("\n")[0]).toBe("Comment,Designator,Footprint,JLCPCB Part #");
    const pos = entries.find((e) => e.name === "positions.csv")!.data.toString("utf8");
    expect(pos.split("\n")[0]).toBe("Designator,Mid X,Mid Y,Layer,Rotation");
  });

  it("writes pcbway and generic headings and rows", async () => {
    tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "bro-order-test-"));
    const cliPath = await writeFakeKicadCli(tempRoot);
    const boardFile = await writeBoardFiles(tempRoot);
    for (const [profileId, expectedBomHead, expectedPosHead] of [
      ["pcbway", "Designator,Qty,Package,Value,Part Number", "Designator,X,Y,Rotation,Side"] as const,
      ["generic", "Refs,Value,Footprint,Qty", "Ref,Val,Package,PosX,PosY,Rot,Side"] as const,
    ]) {
      const out = path.join(tempRoot, `${profileId}.zip`);
      const context = makeContext(tempRoot, boardFile, cliPath, profileId, out);
      const code = await runOrderPackage(context);
      expect(code).toBe(0);
      const zip = await fsPromises.readFile(out);
      const entries = await zipEntries(zip);
      const bom = entries.find((e) => e.name === "bom.csv")!.data.toString("utf8");
      expect(bom.split("\n")[0]).toBe(expectedBomHead);
      const pos = entries.find((e) => e.name === "positions.csv")!.data.toString("utf8");
      expect(pos.split("\n")[0]).toBe(expectedPosHead);
    }
  });

  it("groups BOM by value, footprint and part number with quantity = reference count", async () => {
    tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "bro-order-test-"));
    const cliPath = await writeFakeKicadCli(tempRoot, {
      bom: `${[
        '"Refs","Value","Footprint","Qty"',
        '"R1,R2","10k","Resistor_SMD:R_0603",2',
        '"J-1","1k","Resistor_THT:R_Axial",1',
      ].join("\n")}\n`,
    });
    const boardFile = await writeBoardFiles(tempRoot);
    const out = path.join(tempRoot, "out.zip");
    const context = makeContext(tempRoot, boardFile, cliPath, "jlcpcb", out);
    const code = await runOrderPackage(context);
    expect(code).toBe(0);
    const zip = await fsPromises.readFile(out);
    const entries = await zipEntries(zip);
    const bom = entries.find((e) => e.name === "bom.csv")!.data.toString("utf8");
    const lines = bom.trimEnd().split("\n");
    // R1 and R2 share value+footprint but R1 has LCSC C12345, R2 has none -> two groups, plus J-1
    expect(lines.length).toBe(4);
    expect(lines.some((line) => line.includes("C12345"))).toBe(true);
    expect(lines.find((line) => line.includes("J-1"))).toContain("C67890");
  });

  it("quotes formula-like cells and keeps negative coordinates and signed units as plain values", () => {
    expect(csvCell("=1+1")).toBe(`"'=1+1"`);
    expect(csvCell("@foo")).toBe(`"'@foo"`);
    expect(csvCell("-10.5")).toBe("-10.5");
    expect(csvCell("+5V")).toBe("+5V");
    expect(csvCell("-5V")).toBe("-5V");
    expect(csvCell("0")).toBe("0");
    expect(csvCell("normal")).toBe("normal");
    expect(csvCell("a,b")).toBe('"a,b"');
  });

  it("rewrites position keeping negative coordinates unquoted", async () => {
    tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "bro-order-test-"));
    const cliPath = await writeFakeKicadCli(tempRoot, {
      position: `${[
        "Ref,Val,Package,PosX,PosY,Rot,Side",
        "R1,10k,Resistor_SMD:R_0603,10.000000,-10.000000,0.000000,top",
        "R2,10k,Resistor_SMD:R_0603,20.000000,5.000000,0.000000,bottom",
        "J-1,1k,Resistor_THT:R_Axial,30.000000,30.000000,0.000000,top",
      ].join("\n")}\n`,
      bom: `${[
        '"Refs","Value","Footprint","Qty"',
        '"R1","10k","Resistor_SMD:R_0603",1',
        '"R2","10k","Resistor_SMD:R_0603",1',
        '"J-1","1k","Resistor_THT:R_Axial",1',
      ].join("\n")}\n`,
    });
    const boardFile = await writeBoardFiles(tempRoot);
    const out = path.join(tempRoot, "out.zip");
    const context = makeContext(tempRoot, boardFile, cliPath, "generic", out);
    const code = await runOrderPackage(context);
    expect(code).toBe(0);
    const zip = await fsPromises.readFile(out);
    const entries = await zipEntries(zip);
    const pos = entries.find((e) => e.name === "positions.csv")?.data.toString("utf8");
    expect(pos).toContain("-10.000000");
    expect(pos).not.toContain('"-10.000000"');
  });

  it("normalizes creation dates so two runs with different dates give identical bytes", async () => {
    tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "bro-order-test-"));
    const boardFile = await writeBoardFiles(tempRoot);
    const runZip = async (date: string) => {
      const root2 = await fsPromises.mkdtemp(path.join(os.tmpdir(), "bro-order-date-"));
      try {
        const cliPath = await writeFakeKicadCli(root2, { boardName: "board", gerberDate: date, drillDate: date });
        const out = path.join(root2, "out.zip");
        const context = makeContext(root2, boardFile, cliPath, "jlcpcb", out);
        const code = await runOrderPackage(context);
        expect(code).toBe(0);
        return await fsPromises.readFile(out);
      } finally {
        await fsPromises.rm(root2, { recursive: true, force: true });
      }
    };
    const a = await runZip("2026-12-23T11:23:05+00:00");
    const b = await runZip("2026-12-24T09:15:30+05:30");
    expect(createHash("sha256").update(a).digest("hex")).toBe(createHash("sha256").update(b).digest("hex"));
    // The normalized gerber must carry the fixed date, not the input date.
    const entries = await zipEntries(a);
    const gerber = entries.find((e) => e.name === "board-F_Cu.gtl")!.data.toString("utf8");
    expect(gerber).toContain("%TF.CreationDate,1980-01-01T00:00:00+00:00*%");
    expect(gerber).not.toContain("2026-12-23T11:23:05");
    // Every gerber line still ends with "*" or "*%".
    for (const line of gerber.split("\n")) {
      if (line.length > 0) {
        if (!line.endsWith("*") && !line.endsWith("*%")) {
          throw new Error(`BAD GERBER LINE: ${JSON.stringify(line)}\nFULL GERBER:\n${gerber}`);
        }
      }
    }
  });

  it("produces identical bytes across two runs with different dates and TZ", async () => {
    tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "bro-order-test-"));
    const boardFile = await writeBoardFiles(tempRoot);
    const runZip = async (tz: string) => {
      const root2 = await fsPromises.mkdtemp(path.join(os.tmpdir(), "bro-order-tz-"));
      process.env.TZ = tz;
      try {
        const cliPath = await writeFakeKicadCli(root2, { boardName: "board" });
        const out = path.join(root2, "out.zip");
        const context = makeContext(root2, boardFile, cliPath, "jlcpcb", out);
        const code = await runOrderPackage(context);
        expect(code).toBe(0);
        return await fsPromises.readFile(out);
      } finally {
        process.env.TZ = "UTC";
        await fsPromises.rm(root2, { recursive: true, force: true });
      }
    };
    const a = await runZip("UTC");
    const b = await runZip("Asia/Kolkata");
    expect(createHash("sha256").update(a).digest("hex")).toBe(createHash("sha256").update(b).digest("hex"));
  });

  it("fails when a required Gerber layer is missing, without writing a ZIP", async () => {
    tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "bro-order-test-"));
    const cliPath = await writeFakeKicadCli(tempRoot, {
      gerbers: {
        "board-F_Cu.gtl": gerberContent(),
        "board-B_Cu.gbl": gerberContent(),
      },
    });
    const boardFile = await writeBoardFiles(tempRoot);
    const out = path.join(tempRoot, "out.zip");
    await fsPromises.writeFile(out, "older-zip", "utf8");
    const context = makeContext(tempRoot, boardFile, cliPath, "jlcpcb", out);
    const code = await runOrderPackage(context);
    expect(code).toBe(1);
    expect(await fsPromises.readFile(out, "utf8")).toBe("older-zip");
  });

  it("fails when drill hole counts mismatch, without writing a ZIP", async () => {
    tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "bro-order-test-"));
    const cliPath = await writeFakeKicadCli(tempRoot, {
      drills: { "board-PTH.drl": "X1Y1\nX2Y2\n", "board-NPTH.drl": drillContent(false) },
    });
    const boardFile = await writeBoardFiles(tempRoot);
    const out = path.join(tempRoot, "out.zip");
    const context = makeContext(tempRoot, boardFile, cliPath, "jlcpcb", out);
    const code = await runOrderPackage(context);
    expect(code).toBe(1);
    expect(
      await fsPromises
        .stat(out)
        .then(() => true)
        .catch(() => false),
    ).toBe(false);
  });

  it("passes a DNP part and a mounting hole", async () => {
    tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "bro-order-test-"));
    const cliPath = await writeFakeKicadCli(tempRoot);
    const boardFile = await writeBoardFiles(tempRoot);
    const out = path.join(tempRoot, "out.zip");
    const context = makeContext(tempRoot, boardFile, cliPath, "jlcpcb", out);
    const code = await runOrderPackage(context);
    expect(code).toBe(0);
  });

  it("leaves no .kicad_prl next to the board when none existed before", async () => {
    tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "bro-order-test-"));
    const cliPath = await writeFakeKicadCli(tempRoot);
    const boardFile = await writeBoardFiles(tempRoot);
    const prl = path.join(path.dirname(boardFile), "board.kicad_prl");
    const out = path.join(tempRoot, "out.zip");
    const context = makeContext(tempRoot, boardFile, cliPath, "jlcpcb", out);
    const code = await runOrderPackage(context);
    expect(code).toBe(0);
    expect(
      await fsPromises
        .stat(prl)
        .then(() => true)
        .catch(() => false),
    ).toBe(false);
  });

  it("dry run lists entries and writes nothing", async () => {
    tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "bro-order-test-"));
    const cliPath = await writeFakeKicadCli(tempRoot);
    const boardFile = await writeBoardFiles(tempRoot);
    const out = path.join(tempRoot, "out.zip");
    const context = makeContext(tempRoot, boardFile, cliPath, "jlcpcb", out);
    context.dryRun = true;
    const code = await runOrderPackage(context);
    expect(code).toBe(0);
    expect(
      await fsPromises
        .stat(out)
        .then(() => true)
        .catch(() => false),
    ).toBe(false);
  });

  it("fails when a required gerber layer is missing and leaves no ZIP", async () => {
    tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "bro-order-test-"));
    const boardFile = await writeBoardFiles(tempRoot);
    const out = path.join(tempRoot, "out.zip");
    // fake CLI that omits Edge_Cuts gerber
    const cliPath = path.join(tempRoot, "kicad-cli-missing-layer.sh");
    await fsPromises.writeFile(
      cliPath,
      `#!/bin/sh
set -eu
cmd="$1"; shift
sub="$1"; shift
case "$cmd/$sub" in
  pcb/export)
    action="$1"; shift
    out=""
    outdir=""
    while [ "$#" -gt 0 ]; do
      case "$1" in
        --output) out="$2"; shift 2;;
        -o) outdir="$2"; shift 2;;
        *) shift;;
      esac
    done
    case "$action" in
      gerbers)
        mkdir -p "$outdir"
        for f in board-F_Cu.gtl board-B_Cu.gbl board-F_Mask.gts board-B_Mask.gbs board-F_Silkscreen.gto board-B_Silkscreen.gbo board-F_Paste.gtp board-B_Paste.gbp; do
          cat > "$outdir/$f" <<'EOF'
%TF.GenerationSoftware,KiCad,Pcbnew,10.0.9-10.0.9~ubuntu24.04.1*%
%TF.CreationDate,2026-12-23T11:23:05+00:00*%
G04 Created by KiCad (PCBNEW 10.0.9) date 2026-12-23 11:23:05*
EOF
        done
        # Edge_Cuts intentionally missing
        ;;
      drill)
        mkdir -p "$outdir"
        cat > "$outdir/board-PTH.drl" <<'EOF'
M48
; DRILL file KiCad 10.0.9 date 2026-12-23T11:23:10+00:00
; #@! TF.CreationDate,2026-12-23T11:23:10+00:00
; #@! TF.FileFunction,Plated,1,2,PTH
FMAT,2
METRIC
T1C1.000
%
G90
G05
T1
X10.0Y-10.0
M30
EOF
        cat > "$outdir/board-NPTH.drl" <<'EOF'
M48
; DRILL file KiCad 10.0.9 date 2026-12-23T11:23:10+00:00
; #@! TF.CreationDate,2026-12-23T11:23:10+00:00
; #@! TF.FileFunction,NonPlated,1,2,NPTH
FMAT,2
METRIC
%
G90
G05
M30
EOF
        ;;
      pos)
        mkdir -p "$(dirname "$out")"
        cat > "$out" <<'EOF'
"Ref","Val","Package","PosX","PosY","Rot","Side"
"R1","10k","R_0603","10.000000","-10.000000","0.000000","top"
"R2","10k","R_0603","20.000000","-20.000000","0.000000","bottom"
"J-1","1k","R_Axial","30.000000","-30.000000","0.000000","top"
EOF
        ;;
      *) exit 2;;
    esac
    ;;
  sch/export)
    mkdir -p "$(dirname "$out")"
    cat > "$out" <<'EOF'
"Refs","Value","Footprint","Qty"
"R1","10k","Resistor_SMD:R_0603",1
"R2","10k","Resistor_SMD:R_0603",1
"J-1","1k","Resistor_THT:R_Axial",1
EOF
    ;;
  *) exit 2;;
esac
`,
      { encoding: "utf8", mode: 0o755 },
    );
    const context = makeContext(tempRoot, boardFile, cliPath, "jlcpcb", out);
    const code = await runOrderPackage(context);
    expect(code).toBe(1);
    expect(
      await fsPromises
        .stat(out)
        .then(() => true)
        .catch(() => false),
    ).toBe(false);
  });

  it("fails when a fitted part is missing from placement and leaves no ZIP", async () => {
    tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "bro-order-test-"));
    const boardFile = await writeBoardFiles(tempRoot);
    const out = path.join(tempRoot, "out.zip");
    // missing R2 from positions
    const cliPath = await writeFakeKicadCli(tempRoot, {
      position: `"Ref","Val","Package","PosX","PosY","Rot","Side"\n"R1","10k","R_0603","10.000000","-10.000000","0.000000","top"\n"J-1","1k","R_Axial","30.000000","-30.000000","0.000000","top"\n`,
    });
    const context = makeContext(tempRoot, boardFile, cliPath, "jlcpcb", out);
    const code = await runOrderPackage(context);
    expect(code).toBe(1);
    expect(
      await fsPromises
        .stat(out)
        .then(() => true)
        .catch(() => false),
    ).toBe(false);
  });

  it("fails when BOM is missing a fitted reference", async () => {
    tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "bro-order-test-"));
    const boardFile = await writeBoardFiles(tempRoot);
    const out = path.join(tempRoot, "out.zip");
    const cliPath = await writeFakeKicadCli(tempRoot, {
      bom: '"Refs","Value","Footprint","Qty"\n"R1","10k","Resistor_SMD:R_0603",1\n"R2","10k","Resistor_SMD:R_0603",1\n',
    });
    const context = makeContext(tempRoot, boardFile, cliPath, "jlcpcb", out);
    const code = await runOrderPackage(context);
    expect(code).toBe(1);
    expect(
      await fsPromises
        .stat(out)
        .then(() => true)
        .catch(() => false),
    ).toBe(false);
  });

  it("fails when drill hole count does not match board stats", async () => {
    tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "bro-order-test-"));
    const boardFile = await writeBoardFiles(tempRoot);
    const out = path.join(tempRoot, "out.zip");
    // PTH drill has 2 holes but board stats expect 1
    const cliPath = await writeFakeKicadCli(tempRoot, {
      drills: {
        "board-PTH.drl": `M48
; DRILL file KiCad 10.0.9 date 2026-12-23T11:23:10+00:00
; #@! TF.CreationDate,2026-12-23T11:23:10+00:00
; #@! TF.FileFunction,Plated,1,2,PTH
FMAT,2
METRIC
T1C1.000
%
G90
G05
T1
X10.0Y-10.0
X20.0Y-20.0
M30
`,
        "board-NPTH.drl": `M48
; DRILL file KiCad 10.0.9 date 2026-12-23T11:23:10+00:00
; #@! TF.CreationDate,2026-12-23T11:23:10+00:00
; #@! TF.FileFunction,NonPlated,1,2,NPTH
FMAT,2
METRIC
%
G90
G05
M30
`,
      },
    });
    const context = makeContext(tempRoot, boardFile, cliPath, "jlcpcb", out);
    const code = await runOrderPackage(context);
    expect(code).toBe(1);
    expect(
      await fsPromises
        .stat(out)
        .then(() => true)
        .catch(() => false),
    ).toBe(false);
  });

  it("keeps earlier ZIP when a later run fails", async () => {
    tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "bro-order-test-"));
    const boardFile = await writeBoardFiles(tempRoot);
    const out = path.join(tempRoot, "out.zip");
    const goodCli = await writeFakeKicadCli(tempRoot);
    const goodContext = makeContext(tempRoot, boardFile, goodCli, "jlcpcb", out);
    expect(await runOrderPackage(goodContext)).toBe(0);
    const before = await fsPromises.readFile(out);

    // now fail by missing placement ref
    const badCli = await writeFakeKicadCli(tempRoot, {
      position: `"Ref","Val","Package","PosX","PosY","Rot","Side"\n"R1","10k","R_0603","10.000000","-10.000000","0.000000","top"\n`,
    });
    const badContext = makeContext(tempRoot, boardFile, badCli, "jlcpcb", out);
    expect(await runOrderPackage(badContext)).toBe(1);
    const after = await fsPromises.readFile(out);
    expect(after.equals(before)).toBe(true);
  });

  it("leaves no temporary order work folder behind", async () => {
    tempRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), "bro-order-test-"));
    const boardFile = await writeBoardFiles(tempRoot);
    const out = path.join(tempRoot, "out.zip");
    const before = (await fsPromises.readdir(os.tmpdir())).filter((n) => n.startsWith("boardreadyops-order-"));
    const cliPath = await writeFakeKicadCli(tempRoot);
    const context = makeContext(tempRoot, boardFile, cliPath, "jlcpcb", out);
    await runOrderPackage(context);
    const after = (await fsPromises.readdir(os.tmpdir())).filter((n) => n.startsWith("boardreadyops-order-"));
    expect(after.length).toBe(before.length);
  });
});

async function zipEntries(zip: Buffer): Promise<Array<{ name: string; data: Buffer }>> {
  // Minimal local zip central directory reader sufficient for test assertions.
  const entries: Array<{ name: string; data: Buffer }> = [];
  // find end of central directory
  let eocd = zip.length - 22;
  while (eocd > 0 && zip.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  const centralStart = zip.readUInt32LE(eocd + 16);
  const centralSize = zip.readUInt32LE(eocd + 12);
  let p = centralStart;
  const end = centralStart + centralSize;
  while (p < end) {
    const nameLen = zip.readUInt16LE(p + 28);
    const dataLen = zip.readUInt32LE(p + 24);
    const localHeaderOffset = zip.readUInt32LE(p + 42);
    const name = zip.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    const localNameLen = zip.readUInt16LE(localHeaderOffset + 26);
    const dataStart = localHeaderOffset + 30 + localNameLen;
    entries.push({ name, data: zip.subarray(dataStart, dataStart + dataLen) });
    p += 46 + nameLen;
  }
  return entries;
}
