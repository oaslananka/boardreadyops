import fsSync from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  type BoardImages,
  type BoardLayerGroup,
  type BoardLayerImage,
  type BoardPhoto,
  boardImageReason,
  boardImagesTempPrefix,
  drawBoardImages,
  layerFileSuffix,
} from "../../../src/kicad/board-images.js";
import { detectKicadCli } from "../../../src/kicad/cli.js";
import { opaqueBounds, type RgbaImage, readPng } from "../../../src/kicad/png-bounds.js";
import { writeExecutable } from "./fake-cli.js";
import { encodePng, fillRect, makeRgba } from "./png-fixture.js";

function required<T>(value: T | undefined | null): T {
  if (value === undefined || value === null) throw new Error("required value missing");
  return value;
}

function assertPhotoPad(
  image: RgbaImage,
  photo: BoardPhoto,
  pos: { x: number; y: number },
  pxPerMmX: number,
  pxPerMmY: number,
): void {
  const measured = measurePadCenter(image, pos.x * photo.width, pos.y * photo.height);
  expect(Math.abs(measured.x - pos.x * photo.width) / pxPerMmX).toBeLessThan(0.2);
  expect(Math.abs(measured.y - pos.y * photo.height) / pxPerMmY).toBeLessThan(0.2);
}

/**
 * Hand-written KiCad 10 board whose outline starts away from the origin
 * (20,15)-(50,35), with a known front pad centre at (22.3, 18.095) and a
 * known back pad centre at (39.225, 30).
 */
const BOARD_TEXT = `(kicad_pcb
  (version 20241229)
  (generator "pcbnew")
  (generator_version "10.0")
  (general (thickness 1.6) (legacy_teardrops no))
  (paper "A4")
  (layers
    (0 "F.Cu" signal)
    (31 "B.Cu" signal)
    (34 "B.Paste" user)
    (35 "F.Paste" user)
    (36 "B.SilkS" user "B.Silkscreen")
    (37 "F.SilkS" user "F.Silkscreen")
    (38 "B.Mask" user)
    (39 "F.Mask" user)
    (44 "Edge.Cuts" user)
    (46 "B.CrtYd" user "B.Courtyard")
    (47 "F.CrtYd" user "F.Courtyard")
    (48 "B.Fab" user)
    (49 "F.Fab" user)
  )
  (setup (pad_to_mask_clearance 0))
  (net 0 "")
  (gr_rect (start 20 15) (end 50 35) (stroke (width 0.05) (type default)) (fill none) (layer "Edge.Cuts"))
  (footprint "Package_SO:SOIC-8_3.9x4.9mm_P1.27mm"
    (layer "F.Cu")
    (at 25 20)
    (attr smd)
    (fp_text reference "U1" (at 0 -3.5) (layer "F.SilkS") (effects (font (size 1 1) (thickness 0.15))))
    (fp_line (start -3 -3) (end 3 -3) (stroke (width 0.1) (type default)) (layer "F.Fab"))
    (pad "1" smd rect (at -2.7 -1.905) (size 1.5 0.6) (layers "F.Cu" "F.Paste" "F.Mask") (net 0 ""))
    (pad "2" smd rect (at -2.7 1.905) (size 1.5 0.6) (layers "F.Cu" "F.Paste" "F.Mask") (net 0 ""))
    (model "\${KICAD10_3DMODEL_DIR}/Package_SO.3dshapes/SOIC-8_3.9x4.9mm_P1.27mm.wrl"
      (offset (xyz 0 0 0)) (scale (xyz 1 1 1)) (rotate (xyz 0 0 0))
    )
  )
  (footprint "Resistor_SMD:R_0603_1608Metric"
    (layer "B.Cu")
    (at 40 30)
    (attr smd)
    (fp_text reference "R1" (at 0 -1.5) (layer "B.SilkS") (effects (font (size 1 1) (thickness 0.15))))
    (pad "1" smd rect (at -0.775 0) (size 0.8 0.95) (layers "B.Cu" "B.Paste" "B.Mask") (net 0 ""))
    (pad "2" smd rect (at 0.775 0) (size 0.8 0.95) (layers "B.Cu" "B.Paste" "B.Mask") (net 0 ""))
    (model "\${KICAD10_3DMODEL_DIR}/Resistor_SMD.3dshapes/R_0603_1608Metric.wrl"
      (offset (xyz 0 0 0)) (scale (xyz 1 1 1)) (rotate (xyz 0 0 0))
    )
  )
)
`;

const FRONT_PAD = { x: 22.3, y: 18.095 };
const BACK_PAD = { x: 39.225, y: 30 };

const cli = await detectKicadCli();
const cliPath = cli.found ? (cli.path ?? "") : "";
const realCliTest = describe.skipIf(!cliPath);

const createdDirs: string[] = [];
let tempDirBefore: Set<string>;

function boardImagesDirs(): Set<string> {
  return new Set(fsSync.readdirSync(os.tmpdir()).filter((name) => name.startsWith(boardImagesTempPrefix)));
}

beforeEach(() => {
  tempDirBefore = boardImagesDirs();
});

afterEach(async () => {
  expect(boardImagesDirs()).toEqual(tempDirBefore);
  for (const dir of createdDirs.splice(0)) {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
});

async function makeDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "board-images-test-"));
  createdDirs.push(dir);
  return dir;
}

async function writeBoard(text = BOARD_TEXT, name = "board.kicad_pcb"): Promise<string> {
  const dir = await makeDir();
  const file = path.join(dir, name);
  await fs.writeFile(file, text, "utf8");
  return file;
}

const STANDARD_LAYER_FILES: Record<string, string> = {
  "F.Cu": "F_Cu",
  "B.Cu": "B_Cu",
  "F.Mask": "F_Mask",
  "B.Mask": "B_Mask",
  "F.SilkS": "F_Silkscreen",
  "B.SilkS": "B_Silkscreen",
  "F.Paste": "F_Paste",
  "B.Paste": "B_Paste",
  "F.Fab": "F_Fab",
  "B.Fab": "B_Fab",
  "F.CrtYd": "F_Courtyard",
  "B.CrtYd": "B_Courtyard",
  "Edge.Cuts": "Edge_Cuts",
};

const OK_SVG = '<svg viewBox="0 0 100 100"><path d="M 0 0 L 1 1"/></svg>';

/** A value as a literal inside generated code, with the characters that JSON leaves open escaped. */
function js(value: unknown): string {
  return JSON.stringify(value).replaceAll(
    /[<>\u2028\u2029]/gu,
    (character) => `\\u${(character.codePointAt(0) ?? 0).toString(16).padStart(4, "0")}`,
  );
}

function baseCliLines(layerFiles: Record<string, string> = STANDARD_LAYER_FILES): string[] {
  return [
    `const fs = await import("node:fs");`,
    `const path = await import("node:path");`,
    `function arg(name) { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; }`,
    `const layerFiles = ${js(layerFiles)};`,
    `function stemOf() { return path.basename(args.at(-1), path.extname(args.at(-1))); }`,
    `function writeLayers(contentFor) {`,
    `  const out = arg("--output");`,
    `  const layers = (arg("--layers") || "").split(",").filter(Boolean);`,
    `  for (const layer of layers) {`,
    `    const suffix = layerFiles[layer];`,
    `    if (!suffix) continue;`,
    `    fs.writeFileSync(path.join(out, stemOf() + "-" + suffix + ".svg"), contentFor(layer));`,
    `  }`,
    `}`,
  ];
}

function okLayersLine(): string {
  return `if (args.includes("svg") && args.includes("--mode-multi")) { writeLayers(() => ${js(OK_SVG)}); process.exit(0); }`;
}

/** Shared helper that works on Linux, macOS and Windows. */
async function writeFakeCli(version: string, bodyLines: string[]): Promise<string> {
  const dir = await makeDir();
  return writeExecutable(dir, "kicad-cli", [
    `if (args[0] === "version" || args[0] === "--version") { process.stdout.write(${js(`Version: ${version}\n`)}); process.exit(0); }`,
    ...bodyLines,
  ]);
}

function copyRenderLines(files: { front: string; back: string; bare: string }): string[] {
  return [
    `if (args.includes("render")) {`,
    `  const out = arg("--output");`,
    `  const bare = args.at(-1).includes("board-bare");`,
    `  const side = arg("--side");`,
    `  const source = bare ? ${js(files.bare)} : side === "top" ? ${js(files.front)} : ${js(files.back)};`,
    `  fs.copyFileSync(source, out);`,
    `  process.exit(0);`,
    `}`,
  ];
}

async function preparedImages(bareRect = { x: 10, y: 10, width: 30, height: 20 }): Promise<{
  front: string;
  back: string;
  bare: string;
}> {
  const dir = await makeDir();
  const front = makeRgba(100, 100, 0);
  fillRect(front, 0, 0, 100, 100, [40, 120, 60, 255]);
  const back = makeRgba(100, 100, 0);
  fillRect(back, 0, 0, 100, 100, [40, 120, 60, 255]);
  const bare = makeRgba(100, 100, 0);
  fillRect(bare, bareRect.x, bareRect.y, bareRect.width, bareRect.height, [40, 120, 60, 255]);
  const files = {
    front: path.join(dir, "prepared-front.png"),
    back: path.join(dir, "prepared-back.png"),
    bare: path.join(dir, "prepared-bare.png"),
  };
  await fs.writeFile(files.front, encodePng(front));
  await fs.writeFile(files.back, encodePng(back));
  await fs.writeFile(files.bare, encodePng(bare));
  return files;
}

async function decodeRenderedPng(png: Buffer): Promise<RgbaImage> {
  const dir = await makeDir();
  const file = path.join(dir, "rendered.png");
  await fs.writeFile(file, png);
  const image = await readPng(file);
  if (!image) throw new Error("rendered PNG could not be decoded");
  return image;
}

function dominantOpaqueColor(image: RgbaImage): [number, number, number] {
  const counts = new Map<string, number>();
  for (let i = 0; i < image.data.length; i += 4) {
    if ((image.data[i + 3] ?? 0) < 200) continue;
    const key = `${image.data[i]},${image.data[i + 1]},${image.data[i + 2]}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let topKey = "0,0,0";
  let topCount = -1;
  for (const [key, count] of counts.entries()) {
    if (count > topCount) {
      topCount = count;
      topKey = key;
    }
  }
  const rgb = topKey.split(",").map(Number);
  return [rgb[0] ?? 0, rgb[1] ?? 0, rgb[2] ?? 0];
}

/** Locates the centre of the pad contrasting with the board mask around a predicted pixel. */
function measurePadCenter(image: RgbaImage, predictedX: number, predictedY: number): { x: number; y: number } {
  const [maskR, maskG, maskB] = dominantOpaqueColor(image);
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = -1;
  let maxY = -1;
  const yStart = Math.max(0, Math.floor(predictedY - 20));
  const yEnd = Math.min(image.height - 1, Math.ceil(predictedY + 20));
  const xStart = Math.max(0, Math.floor(predictedX - 20));
  const xEnd = Math.min(image.width - 1, Math.ceil(predictedX + 20));
  for (let y = yStart; y <= yEnd; y += 1) {
    for (let x = xStart; x <= xEnd; x += 1) {
      const index = (y * image.width + x) * 4;
      if ((image.data[index + 3] ?? 0) < 200) continue;
      const distance = Math.hypot(
        (image.data[index] ?? 0) - maskR,
        (image.data[index + 1] ?? 0) - maskG,
        (image.data[index + 2] ?? 0) - maskB,
      );
      if (distance < 40) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (!Number.isFinite(minX)) throw new Error("pad not found near predicted position");
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

function viewBox(svg: string): { x: number; y: number; w: number; h: number } {
  const match = /viewBox="([^"]+)"/u.exec(svg);
  if (!match?.[1]) throw new Error("missing viewBox");
  const [x, y, w, h] = match[1].split(/[\s,]+/u).map(Number);
  return { x: x ?? 0, y: y ?? 0, w: w ?? 0, h: h ?? 0 };
}

async function hashDirectory(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const out: string[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      for (const child of await hashDirectory(full)) out.push(`${entry.name}/${child}`);
    } else if (entry.isFile()) {
      const stat = await fs.stat(full);
      out.push(`${entry.name}:${stat.size}:${stat.mtimeMs}`);
    }
  }
  return out;
}

describe("layer file names", () => {
  it("uses KiCad 10 defaults without a user name and reads user names from a table", () => {
    const defaults: [string, string][] = [
      ["F.Cu", "F_Cu"],
      ["B.Cu", "B_Cu"],
      ["F.Mask", "F_Mask"],
      ["B.Mask", "B_Mask"],
      ["F.SilkS", "F_Silkscreen"],
      ["B.SilkS", "B_Silkscreen"],
      ["F.Paste", "F_Paste"],
      ["B.Paste", "B_Paste"],
      ["F.Fab", "F_Fab"],
      ["B.Fab", "B_Fab"],
      ["F.CrtYd", "F_Courtyard"],
      ["B.CrtYd", "B_Courtyard"],
      ["Edge.Cuts", "Edge_Cuts"],
    ];
    for (const [layer, suffix] of defaults) expect(layerFileSuffix(layer)).toBe(suffix);
    expect(layerFileSuffix("Custom.Layer")).toBe("Custom_Layer");
    expect(layerFileSuffix("F.Cu", "Bestückung oben")).toBe("Bestückung oben");
    const special = "A.B/C\\D:E*F?G\"H'I<J>K|L%M N";
    expect(layerFileSuffix("F.Cu", special)).toBe("A_B_C_D_E_F_G_H'I_J_K_L_M N");
    expect(layerFileSuffix("F.Cu", "")).toBe("F_Cu");
  });

  it("finds layers saved under a user layer name with a fake CLI", async () => {
    const renamed = BOARD_TEXT.replace('(0 "F.Cu" signal)', '(0 "F.Cu" signal "Bestückung oben")');
    const board = await writeBoard(renamed);
    const prepared = await preparedImages();
    const layerFiles = { ...STANDARD_LAYER_FILES, "F.Cu": "Bestückung oben" };
    const fake = await writeFakeCli("10.0.9", [
      ...baseCliLines(layerFiles),
      okLayersLine(),
      ...copyRenderLines(prepared),
      `process.exit(1);`,
    ]);
    const result = await drawBoardImages(board, { kicadCli: fake });
    expect(result.reasons).toEqual([]);
    expect(result.layers.front.find((layer) => layer.layer === "F.Cu")).toBeDefined();
  });
});

describe("drawBoardImages with prepared fake CLI files", () => {
  it("draws the inner copper layers from the front to the back", async () => {
    const inner = '(0 "F.Cu" signal)\n    (4 "In1.Cu" power)\n    (6 "In2.Cu" signal "Ground plane")';
    const board = await writeBoard(BOARD_TEXT.replace('(0 "F.Cu" signal)', inner));
    const prepared = await preparedImages();
    const fake = await writeFakeCli("10.0.9", [
      ...baseCliLines({ ...STANDARD_LAYER_FILES, "In1.Cu": "In1_Cu", "In2.Cu": "Ground plane" }),
      okLayersLine(),
      ...copyRenderLines(prepared),
      `process.exit(1);`,
    ]);
    const result = await drawBoardImages(board, { kicadCli: fake });
    expect(result.reasons).toEqual([]);
    expect(result.layers.inner.map((layer) => [layer.group, layer.layer])).toEqual([
      ["copper", "In1.Cu"],
      ["copper", "In2.Cu"],
    ]);
  });

  it("draws every layer, both photos and positions", async () => {
    const board = await writeBoard();
    const prepared = await preparedImages();
    const fake = await writeFakeCli("10.0.9", [
      ...baseCliLines(),
      okLayersLine(),
      ...copyRenderLines(prepared),
      `process.exit(1);`,
    ]);
    const result = await drawBoardImages(board, { kicadCli: fake });
    expect(result.reasons).toEqual([]);
    expect(result.outline).toEqual({ minX: 20, minY: 15, maxX: 50, maxY: 35 });
    const expectedGroups: BoardLayerGroup[] = ["copper", "mask", "silkscreen", "paste", "fabrication", "courtyard"];
    expect(result.layers.front.map((layer) => layer.group)).toEqual(expectedGroups);
    expect(result.layers.back.map((layer) => layer.group)).toEqual(expectedGroups);
    expect(result.layers.outline?.group).toBe("outline");
    for (const layer of [...result.layers.front, ...result.layers.back, result.layers.outline]) {
      if (layer) expect(viewBox(layer.svg)).toEqual({ x: 13, y: 11, w: 44, h: 28 });
    }

    expect(result.photo.front).toMatchObject({ width: 100, height: 100 });
    expect(result.photo.front?.rect).toEqual({ x: 0.1, y: 0.1, width: 0.3, height: 0.2 });
    expect(result.photo.back?.rect).toEqual({ x: 0.1, y: 0.1, width: 0.3, height: 0.2 });
    expect((await fs.readFile(prepared.front)).equals(result.photo.front?.png ?? Buffer.alloc(0))).toBe(true);

    const front = result.toPicture(FRONT_PAD.x, FRONT_PAD.y, "front");
    expect(front?.layer.x).toBeCloseTo((22.3 - 13) / 44, 6);
    expect(front?.layer.y).toBeCloseTo((18.095 - 11) / 28, 6);
    expect(front?.photo?.x).toBeCloseTo(0.1 + ((22.3 - 20) / 30) * 0.3, 6);
    expect(front?.photo?.y).toBeCloseTo(0.1 + ((18.095 - 15) / 20) * 0.2, 6);
    const back = result.toPicture(BACK_PAD.x, BACK_PAD.y, "back");
    expect(back?.photo?.x).toBeCloseTo(0.1 + (1 - (39.225 - 20) / 30) * 0.3, 6);
    expect(back?.photo?.y).toBeCloseTo(0.1 + ((30 - 15) / 20) * 0.2, 6);
  });

  it("keeps both photos without a mapping when the photo scale is inconsistent", async () => {
    const board = await writeBoard();
    const prepared = await preparedImages({ x: 10, y: 10, width: 30, height: 10 });
    const fake = await writeFakeCli("10.0.9", [
      ...baseCliLines(),
      okLayersLine(),
      ...copyRenderLines(prepared),
      `process.exit(1);`,
    ]);
    const result = await drawBoardImages(board, { kicadCli: fake });
    expect(result.reasons).toContain(boardImageReason.photoScaleInconsistent);
    expect(result.photo.front).toBeDefined();
    expect(result.photo.back).toBeDefined();
    expect(result.photo.front?.rect).toBeUndefined();
    expect(result.photo.back?.rect).toBeUndefined();
    const position = result.toPicture(FRONT_PAD.x, FRONT_PAD.y, "front");
    expect(position?.layer).toBeDefined();
    expect(position?.photo).toBeUndefined();
  });

  it("keeps both photos without a mapping when the bare board render fails", async () => {
    const board = await writeBoard();
    const prepared = await preparedImages();
    const fake = await writeFakeCli("10.0.9", [
      ...baseCliLines(),
      okLayersLine(),
      `if (args.includes("render")) {`,
      `  const out = arg("--output");`,
      `  if (args.at(-1).includes("board-bare")) { process.stderr.write("renderer unavailable"); process.exit(1); }`,
      `  fs.copyFileSync(arg("--side") === "top" ? ${js(prepared.front)} : ${js(prepared.back)}, out);`,
      `  process.exit(0);`,
      `}`,
      `process.exit(1);`,
    ]);
    const result = await drawBoardImages(board, { kicadCli: fake });
    expect(result.reasons).toContain("photo render failed (outline)");
    expect(result.photo.front).toBeDefined();
    expect(result.photo.back).toBeDefined();
    expect(result.photo.front?.rect).toBeUndefined();
  });

  it("keeps both photos without a mapping when the bare board image is invalid", async () => {
    const board = await writeBoard();
    const prepared = await preparedImages();
    const fake = await writeFakeCli("10.0.9", [
      ...baseCliLines(),
      okLayersLine(),
      `if (args.includes("render")) {`,
      `  const out = arg("--output");`,
      `  if (args.at(-1).includes("board-bare")) { fs.writeFileSync(out, "not a png"); process.exit(0); }`,
      `  fs.copyFileSync(arg("--side") === "top" ? ${js(prepared.front)} : ${js(prepared.back)}, out);`,
      `  process.exit(0);`,
      `}`,
      `process.exit(1);`,
    ]);
    const result = await drawBoardImages(board, { kicadCli: fake });
    expect(result.reasons).toContain("invalid render image (outline)");
    expect(result.photo.front?.rect).toBeUndefined();
    expect(result.photo.back).toBeDefined();
  });

  it("keeps both photos without a mapping when the bare board image is empty", async () => {
    const board = await writeBoard();
    const prepared = await preparedImages();
    const blankDir = await makeDir();
    const blank = path.join(blankDir, "blank.png");
    await fs.writeFile(blank, encodePng(makeRgba(100, 100, 0)));
    const fake = await writeFakeCli("10.0.9", [
      ...baseCliLines(),
      okLayersLine(),
      ...copyRenderLines({ ...prepared, bare: blank }),
      `process.exit(1);`,
    ]);
    const result = await drawBoardImages(board, { kicadCli: fake });
    expect(result.reasons).toContain(boardImageReason.noOutline);
    expect(result.photo.front?.rect).toBeUndefined();
    expect(result.photo.back?.rect).toBeUndefined();
  });

  it("reports a front render failure with 3D details and keeps the back photo", async () => {
    const board = await writeBoard();
    const prepared = await preparedImages();
    const fake = await writeFakeCli("10.0.9", [
      ...baseCliLines(),
      okLayersLine(),
      `if (args.includes("render")) {`,
      `  const out = arg("--output");`,
      `  if (args.at(-1).includes("board-bare")) { fs.copyFileSync(${js(prepared.bare)}, out); process.exit(0); }`,
      `  if (arg("--side") === "top") { process.stderr.write("3D model not found"); process.exit(1); }`,
      `  fs.copyFileSync(${js(prepared.back)}, out);`,
      `  process.exit(0);`,
      `}`,
      `process.exit(1);`,
    ]);
    const result = await drawBoardImages(board, { kicadCli: fake });
    expect(result.reasons).toContain("photo render failed (front): 3D models or renderer unavailable");
    expect(result.photo.front).toBeUndefined();
    expect(result.photo.back?.rect).toBeDefined();
  });

  it("reports both generic render failures and skips the bare render", async () => {
    const board = await writeBoard();
    const fake = await writeFakeCli("10.0.9", [
      ...baseCliLines(),
      okLayersLine(),
      `if (args.includes("render")) { process.stderr.write("boom"); process.exit(1); }`,
      `process.exit(1);`,
    ]);
    const result = await drawBoardImages(board, { kicadCli: fake });
    expect(result.reasons).toContain("photo render failed (front)");
    expect(result.reasons).toContain("photo render failed (back)");
    expect(result.photo).toEqual({});
  });

  it("reports invalid front and back render images", async () => {
    const board = await writeBoard();
    const fake = await writeFakeCli("10.0.9", [
      ...baseCliLines(),
      okLayersLine(),
      `if (args.includes("render")) { fs.writeFileSync(arg("--output"), "bad"); process.exit(0); }`,
      `process.exit(1);`,
    ]);
    const result = await drawBoardImages(board, { kicadCli: fake });
    expect(result.reasons).toContain("invalid render image (front)");
    expect(result.reasons).toContain("invalid render image (back)");
    expect(result.photo).toEqual({});
  });

  it("reports missing, invalid and oversized layer drawings separately", async () => {
    const board = await writeBoard();

    const withoutFrontCopper = { ...STANDARD_LAYER_FILES };
    delete withoutFrontCopper["F.Cu"];
    const missingCli = await writeFakeCli("10.0.9", [
      ...baseCliLines(withoutFrontCopper),
      okLayersLine(),
      `if (args.includes("render")) { process.exit(1); }`,
      `process.exit(1);`,
    ]);
    const missing = await drawBoardImages(board, { kicadCli: missingCli });
    expect(missing.reasons).toContain("layer export failed (F.Cu)");

    const invalidCli = await writeFakeCli("10.0.9", [
      ...baseCliLines(),
      `if (args.includes("svg") && args.includes("--mode-multi")) {`,
      `  writeLayers((layer) => layer === "F.Cu" ? "<svg>" : ${js(OK_SVG)});`,
      `  process.exit(0);`,
      `}`,
      `if (args.includes("render")) { process.exit(1); }`,
      `process.exit(1);`,
    ]);
    const invalid = await drawBoardImages(board, { kicadCli: invalidCli });
    expect(invalid.reasons).toContain("invalid layer SVG (F.Cu)");

    const largeCli = await writeFakeCli("10.0.9", [
      ...baseCliLines(),
      `if (args.includes("svg") && args.includes("--mode-multi")) {`,
      `  writeLayers((layer) => layer === "F.Cu" ? "x".repeat(4 * 1024 * 1024 + 16) : ${js(OK_SVG)});`,
      `  process.exit(0);`,
      `}`,
      `if (args.includes("render")) { process.exit(1); }`,
      `process.exit(1);`,
    ]);
    const large = await drawBoardImages(board, { kicadCli: largeCli });
    expect(large.reasons).toContain("layer drawing too large (F.Cu)");
    expect(large.reasons).not.toContain("layer export failed (F.Cu)");
  });

  it("exports only the layers declared by the board", async () => {
    const subset = BOARD_TEXT.split("\n")
      .filter((line) => !/\((34|35|36|37|38|39|46|47|48|49) "/.test(line))
      .join("\n");
    const board = await writeBoard(subset);
    const fake = await writeFakeCli("10.0.9", [
      ...baseCliLines(),
      okLayersLine(),
      `if (args.includes("render")) { process.exit(1); }`,
      `process.exit(1);`,
    ]);
    const result = await drawBoardImages(board, { kicadCli: fake });
    expect(result.layers.front.map((layer) => layer.layer)).toEqual(["F.Cu"]);
    expect(result.layers.back.map((layer) => layer.layer)).toEqual(["B.Cu"]);
    expect(result.layers.outline?.layer).toBe("Edge.Cuts");
  });

  it("reports a board file over the 64 MB limit with its size", async () => {
    const dir = await makeDir();
    const board = path.join(dir, "huge.kicad_pcb");
    const handle = await fs.open(board, "w");
    try {
      await handle.truncate(71 * 1024 * 1024);
    } finally {
      await handle.close();
    }
    const fake = await writeFakeCli("10.0.9", [`process.exit(1);`]);
    const result = await drawBoardImages(board, { kicadCli: fake });
    expect(result.reasons).toContain("board file too large (71 MB, limit 64 MB)");
  });

  it("reports an unreadable board file and a board whose decoded text exceeds the parser limit", async () => {
    const dir = await makeDir();
    const fake = await writeFakeCli("10.0.9", [`process.exit(1);`]);
    const missing = await drawBoardImages(path.join(dir, "missing.kicad_pcb"), { kicadCli: fake });
    expect(missing.reasons).toContain(boardImageReason.boardUnreadable);

    const invalidUtf8 = path.join(dir, "invalid-utf8.kicad_pcb");
    await fs.writeFile(invalidUtf8, Buffer.alloc(22 * 1024 * 1024, 0xff));
    const oversizedText = await drawBoardImages(invalidUtf8, { kicadCli: fake });
    expect(oversizedText.reasons).toContain(boardImageReason.boardUnreadable);
  }, 15_000);

  it("does not delete the board sidecar when KiCad holds its lock or wrote it later", async () => {
    const board = await writeBoard();
    const dir = path.dirname(board);
    const prl = path.join(dir, `board.kicad_prl`);
    const lock = path.join(dir, "~board.kicad_pcb.lck");

    const normalCli = await writeFakeCli("10.0.9", [
      ...baseCliLines(),
      `if (args.includes("svg") && args.includes("--mode-multi")) { writeLayers(() => ${js(OK_SVG)}); fs.writeFileSync(${js(prl)}, "prl"); process.exit(0); }`,
      `if (args.includes("render")) { process.exit(1); }`,
      `process.exit(1);`,
    ]);
    await drawBoardImages(board, { kicadCli: normalCli });
    await expect(fs.access(prl)).rejects.toThrow();

    const lockedCli = await writeFakeCli("10.0.9", [
      ...baseCliLines(),
      `if (args.includes("svg") && args.includes("--mode-multi")) { writeLayers(() => ${js(OK_SVG)}); fs.writeFileSync(${js(prl)}, "prl"); fs.writeFileSync(${js(lock)}, "lock"); process.exit(0); }`,
      `if (args.includes("render")) { process.exit(1); }`,
      `process.exit(1);`,
    ]);
    await drawBoardImages(board, { kicadCli: lockedCli });
    await expect(fs.access(prl)).resolves.toBeUndefined();
    await fs.rm(prl, { force: true });
    await fs.rm(lock, { force: true });

    const newerCli = await writeFakeCli("10.0.9", [
      ...baseCliLines(),
      `if (args.includes("svg") && args.includes("--mode-multi")) {`,
      `  writeLayers(() => ${js(OK_SVG)});`,
      `  fs.writeFileSync(${js(prl)}, "prl");`,
      `  const future = new Date(Date.now() + 60_000);`,
      `  fs.utimesSync(${js(prl)}, future, future);`,
      `  process.exit(0);`,
      `}`,
      `if (args.includes("render")) { process.exit(1); }`,
      `process.exit(1);`,
    ]);
    await drawBoardImages(board, { kicadCli: newerCli });
    await expect(fs.access(prl)).resolves.toBeUndefined();
  });

  it("keeps a sidecar that existed before the run", async () => {
    const board = await writeBoard();
    const prl = path.join(path.dirname(board), "board.kicad_prl");
    await fs.writeFile(prl, "before", "utf8");
    const fake = await writeFakeCli("10.0.9", [
      ...baseCliLines(),
      okLayersLine(),
      `if (args.includes("render")) { process.exit(1); }`,
      `process.exit(1);`,
    ]);
    await drawBoardImages(board, { kicadCli: fake });
    expect(await fs.readFile(prl, "utf8")).toBe("before");
  });

  it("reports an immediate timeout before starting a command", async () => {
    const board = await writeBoard();
    const fake = await writeFakeCli("10.0.9", [`process.exit(1);`]);
    const result = await drawBoardImages(board, { kicadCli: fake, timeoutMs: 0 });
    expect(result.reasons).toContain(boardImageReason.timedOut);
  });
});

describe("drawBoardImages failure modes", () => {
  it("reports KiCad not found without throwing", async () => {
    const board = await writeBoard();
    const result = await drawBoardImages(board, { kicadCli: path.join(path.dirname(board), "no-kicad-cli") });
    expect(result.reasons).toContain(boardImageReason.kicadMissing);
    expect(result.layers).toEqual({ front: [], back: [], inner: [] });
    expect(result.photo).toEqual({});
    expect(result.outline).toBeUndefined();
    expect(result.toPicture(FRONT_PAD.x, FRONT_PAD.y, "front")).toBeUndefined();
  });

  it("reports a missing board outline while keeping the photos without coordinates", async () => {
    const noOutline = BOARD_TEXT.replace(/^\s*\(gr_rect .*Edge\.Cuts.*\)\n/mu, "");
    const board = await writeBoard(noOutline);
    const prepared = await preparedImages();
    const fake = await writeFakeCli("10.0.9", [
      ...baseCliLines(),
      okLayersLine(),
      ...copyRenderLines(prepared),
      `process.exit(1);`,
    ]);
    const result = await drawBoardImages(board, { kicadCli: fake });
    expect(result.reasons).toContain(boardImageReason.noOutline);
    expect(result.outline).toBeUndefined();
    expect(result.photo.front).toBeDefined();
    expect(result.photo.back).toBeDefined();
    expect(result.photo.front?.rect).toBeUndefined();
    expect(result.toPicture(FRONT_PAD.x, FRONT_PAD.y, "front")).toBeUndefined();
  });

  it("reports a timeout when the CLI hangs", async () => {
    const board = await writeBoard();
    const fake = await writeFakeCli("10.0.9", ["setTimeout(() => {}, 10_000);"]);
    const result = await drawBoardImages(board, { kicadCli: fake, timeoutMs: 400 });
    expect(result.reasons).toContain(boardImageReason.timedOut);
    expect(result.photo).toEqual({});
  }, 15_000);

  it("honours an abort signal during execution", async () => {
    const board = await writeBoard();
    const fake = await writeFakeCli("10.0.9", ["setTimeout(() => {}, 10_000);"]);
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 150).unref();
    await expect(drawBoardImages(board, { kicadCli: fake, signal: controller.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
  }, 15_000);

  it("reports an old KiCad version and omits the photo", async () => {
    const board = await writeBoard();
    const marker = path.join(path.dirname(board), "render-invoked");
    const fake = await writeFakeCli("8.0.9", [
      ...baseCliLines(),
      `if (args.includes("render")) { fs.writeFileSync(${js(marker)}, "render"); process.exit(1); }`,
      okLayersLine(),
      `process.exit(1);`,
    ]);
    const result = await drawBoardImages(board, { kicadCli: fake });
    expect(result.reasons).toContain(boardImageReason.kicadTooOld);
    expect(result.photo).toEqual({});
    expect(result.layers.front.length).toBeGreaterThan(0);
    await expect(fs.access(marker)).rejects.toThrow();
  });

  it("allows photo rendering when the KiCad version is unknown", async () => {
    const board = await writeBoard();
    const fake = await writeFakeCli("unknown", [
      ...baseCliLines(),
      okLayersLine(),
      `if (args.includes("render")) { process.exit(1); }`,
      `process.exit(1);`,
    ]);
    const result = await drawBoardImages(board, { kicadCli: fake });
    expect(result.reasons).not.toContain(boardImageReason.kicadTooOld);
  });
});

realCliTest("real kicad-cli board drawings", () => {
  it("maps a known front and back pad onto the drawn SVG and rendered photo within 0.2 mm", async () => {
    const board = await writeBoard();
    const result: BoardImages = await drawBoardImages(board, { kicadCli: cliPath, timeoutMs: 180_000 });
    expect(result.reasons).toEqual([]);
    expect(required(result.outline)).toMatchObject({ minX: 20, minY: 15, maxX: 50, maxY: 35 });

    const expectedGroups: BoardLayerGroup[] = ["copper", "mask", "silkscreen", "paste", "fabrication", "courtyard"];
    expect(result.layers.front.map((layer) => layer.group)).toEqual(expectedGroups);
    expect(result.layers.back.map((layer) => layer.group)).toEqual(expectedGroups);
    expect(result.layers.outline?.group).toBe("outline");

    // All SVGs of the board share one viewBox / coordinate system.
    const allLayers: BoardLayerImage[] = [
      ...result.layers.front,
      ...result.layers.back,
      required(result.layers.outline),
    ];
    const boxes = allLayers.map((layer) => viewBox(layer.svg));
    const sharedBox = required(boxes[0]);
    for (const box of boxes) expect(box).toEqual(sharedBox);

    // Layer coordinates reproduce the known pad centres in millimetres.
    const frontLayer = required(result.toPicture(FRONT_PAD.x, FRONT_PAD.y, "front"));
    const backLayer = required(result.toPicture(BACK_PAD.x, BACK_PAD.y, "back"));
    const frontSvg = required(frontLayer.layer);
    const backSvg = required(backLayer.layer);
    expect(sharedBox.x + frontSvg.x * sharedBox.w).toBeCloseTo(FRONT_PAD.x, 2);
    expect(sharedBox.y + frontSvg.y * sharedBox.h).toBeCloseTo(FRONT_PAD.y, 2);
    expect(sharedBox.x + backSvg.x * sharedBox.w).toBeCloseTo(BACK_PAD.x, 2);
    expect(sharedBox.y + backSvg.y * sharedBox.h).toBeCloseTo(BACK_PAD.y, 2);

    const front = required(result.photo.front);
    const back = required(result.photo.back);
    expect(front.width).toBeGreaterThanOrEqual(3100);
    expect(front.width).toBeLessThanOrEqual(3300);
    expect(front.png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");

    const frontImage = required(await decodeRenderedPng(front.png));
    const backImage = required(await decodeRenderedPng(back.png));
    const silhouette = required(opaqueBounds(frontImage));
    const pxPerMmX = (silhouette.maxX + 1 - silhouette.minX) / (50 - 20);
    const pxPerMmY = (silhouette.maxY + 1 - silhouette.minY) / (35 - 15);
    expect(Math.abs(pxPerMmX - pxPerMmY) / Math.max(pxPerMmX, pxPerMmY)).toBeLessThanOrEqual(0.01);

    const frontPos = required(frontLayer.photo);
    assertPhotoPad(frontImage, front, frontPos, pxPerMmX, pxPerMmY);
    const backPos = required(backLayer.photo);
    expect(backPos.x).not.toBeCloseTo(frontPos.x, 2);
    assertPhotoPad(backImage, back, backPos, pxPerMmX, pxPerMmY);
  }, 180_000);

  it("uses a renamed layer's user name file from real kicad-cli", async () => {
    const renamed = BOARD_TEXT.replace('(0 "F.Cu" signal)', '(0 "F.Cu" signal "Bestückung oben")');
    const board = await writeBoard(renamed, "StickHub.kicad_pcb");
    const result = await drawBoardImages(board, { kicadCli: cliPath, timeoutMs: 180_000 });
    expect(result.reasons).toEqual([]);
    expect(result.layers.front.find((layer) => layer.layer === "F.Cu")).toBeDefined();
  }, 180_000);
});

realCliTest("real kicad-cli board drawings (overhang and determinism)", () => {
  it("keeps photo mapping within 0.2 mm when a 3D model sticks far over the board edge", async () => {
    const dir = await makeDir();
    const modelPath = path.join(dir, "big.wrl");
    await fs.writeFile(
      modelPath,
      `#VRML V2.0 utf8
Transform {
  translation 50 0 2
  children [
    Shape {
      appearance Appearance { material Material { diffuseColor 0.8 0.1 0.1 } }
      geometry Box { size 100 8 4 }
    }
  ]
}
`,
      "utf8",
    );
    const boardPath = path.join(dir, "overhang.kicad_pcb");
    await fs.writeFile(
      boardPath,
      `(kicad_pcb
  (version 20241229)
  (generator "pcbnew")
  (generator_version "10.0")
  (general (thickness 1.6) (legacy_teardrops no))
  (paper "A4")
  (layers
    (0 "F.Cu" signal)
    (31 "B.Cu" signal)
    (34 "B.Paste" user)
    (35 "F.Paste" user)
    (36 "B.SilkS" user "B.Silkscreen")
    (37 "F.SilkS" user "F.Silkscreen")
    (38 "B.Mask" user)
    (39 "F.Mask" user)
    (44 "Edge.Cuts" user)
    (46 "B.CrtYd" user "B.Courtyard")
    (47 "F.CrtYd" user "F.Courtyard")
    (48 "B.Fab" user)
    (49 "F.Fab" user)
  )
  (setup (pad_to_mask_clearance 0))
  (net 0 "")
  (gr_rect (start 20 15) (end 50 35) (stroke (width 0.05) (type default)) (fill none) (layer "Edge.Cuts"))
  (footprint "Test:Big"
    (layer "F.Cu")
    (at 35 25)
    (attr smd)
    (fp_text reference "U1" (at 0 -3.5) (layer "F.SilkS") (effects (font (size 1 1) (thickness 0.15))))
    (fp_line (start -3 -3) (end 3 -3) (stroke (width 0.1) (type default)) (layer "F.Fab"))
    (pad "1" smd rect (at -2.7 -1.905) (size 1.5 0.6) (layers "F.Cu" "F.Paste" "F.Mask") (net 0 ""))
    (pad "2" smd rect (at -2.7 1.905) (size 1.5 0.6) (layers "F.Cu" "F.Paste" "F.Mask") (net 0 ""))
    (model "${modelPath.replaceAll("\\", "/")}"
      (offset (xyz 0 0 0)) (scale (xyz 1 1 1)) (rotate (xyz 0 0 0))
    )
  )
  (footprint "Resistor_SMD:R_0603_1608Metric"
    (layer "B.Cu")
    (at 40 30)
    (attr smd)
    (fp_text reference "R1" (at 0 -1.5) (layer "B.SilkS") (effects (font (size 1 1) (thickness 0.15))))
    (pad "1" smd rect (at -0.775 0) (size 0.8 0.95) (layers "B.Cu" "B.Paste" "B.Mask") (net 0 ""))
    (pad "2" smd rect (at 0.775 0) (size 0.8 0.95) (layers "B.Cu" "B.Paste" "B.Mask") (net 0 ""))
  )
)
`,
      "utf8",
    );

    const result = await drawBoardImages(boardPath, { kicadCli: cliPath, timeoutMs: 180_000 });
    expect(result.reasons).not.toContain(boardImageReason.photoScaleInconsistent);
    expect(result.outline).toMatchObject({ minX: 20, minY: 15, maxX: 50, maxY: 35 });

    const frontImage = await decodeRenderedPng((result.photo.front as BoardPhoto).png);
    const backImage = await decodeRenderedPng((result.photo.back as BoardPhoto).png);
    expect(frontImage).toBeDefined();
    expect(backImage).toBeDefined();
    const front = frontImage as RgbaImage;
    const back = backImage as RgbaImage;

    // The full-photo silhouette is larger than the board because the model overhangs.
    const fullSilhouette = opaqueBounds(front, 200);
    expect(fullSilhouette).toBeDefined();
    if (!fullSilhouette) throw new Error("full front silhouette missing");
    const frontRect = (result.photo.front as BoardPhoto).rect;
    expect(frontRect).toBeDefined();
    const boardWidthPx = (frontRect?.width ?? 0) * front.width;
    expect(fullSilhouette.maxX - fullSilhouette.minX + 1).toBeGreaterThan(boardWidthPx + 10);

    // Mapping uses the board-only rect, so the known pad lands within 0.2 mm.
    const boardHeightPx = (frontRect?.height ?? 0) * front.height;
    const pxPerMmX = boardWidthPx / 30;
    const pxPerMmY = boardHeightPx / 20;
    expect(Math.abs(pxPerMmX - pxPerMmY) / Math.max(pxPerMmX, pxPerMmY)).toBeLessThanOrEqual(0.01);

    const frontPos = result.toPicture(32.3, 23.095, "front")?.photo;
    const backPos = result.toPicture(BACK_PAD.x, BACK_PAD.y, "back")?.photo;
    expect(frontPos).toBeDefined();
    expect(backPos).toBeDefined();
    const frontMeasured = measurePadCenter(front, (frontPos?.x ?? 0) * front.width, (frontPos?.y ?? 0) * front.height);
    const backMeasured = measurePadCenter(back, (backPos?.x ?? 0) * back.width, (backPos?.y ?? 0) * back.height);
    expect(Math.abs(frontMeasured.x - (frontPos?.x ?? 0) * front.width) / pxPerMmX).toBeLessThan(0.2);
    expect(Math.abs(frontMeasured.y - (frontPos?.y ?? 0) * front.height) / pxPerMmY).toBeLessThan(0.2);
    expect(Math.abs(backMeasured.x - (backPos?.x ?? 0) * back.width) / pxPerMmX).toBeLessThan(0.2);
    expect(Math.abs(backMeasured.y - (backPos?.y ?? 0) * back.height) / pxPerMmY).toBeLessThan(0.2);
  }, 180_000);

  it("produces identical SVG on two runs and leaves the project folder unchanged", async () => {
    const dir = await makeDir();
    const boardPath = path.join(dir, "board.kicad_pcb");
    await fs.writeFile(boardPath, BOARD_TEXT, "utf8");
    const before = await hashDirectory(dir);

    const first = await drawBoardImages(boardPath, { kicadCli: cliPath, timeoutMs: 180_000 });
    const second = await drawBoardImages(boardPath, { kicadCli: cliPath, timeoutMs: 180_000 });

    const after = await hashDirectory(dir);
    expect(after).toEqual(before);

    const firstSvgs = [
      ...first.layers.front,
      ...first.layers.back,
      ...(first.layers.outline ? [first.layers.outline] : []),
    ].map((layer) => layer.svg);
    const secondSvgs = [
      ...second.layers.front,
      ...second.layers.back,
      ...(second.layers.outline ? [second.layers.outline] : []),
    ].map((layer) => layer.svg);
    expect(secondSvgs).toEqual(firstSvgs);
    for (const svg of firstSvgs) {
      expect(svg).not.toContain("<title");
      expect(svg).not.toContain("<desc");
      expect(svg).not.toMatch(/>\s+\n\s+</u);
    }
  }, 180_000);
});
