import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { type OrderOptions, orderCommand } from "../../../src/cli/commands/order.js";
import { createFinding, type Severity } from "../../../src/core/findings.js";
import { runPipeline } from "../../../src/core/pipeline.js";
import type { RunResult } from "../../../src/core/result.js";
import { writeExecutable } from "../kicad/fake-cli.js";

vi.mock("../../../src/core/pipeline.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../src/core/pipeline.js")>()),
  runPipeline: vi.fn(),
}));

const LAYERS: Record<string, [file: string, fileFunction: string]> = {
  "F.Cu": ["board-top.gtl", "Copper,L1,Top"],
  "In1.Cu": ["board-In1_Cu.g1", "Copper,L2,Inr"],
  "B.Cu": ["board-B_Cu.gbl", "Copper,L3,Bot"],
  "F.Mask": ["board-F_Mask.gts", "SolderMask,Top"],
  "F.SilkS": ["board-F_Silkscreen.gto", "Legend,Top"],
  "Edge.Cuts": ["board-Edge_Cuts.gm1", "Profile"],
};

function footprint(reference: string, layer: string, attributes: string, description = ""): string {
  return `(footprint "Lib:Part" (layer "${layer}") (at 1 1) (property "Reference" "${reference}")
    (property "Description" "${description}") (path "/1") ${attributes}
    (fp_line (start 0 0) (end 1 1) (layer "F.Cu")))`;
}

const BOARD = `(kicad_pcb
  (layers ${Object.keys(LAYERS)
    .map((layer, index) => `(${index} "${layer}" ${layer.endsWith(".Cu") ? "mixed" : "user"})`)
    .join(" ")})
  ${footprint("R1", "F.Cu", "(attr smd)")}
  ${footprint("R2", "B.Cu", "(attr smd)")}
  ${footprint("J9", "B.Cu", "(attr through_hole)", "Not Populated")}
  ${footprint("H1", "F.Cu", "(attr exclude_from_pos_files)")}
  ${footprint("R3", "F.Cu", "(attr smd dnp)")}
)`;

const GERBER = [
  "%TF.CreationDate,NOW+03:00*%",
  "G04 Created by KiCad (PCBNEW 10.0.9) date NOW_SPACE*",
  "X1000Y-2000D02*",
  "M02*",
  "",
].join("\r\n");

function drill(holes: number): string {
  return `M48\r\n; DRILL file KiCad 10.0.9 date NOW\r\n; #@! TF.CreationDate,NOW+03:00\r\n%\r\nT1\r\n${"X1.0Y-1.0\r\n".repeat(holes)}M30\r\n`;
}

/** What the fake kicad-cli writes. */
function design() {
  return {
    version: "10.0.9",
    now: "2026-12-23T11:23:39",
    stats: {
      board: { width: "16.5000 mm", height: "40.0000 mm", board_thickness: "1.6000 mm" },
      drill_holes: [
        { count: 5, plated: true },
        { count: 2, plated: true },
        { count: 1, plated: false },
      ],
    } as unknown,
    layers: LAYERS,
    drills: { "board-PTH.drl": drill(7), "board-NPTH.drl": drill(1) },
    bom: [
      '"Refs","Value","Footprint","Off board","Part number 1","Part number 2"',
      '"R1","10k","R_0603","","C1",""',
      '"R2","10k","R_0603","","C2",""',
      '"J9","USB","USB_C","","",""',
      '"H1","Hole","M3","","",""',
      '"W1","Cable","","Excluded from board","",""',
      "",
    ].join("\n"),
    placement: [
      "Ref,Val,Package,PosX,PosY,Rot,Side",
      '"R1","10k","R_0603",1.5,-2.5,90.0,top',
      '"R2","10k","R_0603",3.0,-4.0,0.0,bottom',
      '"J9","USB","USB_C",5.0,-6.0,0.0,bottom',
      "",
    ].join("\n"),
  };
}

const FAKE_KICAD = [
  'const fs = await import("node:fs");',
  'const path = await import("node:path");',
  'const design = JSON.parse(fs.readFileSync(new URL("./design.json", import.meta.url), "utf8"));',
  "const dated = (text) => text.replaceAll('NOW_SPACE', design.now.replace('T', ' ')).replaceAll('NOW', design.now);",
  "if (args.includes('version') || args.includes('--version')) { console.log(design.version); process.exit(0); }",
  "if (args.includes('--help')) process.exit(design.stats ? 0 : 1);",
  "const out = args[args.indexOf('--output') + 1];",
  "const input = args.at(-1);",
  "fs.writeFileSync(input.replace(/\\.[^.]+$/, '.kicad_prl'), '{}');",
  "const kind = args[2];",
  "if (kind === 'stats') { if (!design.stats) { console.error('broken board'); process.exit(3); } fs.writeFileSync(out, JSON.stringify(design.stats)); }",
  "if (kind === 'gerbers') {",
  "  const asked = args[args.indexOf('--layers') + 1].split(',').filter((layer) => design.layers[layer]);",
  `  for (const layer of asked) fs.writeFileSync(path.join(out, design.layers[layer][0]), dated(${JSON.stringify(GERBER)}));`,
  "  const files = asked.map((layer) => ({ Path: design.layers[layer][0], FileFunction: design.layers[layer][1] }));",
  "  fs.writeFileSync(path.join(out, 'board-job.gbrjob'), JSON.stringify({ FilesAttributes: files }));",
  "}",
  "if (kind === 'drill') for (const [name, text] of Object.entries(design.drills)) fs.writeFileSync(path.join(out, name), dated(text));",
  "if (kind === 'bom') { if (!design.bom) { console.error('no schematic'); process.exit(4); } fs.writeFileSync(out, design.bom); }",
  "if (kind === 'pos') fs.writeFileSync(out, design.placement);",
];

function pipelineResult(changes: Partial<RunResult> = {}): RunResult {
  return { findings: [], notChecked: [], summary: { failed: false }, ...changes } as RunResult;
}

function finding(ruleId: string, severity: Severity, message: string) {
  return createFinding({
    ruleId,
    severity,
    message,
    confidence: "definite",
    resource: { kind: "file", path: "board.kicad_pcb" },
    location: { line: 7 },
  } as unknown as Parameters<typeof createFinding>[0]);
}

/** Reads a ZIP written without compression or with it, through the entries at its end. */
async function unzip(file: string): Promise<Map<string, string>> {
  const { inflateRawSync } = await import("node:zlib");
  const zip = await fs.readFile(file);
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const entries = new Map<string, string>();
  let position = zip.readUInt32LE(end + 16);
  while (zip.readUInt32LE(position) === 0x02014b50) {
    const [nameLength, extraLength, commentLength] = [28, 30, 32].map((offset) =>
      zip.readUInt16LE(position + offset),
    ) as [number, number, number];
    const name = zip.toString("utf8", position + 46, position + 46 + nameLength);
    const local = zip.readUInt32LE(position + 42);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const content = zip.subarray(start, start + zip.readUInt32LE(position + 20));
    entries.set(name, (zip.readUInt16LE(position + 10) === 8 ? inflateRawSync(content) : content).toString("utf8"));
    position += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

async function setUp(changes: Partial<ReturnType<typeof design>> = {}) {
  const base = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "boardreadyops-order-test-")));
  onTestFinished(() => fs.rm(base, { recursive: true, force: true }));
  const project = path.join(base, "project");
  const tools = path.join(base, "tools");
  await fs.mkdir(project);
  await fs.mkdir(tools);
  await fs.writeFile(path.join(project, "board.kicad_pro"), "{}");
  await fs.writeFile(path.join(project, "board.kicad_sch"), "(kicad_sch)");
  await fs.writeFile(path.join(project, "board.kicad_pcb"), BOARD);
  const kicadCli = await writeExecutable(tools, "kicad-cli", FAKE_KICAD);
  const change = (next: Partial<ReturnType<typeof design>>) =>
    fs.writeFile(path.join(tools, "design.json"), JSON.stringify({ ...design(), ...next }));
  await change(changes);
  const out = path.join(base, "order.zip");
  const run = async (options: OrderOptions = {}) => {
    const text = { stdout: "", stderr: "" };
    const stream = (name: "stdout" | "stderr") =>
      ({
        write(value: string) {
          text[name] += value;
          return true;
        },
      }) as NodeJS.WritableStream;
    const code = await orderCommand(
      project,
      { for: "jlcpcb", out, kicadCli, ...options },
      { stdout: stream("stdout"), stderr: stream("stderr") },
    );
    return { code, ...text };
  };
  return { project, out, change, run };
}

async function exists(file: string): Promise<boolean> {
  return fs.access(file).then(
    () => true,
    () => false,
  );
}

beforeEach(() => {
  vi.mocked(runPipeline).mockReset().mockResolvedValue(pipelineResult());
});

describe("order command", () => {
  it("writes a package whose files agree with the board", async () => {
    const { project, out, run } = await setUp();
    expect(await run()).toMatchObject({ code: 0, stderr: "" });
    const files = await unzip(out);
    expect([...files.keys()]).toEqual([
      "ORDER.txt",
      "board-B_Cu.gbl",
      "board-Edge_Cuts.gm1",
      "board-F_Mask.gts",
      "board-F_Silkscreen.gto",
      "board-In1_Cu.g1",
      "board-top.gtl",
      "board-NPTH.drl",
      "board-PTH.drl",
      "bom.csv",
      "positions.csv",
    ]);
    expect(files.get("bom.csv")).toBe(
      "Comment,Designator,Footprint,JLCPCB Part #\nHole,H1,M3,\nUSB,J9,USB_C,\n10k,R1,R_0603,C1\n10k,R2,R_0603,C2\nCable,W1,,\n",
    );
    expect(files.get("positions.csv")).toBe(
      "Designator,Mid X,Mid Y,Layer,Rotation\nJ9,5.0,-6.0,Bottom,0.0\nR1,1.5,-2.5,Top,90.0\nR2,3.0,-4.0,Bottom,0.0\n",
    );
    for (const line of [
      "Size: 16.5 mm x 40 mm",
      "Thickness: 1.6 mm",
      "Copper layers: 3",
      "Placed parts: 1 top, 2 bottom",
      "Parts without a part number: 3 of 5",
      "- board-top.gtl: top copper",
      "- board-In1_Cu.g1: inner copper, layer 2",
      "- board-NPTH.drl: non-plated holes",
    ]) {
      expect(files.get("ORDER.txt")?.split("\n")).toContain(line);
    }
    expect(await fs.readdir(project)).toEqual(["board.kicad_pcb", "board.kicad_pro", "board.kicad_sch"]);
  });

  it("writes the same bytes at another time and keeps every Gerber line whole", async () => {
    const { out, run, change } = await setUp();
    await run();
    const first = await fs.readFile(out);
    await change({ now: "2027-01-02T03:04:05" });
    await run();
    expect((await fs.readFile(out)).equals(first)).toBe(true);
    const gerber = (await unzip(out)).get("board-top.gtl")?.split("\r\n").filter(Boolean) ?? [];
    expect(gerber).toHaveLength(4);
    expect(gerber.every((line) => /\*%?$/u.test(line))).toBe(true);
  });

  it.each([
    ["pcbway", "PCBWay lists the data it needs"],
    ["generic", "Manufacturer: Generic"],
  ])("packs for %s", async (id, text) => {
    const { out, run } = await setUp();
    expect(await run({ for: id })).toMatchObject({ code: 0 });
    expect((await unzip(out)).get("ORDER.txt")).toContain(text);
  });

  it("uses the build folder by default and lists the files in a dry run without writing", async () => {
    const { project, run } = await setUp();
    const target = path.join(project, "build", "board-jlcpcb.zip");
    const { stdout } = await run({ out: undefined, dryRun: true } as unknown as OrderOptions);
    expect(stdout).toContain("Would include: bom.csv");
    expect(stdout).toContain(`Would write: ${target}`);
    expect(await exists(path.dirname(target))).toBe(false);
    await run({ out: undefined } as unknown as OrderOptions);
    expect(await exists(target)).toBe(true);
  });

  it("keeps the editor state file of the user", async () => {
    const { project, run } = await setUp();
    await fs.writeFile(path.join(project, "board.kicad_prl"), "mine");
    await run();
    expect(await exists(path.join(project, "board.kicad_prl"))).toBe(true);
    expect(await exists(path.join(project, "board.kicad_sch"))).toBe(true);
  });
});

describe("order command with a difference between board and export", () => {
  const { "In1.Cu": _inner, ...withoutInner } = LAYERS;
  const sound = design();
  it.each([
    ["a missing layer", { layers: withoutInner }, "missing Gerber file for layer In1.Cu"],
    ["a missing hole", { drills: { ...sound.drills, "board-PTH.drl": drill(6) } }, "6 plated hole(s), the board has 7"],
    [
      "a missing placement",
      { placement: sound.placement.replace(/"J9".*\n/u, "") },
      "J9 is missing from the placement",
    ],
    ["a missing BOM line", { bom: sound.bom.replace(/"R2".*\n/u, "") }, "R2 is missing from the BOM"],
    ["a part that is not fitted", { placement: `${sound.placement}"R3","","",1,1,0,top\n` }, "placement file lists R3"],
    ["a failed export", { bom: "" }, "Export failed: bom: no schematic"],
    ["an unreadable board", { stats: null }, "Cannot read the board"],
  ])("stops for %s and leaves the earlier package alone", async (_name, changes, message) => {
    const { project, out, run, change } = await setUp();
    await fs.writeFile(out, "earlier");
    await change(changes as Partial<ReturnType<typeof design>>);
    const { code, stderr } = await run();
    expect(code).toBe(1);
    expect(stderr).toContain(message);
    expect(await fs.readFile(out, "utf8")).toBe("earlier");
    expect(await fs.readdir(path.dirname(out))).toEqual(["order.zip", "project", "tools"]);
    expect(await exists(path.join(project, "board.kicad_prl"))).toBe(false);
  });
});

describe("order command before the export", () => {
  it("names blocking findings by rule, leaves out the others and writes nothing", async () => {
    const { out, run } = await setUp();
    const blocking = Array.from({ length: 7 }, (_, index) => finding("drc.kicad", "high", `Clearance ${index + 1}`));
    vi.mocked(runPipeline).mockResolvedValue(
      pipelineResult({
        findings: [...blocking, finding("bom.note", "low", "Only a note")],
        summary: { failed: true } as RunResult["summary"],
      }),
    );
    const { code, stderr } = await run();
    expect(code).toBe(1);
    expect(stderr).toContain("Blocking finding: drc.kicad, 7x: Clearance 1 (board.kicad_pcb:7)");
    expect(stderr).toContain("; and 2 more");
    expect(stderr).not.toContain("Only a note");
    expect(await exists(out)).toBe(false);
  });

  it("names the findings when a stricter release gate stops the order", async () => {
    const { run } = await setUp();
    vi.mocked(runPipeline).mockResolvedValue(
      pipelineResult({
        findings: [finding("bom.note", "medium", "Stopped by the gate")],
        summary: { failed: true } as RunResult["summary"],
      }),
    );
    expect(await run()).toMatchObject({ code: 1, stderr: expect.stringContaining("Stopped by the gate") });
  });

  it("does not take a rule that could not be checked for a pass", async () => {
    const { out, run } = await setUp();
    vi.mocked(runPipeline).mockResolvedValue(
      pipelineResult({ notChecked: [{ ruleId: "erc.kicad", message: "sheet missing" }] as RunResult["notChecked"] }),
    );
    const { code, stderr } = await run();
    expect(code).toBe(1);
    expect(stderr).toContain("Could not be checked: erc.kicad: sheet missing");
    expect(await exists(out)).toBe(false);
  });

  it.each([
    [{ for: "" }, "Missing --for. Choose from: jlcpcb, pcbway, generic"],
    [{ for: "acme" }, "Unknown manufacturer: acme."],
    [{ out: "docs" }, "--out must name a .zip file: docs"],
  ])("explains a wrong option %j", async (options, message) => {
    const { run } = await setUp();
    const { code, stderr } = await run(options);
    expect(code).toBe(2);
    expect(stderr).toContain(message);
  });

  it("asks to choose when there are several projects and stops when there is none", async () => {
    const { project, run } = await setUp();
    await fs.mkdir(path.join(project, "second"));
    await fs.writeFile(path.join(project, "second", "other.kicad_pro"), "{}");
    expect(await run()).toMatchObject({ code: 2, stderr: expect.stringContaining("Choose one with --project") });
    await fs.rm(path.join(project, "second"), { recursive: true });
    await fs.rm(path.join(project, "board.kicad_pcb"));
    expect(await run()).toMatchObject({ code: 2, stderr: expect.stringContaining("No KiCad project with a board") });
  });

  it("reports an invalid configuration", async () => {
    const { project, run } = await setUp();
    await fs.writeFile(path.join(project, "boardreadyops.yml"), "version: 99\n");
    expect((await run()).code).toBe(2);
  });

  it("needs a KiCad that can write board statistics", async () => {
    const { run, change } = await setUp();
    await change({ version: "9.0.4" });
    expect(await run()).toMatchObject({ code: 3, stderr: expect.stringContaining("KiCad 10 or newer") });
    await change({ version: "unknown", stats: null });
    expect((await run()).code).toBe(3);
  });
});

function realKicad(): string | undefined {
  const cli = process.env.KICAD_CLI?.trim() || "kicad-cli";
  try {
    execFileSync(cli, ["pcb", "export", "stats", "--help"], { stdio: "ignore" });
    return cli;
  } catch {
    return undefined;
  }
}

const kicad = realKicad();

describe.skipIf(!kicad)("order command with the real KiCad", () => {
  it.each(["jlcpcb", "pcbway", "generic"])(
    "packs a board with parts on both sides for %s",
    async (id) => {
      const { project, out, run } = await setUp();
      const source = path.resolve("examples/golden-demo/fixed");
      for (const extension of ["kicad_pro", "kicad_sch", "kicad_pcb"]) {
        const text = await fs.readFile(path.join(source, `demo.${extension}`), "utf8");
        const target = path.join(project, `board.${extension}`);
        await fs.writeFile(target, text.replace('(layer "F.Cu") (at 10 5)', '(layer "B.Cu") (at 10 5)'));
      }
      const { code, stderr } = await run({ for: id, kicadCli: kicad as string });
      expect(stderr).toBe("");
      expect(code).toBe(0);
      const files = await unzip(out);
      expect(files.get("ORDER.txt")).toMatch(/Placed parts: [1-9]\d* top, 1 bottom/u);
      expect(files.get("bom.csv")).toContain("R2");
    },
    120_000,
  );
});
