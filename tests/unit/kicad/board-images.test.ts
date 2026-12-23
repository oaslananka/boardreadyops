import fsSync from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { inflateSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  type BoardImages,
  type BoardLayerGroup,
  type BoardLayerImage,
  type BoardOutline,
  type BoardPhoto,
  type BoardPicturePosition,
  type BoardSide,
  boardImageReason,
  boardImagesTempPrefix,
  drawBoardImages,
  sanitizeBoardSvg,
} from "../../../src/kicad/board-images.js";
import { detectKicadCli } from "../../../src/kicad/cli.js";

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

const LAYER_FILE_NAMES: Record<string, string> = {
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

/** Fake CLI: answers `version` and delegates everything else to a node script body. */
async function writeFakeCli(version: string, body: string): Promise<string> {
  const dir = await makeDir();
  const file = path.join(dir, "kicad-cli");
  const layerMap = JSON.stringify(LAYER_FILE_NAMES);
  await fs.writeFile(
    file,
    `#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
const args = process.argv.slice(2);
const layerMap = ${layerMap};
if (args[0] === "version" || args[0] === "--version") { process.stdout.write(${JSON.stringify(`Version: ${version}\n`)}); process.exit(0); }
function arg(name) { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; }
${body}
`,
    "utf8",
  );
  await fs.chmod(file, 0o755);
  return file;
}

interface RgbaImage {
  width: number;
  height: number;
  data: Buffer;
}

/** Minimal decoder for the non-interlaced 8-bit RGBA PNG that kicad-cli emits. */
function decodePng(buffer: Buffer): RgbaImage | undefined {
  let offset = 8;
  let width = 0;
  let height = 0;
  const idat: Buffer[] = [];
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("latin1", offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      if (data[8] !== 8 || data[9] !== 6 || data[12] !== 0) return undefined;
    } else if (type === "IDAT") {
      idat.push(data);
    } else if (type === "IEND") {
      break;
    }
    offset += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)] ?? 255;
    const row = raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
    const previous = y > 0 ? out.subarray((y - 1) * stride, y * stride) : undefined;
    const current = out.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x += 1) {
      const left = x >= 4 ? (current[x - 4] ?? 0) : 0;
      const up = previous ? (previous[x] ?? 0) : 0;
      const upLeft = previous && x >= 4 ? (previous[x - 4] ?? 0) : 0;
      let value = row[x] ?? 0;
      if (filter === 1) value = (value + left) & 0xff;
      else if (filter === 2) value = (value + up) & 0xff;
      else if (filter === 3) value = (value + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) {
        const estimate = left + up - upLeft;
        const dl = Math.abs(estimate - left);
        const du = Math.abs(estimate - up);
        const dul = Math.abs(estimate - upLeft);
        value = (value + (dl <= du && dl <= dul ? left : du <= dul ? up : upLeft)) & 0xff;
      } else if (filter !== 0) {
        return undefined;
      }
      current[x] = value;
    }
  }
  return { width, height, data: out };
}

function opaqueBounds(image: RgbaImage, alphaMin = 200): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      if ((image.data[(y * image.width + x) * 4 + 3] ?? 0) >= alphaMin) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  return { minX, minY, maxX, maxY };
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

describe("sanitizeBoardSvg", () => {
  it("removes scripts, foreign content, event attributes and external references, and prefixes ids", () => {
    const raw = `<?xml version="1.0" standalone="no"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<?xml-stylesheet href="https://evil.example/style.css"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="0 0 100 100" width="100mm" height="100mm" onload="alert(1)">
  <title>board layer</title>
  <desc>2026-01-01 export</desc>
  <g id="grp1" onclick="alert(2)" style="fill: url(https://evil.example/x); stroke: #ff0000">
    <path d="M 1 2 L 3 4" />
    <text x="1" y="2" font-size="1">R1 &amp; C1</text>
    <script>alert(3)</script>
    <foreignObject><div xmlns="http://www.w3.org/1999/xhtml">unsafe</div></foreignObject>
    <image xlink:href="https://evil.example/p.png" />
    <a href="javascript:alert(4)"><rect x="1" y="1" width="2" height="2" /></a>
    <use href="#grp1" />
  </g>
</svg>`;
    const clean = sanitizeBoardSvg(raw, "bri-F_Cu-", { x: 16, y: 11, w: 38, h: 28 });
    expect(clean).toBeDefined();
    expect(clean).toContain('<g id="bri-F_Cu-grp1"');
    expect(clean).toContain('<path d="M 1 2 L 3 4"');
    expect(clean).toContain("R1 &amp; C1");
    expect(clean).toContain('viewBox="16 11 38 28"');
    expect(clean).not.toMatch(
      /<script|foreignObject|<image|<use|<a |onload|onclick|href|xlink|url\(|javascript:|<!DOCTYPE|<xml-stylesheet|inkscape|<title|<desc/iu,
    );
  });

  it("keeps every layer id distinct when given layer-specific prefixes", () => {
    const raw = '<svg viewBox="0 0 4 4"><g id="pad1"><path d="M 0 0 L 1 1"/></g></svg>';
    expect(sanitizeBoardSvg(raw, "bri-F_Cu-")).toContain('id="bri-F_Cu-pad1"');
    expect(sanitizeBoardSvg(raw, "bri-B_Cu-")).toContain('id="bri-B_Cu-pad1"');
  });

  it("drops whitespace-only text nodes but keeps real labels", () => {
    const raw = `<svg viewBox="0 0 4 4">
      <g>
        <text x="1" y="2">U1</text>
      </g>
    </svg>`;
    const clean = sanitizeBoardSvg(raw, "bri-F_Cu-");
    expect(clean).toBeDefined();
    expect(clean).toContain(">U1<");
    expect(clean).not.toMatch(/>\s+\n\s+</u);
  });
});

describe("drawBoardImages failure modes", () => {
  it("reports KiCad not found without throwing", async () => {
    const board = await writeBoard();
    const result = await drawBoardImages(board, { kicadCli: path.join(path.dirname(board), "no-kicad-cli") });
    expect(result.reasons).toContain(boardImageReason.kicadMissing);
    expect(result.layers).toEqual({ front: [], back: [] });
    expect(result.photo).toEqual({});
    expect(result.outline).toBeUndefined();
    expect(result.toPicture(FRONT_PAD.x, FRONT_PAD.y, "front")).toBeUndefined();
  });

  it("reports a missing board outline and omits the photo and coordinates", async () => {
    const noOutline = BOARD_TEXT.replace(/^\s*\(gr_rect .*Edge\.Cuts.*\)\n/mu, "");
    const board = await writeBoard(noOutline);
    const fake = await writeFakeCli(
      "10.0.9",
      `
const out = arg("--output");
const layers = (arg("--layers") || "").split(",").filter(Boolean);
if (args.includes("svg") && args.includes("--mode-multi")) {
  const stem = path.basename(args[args.length - 1], path.extname(args[args.length - 1]));
  for (const layer of layers) {
    const suffix = layerMap[layer];
    if (!suffix) continue;
    fs.writeFileSync(path.join(out, stem + "-" + suffix + ".svg"), '<svg viewBox="0 0 10 10"><path d="M 0 0 L 1 1"/></svg>');
  }
  process.exit(0);
}
if (args.includes("render")) { process.exit(1); }
process.exit(1);
`,
    );
    const result = await drawBoardImages(board, { kicadCli: fake });
    expect(result.reasons).toContain(boardImageReason.noOutline);
    expect(result.outline).toBeUndefined();
    expect(result.photo).toEqual({});
    expect(result.toPicture(FRONT_PAD.x, FRONT_PAD.y, "front")).toBeUndefined();
  });

  it("reports a timeout when the CLI hangs", async () => {
    const board = await writeBoard();
    const fake = await writeFakeCli("10.0.9", "setTimeout(() => {}, 10_000);");
    const result = await drawBoardImages(board, { kicadCli: fake, timeoutMs: 400 });
    expect(result.reasons).toContain(boardImageReason.timedOut);
    expect(result.photo).toEqual({});
  }, 15_000);

  it("honours an abort signal during execution", async () => {
    const board = await writeBoard();
    const fake = await writeFakeCli("10.0.9", "setTimeout(() => {}, 10_000);");
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 150).unref();
    await expect(drawBoardImages(board, { kicadCli: fake, signal: controller.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
  }, 15_000);

  it("reports an old KiCad version and omits the photo", async () => {
    const board = await writeBoard();
    const marker = path.join(path.dirname(board), "render-invoked");
    const fake = await writeFakeCli(
      "8.0.9",
      `
if (args.includes("render")) { fs.writeFileSync(${JSON.stringify("")} + ${JSON.stringify("")}, ""); fs.writeFileSync(${JSON.stringify(marker)}, "render"); process.exit(1); }
const out = arg("--output");
const layers = (arg("--layers") || "").split(",").filter(Boolean);
if (args.includes("svg") && args.includes("--mode-multi")) {
  const stem = path.basename(args[args.length - 1], path.extname(args[args.length - 1]));
  for (const layer of layers) {
    const suffix = layerMap[layer];
    if (!suffix) continue;
    fs.writeFileSync(path.join(out, stem + "-" + suffix + ".svg"), '<svg viewBox="0 0 10 10"><path d="M 0 0 L 1 1"/></svg>');
  }
  process.exit(0);
}
process.exit(1);
`,
    );
    const result = await drawBoardImages(board, { kicadCli: fake });
    expect(result.reasons).toContain(boardImageReason.kicadTooOld);
    expect(result.photo).toEqual({});
    expect(result.layers.front.length).toBeGreaterThan(0);
    await expect(fs.access(marker)).rejects.toThrow();
  });
});

realCliTest("real kicad-cli board drawings", () => {
  it("maps a known front and back pad onto the drawn SVG and rendered photo within 0.2 mm", async () => {
    const board = await writeBoard();
    const result: BoardImages = await drawBoardImages(board, {
      kicadCli: cliPath,
      timeoutMs: 180_000,
    });
    expect(result.reasons).toEqual([]);
    const outline: BoardOutline | undefined = result.outline;
    expect(outline).toMatchObject({ minX: 20, minY: 15, maxX: 50, maxY: 35 });
    const expectedGroups: BoardLayerGroup[] = ["copper", "mask", "silkscreen", "paste", "fabrication", "courtyard"];
    expect(result.layers.front.map((layer) => layer.group)).toEqual(expectedGroups);
    expect(result.layers.back.map((layer) => layer.group)).toEqual(expectedGroups);
    expect(result.layers.outline?.group).toBe("outline");

    // All SVGs of the board share one viewBox / coordinate system.
    const allLayers: BoardLayerImage[] = [
      ...result.layers.front,
      ...result.layers.back,
      ...(result.layers.outline ? [result.layers.outline] : []),
    ];
    const boxes = allLayers.map((layer) => viewBox(layer.svg));
    const sharedBox = boxes[0];
    expect(sharedBox).toBeDefined();
    for (const box of boxes) expect(box).toEqual(sharedBox);

    // Layer coordinates reproduce the known pad centres in millimetres.
    const frontSide: BoardSide = "front";
    const backSide: BoardSide = "back";
    const frontLayer: BoardPicturePosition | undefined = result.toPicture(FRONT_PAD.x, FRONT_PAD.y, frontSide);
    const backLayer: BoardPicturePosition | undefined = result.toPicture(BACK_PAD.x, BACK_PAD.y, backSide);
    expect(frontLayer?.layer).toBeDefined();
    expect(backLayer?.layer).toBeDefined();
    expect((sharedBox?.x ?? 0) + (frontLayer?.layer.x ?? 0) * (sharedBox?.w ?? 0)).toBeCloseTo(FRONT_PAD.x, 2);
    expect((sharedBox?.y ?? 0) + (frontLayer?.layer.y ?? 0) * (sharedBox?.h ?? 0)).toBeCloseTo(FRONT_PAD.y, 2);
    expect((sharedBox?.x ?? 0) + (backLayer?.layer.x ?? 0) * (sharedBox?.w ?? 0)).toBeCloseTo(BACK_PAD.x, 2);
    expect((sharedBox?.y ?? 0) + (backLayer?.layer.y ?? 0) * (sharedBox?.h ?? 0)).toBeCloseTo(BACK_PAD.y, 2);

    expect(result.photo.front).toBeDefined();
    expect(result.photo.back).toBeDefined();
    const front = result.photo.front as BoardPhoto;
    const back = result.photo.back as BoardPhoto;
    expect(front.width).toBeGreaterThanOrEqual(1500);
    expect(front.width).toBeLessThanOrEqual(1650);
    expect(front.png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");

    const frontImage = decodePng(front.png);
    const backImage = decodePng(back.png);
    expect(frontImage).toBeDefined();
    expect(backImage).toBeDefined();
    const silhouette = opaqueBounds(frontImage as RgbaImage);
    const boardWidthPx = silhouette.maxX + 1 - silhouette.minX;
    const boardHeightPx = silhouette.maxY + 1 - silhouette.minY;
    const pxPerMmX = boardWidthPx / (50 - 20);
    const pxPerMmY = boardHeightPx / (35 - 15);

    // Photo scale is consistent in x and y (within 1%).
    expect(Math.abs(pxPerMmX - pxPerMmY) / Math.max(pxPerMmX, pxPerMmY)).toBeLessThanOrEqual(0.01);

    // Front pad centre measured from real rendered pixels.
    const frontPos = frontLayer?.photo;
    expect(frontPos).toBeDefined();
    const frontMeasured = measurePadCenter(
      frontImage as RgbaImage,
      (frontPos?.x ?? 0) * front.width,
      (frontPos?.y ?? 0) * front.height,
    );
    expect(Math.abs(frontMeasured.x - (frontPos?.x ?? 0) * front.width) / pxPerMmX).toBeLessThan(0.2);
    expect(Math.abs(frontMeasured.y - (frontPos?.y ?? 0) * front.height) / pxPerMmY).toBeLessThan(0.2);

    // Back pad centre, mirrored on the bottom view, measured from real pixels.
    const backPos = backLayer?.photo;
    expect(backPos).toBeDefined();
    expect(backPos?.x).not.toBeCloseTo(frontPos?.x ?? 0, 2);
    const backMeasured = measurePadCenter(
      backImage as RgbaImage,
      (backPos?.x ?? 0) * back.width,
      (backPos?.y ?? 0) * back.height,
    );
    expect(Math.abs(backMeasured.x - (backPos?.x ?? 0) * back.width) / pxPerMmX).toBeLessThan(0.2);
    expect(Math.abs(backMeasured.y - (backPos?.y ?? 0) * back.height) / pxPerMmY).toBeLessThan(0.2);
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

    const frontImage = decodePng((result.photo.front as BoardPhoto).png);
    const backImage = decodePng((result.photo.back as BoardPhoto).png);
    expect(frontImage).toBeDefined();
    expect(backImage).toBeDefined();
    const front = frontImage as RgbaImage;
    const back = backImage as RgbaImage;

    // The full-photo silhouette is larger than the board because the model overhangs.
    const fullSilhouette = opaqueBounds(front, 200);
    const boardRectWidthPx = (result.photo.front as BoardPhoto).rect.width * front.width;
    expect(fullSilhouette.maxX - fullSilhouette.minX + 1).toBeGreaterThan(boardRectWidthPx + 10);

    // Mapping uses the board-only rect, so the known pad lands within 0.2 mm.
    const boardWidthPx = boardRectWidthPx;
    const boardHeightPx = (result.photo.front as BoardPhoto).rect.height * front.height;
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
