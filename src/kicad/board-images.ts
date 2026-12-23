import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { type ProcessResult, runProcess } from "../util/process.js";
import { boardOutlineBounds } from "./board-outline.js";
import { type Crop, sanitizeBoardSvg } from "./board-svg.js";
import { detectKicadCli } from "./cli.js";
import type { PcbOutlineBounds } from "./pcb.js";
import { opaqueBounds, readPng } from "./png-bounds.js";
import { directChildLists, findKiCadLists, listValue, parseKicadDocument } from "./project-model.js";
import { parseKicadMajor } from "./version.js";

export type BoardSide = "front" | "back";
export type BoardLayerGroup = "copper" | "mask" | "silkscreen" | "paste" | "fabrication" | "courtyard";

export interface BoardLayerImage {
  group: BoardLayerGroup | "outline";
  /** Canonical KiCad layer name, e.g. `F.Cu` or `Edge.Cuts`. */
  layer: string;
  /** Sanitized SVG sharing one coordinate system across every layer of the board. */
  svg: string;
}

export interface BoardPhoto {
  png: Buffer;
  width: number;
  height: number;
  /** Board silhouette inside the photo as 0..1 fractions; the back view is mirrored. */
  rect: { x: number; y: number; width: number; height: number };
}

export interface BoardOutline {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface BoardPicturePosition {
  /** 0..1 inside the shared layer viewBox (outline plus margin). */
  layer: { x: number; y: number };
  /** 0..1 inside the photo of the requested side; absent while the photo is missing. */
  photo?: { x: number; y: number };
}

export interface BoardImages {
  layers: { front: BoardLayerImage[]; back: BoardLayerImage[]; outline?: BoardLayerImage };
  photo: { front?: BoardPhoto; back?: BoardPhoto };
  outline?: BoardOutline;
  reasons: string[];
  toPicture(x: number, y: number, side: BoardSide): BoardPicturePosition | undefined;
}

export interface BoardImagesOptions {
  kicadCli?: string;
  signal?: AbortSignal;
  /** Total time budget for every kicad-cli invocation combined. */
  timeoutMs?: number;
}

export const boardImageReason = {
  kicadMissing: "KiCad not found",
  kicadTooOld: "KiCad version too old",
  boardUnreadable: "board file unreadable",
  noOutline: "no board outline",
  timedOut: "timed out",
  photoScaleInconsistent: "photo scale inconsistent",
} as const;

/** Every byte this module writes lives under a directory with this prefix and is removed again. */
export const boardImagesTempPrefix = "boardreadyops-images-";

export { sanitizeBoardSvg } from "./board-svg.js";
export { opaqueBounds, photoRect, readPng } from "./png-bounds.js";

const DEFAULT_TIMEOUT_MS = 120_000;
const MAX_BOARD_BYTES = 64 * 1024 * 1024;
const MAX_SVG_BYTES = 4 * 1024 * 1024;
const OUTLINE_MARGIN_MM = 4;
const PHOTO_WIDTH_PX = 1600;
const PROCESS_STDIO_LIMIT = 64 * 1024;
const PX_PER_MM_TOLERANCE = 0.01;
const ALPHA_MIN = 200;

const GROUP_LAYERS = new Map<BoardLayerGroup, { front: string; back: string }>([
  ["copper", { front: "F.Cu", back: "B.Cu" }],
  ["mask", { front: "F.Mask", back: "B.Mask" }],
  ["silkscreen", { front: "F.SilkS", back: "B.SilkS" }],
  ["paste", { front: "F.Paste", back: "B.Paste" }],
  ["fabrication", { front: "F.Fab", back: "B.Fab" }],
  ["courtyard", { front: "F.CrtYd", back: "B.CrtYd" }],
]);
const GROUP_ORDER: BoardLayerGroup[] = ["copper", "mask", "silkscreen", "paste", "fabrication", "courtyard"];
const SIDES: BoardSide[] = ["front", "back"];

/** Explicit KiCad mode-multi filename suffix candidates for each canonical layer name. */
const LAYER_FILE_NAMES = new Map<string, string[]>([
  ["F.Cu", ["F_Cu", "F_Copper", "top_layer", "Top_layer", "Top_copper"]],
  ["B.Cu", ["B_Cu", "B_Copper", "bottom_layer", "Bottom_layer", "Bottom_copper"]],
  ["F.Mask", ["F_Mask", "F_Mask_layer"]],
  ["B.Mask", ["B_Mask", "B_Mask_layer"]],
  ["F.SilkS", ["F_Silkscreen", "F_SilkS", "F_Silkscreen_layer"]],
  ["B.SilkS", ["B_Silkscreen", "B_SilkS", "B_Silkscreen_layer"]],
  ["F.Paste", ["F_Paste", "F_Paste_layer"]],
  ["B.Paste", ["B_Paste", "B_Paste_layer"]],
  ["F.Fab", ["F_Fab", "F_Fabrication"]],
  ["B.Fab", ["B_Fab", "B_Fabrication"]],
  ["F.CrtYd", ["F_Courtyard", "F_CrtYd"]],
  ["B.CrtYd", ["B_Courtyard", "B_CrtYd"]],
  ["Edge.Cuts", ["Edge_Cuts"]],
]);

interface Runner {
  run(args: string[]): Promise<ProcessResult | undefined>;
  timedOut(): boolean;
}

/**
 * Draw a board with the installed `kicad-cli`: shared-coordinate layer SVGs,
 * top/bottom photos, the Edge.Cuts bounding box and a millimetre mapping onto
 * both. Never rejects for missing analysis parts; each gap carries a reason.
 */
export async function drawBoardImages(boardFile: string, options: BoardImagesOptions = {}): Promise<BoardImages> {
  const detection = await detectKicadCli(options.kicadCli, options.signal);
  if (!detection.found || !detection.path) {
    return emptyBoardImages([boardImageReason.kicadMissing]);
  }
  const reasons: string[] = [];
  const majorVersion = parseKicadMajor(detection.version ?? "");
  // `pcb render` was introduced in KiCad 9; older releases cannot produce a photo.
  const canRender = majorVersion === undefined || majorVersion >= 9;
  if (!canRender) reasons.push(boardImageReason.kicadTooOld);

  const sidecar = await snapshotBoardSidecars(boardFile);
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), boardImagesTempPrefix));
  try {
    return await drawWithTempDir(boardFile, detection.path, tempDir, canRender, reasons, options);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    await cleanupBoardSidecars(sidecar);
  }
}

async function drawWithTempDir(
  boardFile: string,
  cliPath: string,
  tempDir: string,
  canRender: boolean,
  reasons: string[],
  options: BoardImagesOptions,
): Promise<BoardImages> {
  const boardText = await readBoardText(boardFile);
  if (boardText === undefined) {
    return emptyBoardImages([...reasons, boardImageReason.boardUnreadable]);
  }
  const parsed = parseBoardModel(boardText);
  if (!parsed) return emptyBoardImages([...reasons, boardImageReason.boardUnreadable]);

  const bounds = boardOutlineBounds(parsed.model);
  const crop = bounds ? cropViewBox(bounds) : undefined;
  if (!bounds) reasons.push(boardImageReason.noOutline);

  const runner = createRunner(cliPath, options);
  const layers = await exportLayers(boardFile, parsed.declared, crop, runner, tempDir, reasons);
  const photo = bounds && canRender ? await renderPhotos(boardFile, boardText, bounds, runner, tempDir, reasons) : {};

  if (runner.timedOut()) reasons.push(boardImageReason.timedOut);
  return buildResult(layers, photo, bounds, crop, reasons);
}

interface ParsedBoard {
  model: ReturnType<typeof parseKicadDocument>;
  declared: Set<string>;
}

function parseBoardModel(boardText: string): ParsedBoard | undefined {
  try {
    const model = parseKicadDocument(boardText, "pcb");
    return { model, declared: declaredLayers(model) };
  } catch {
    return undefined;
  }
}

function createRunner(cliPath: string, options: BoardImagesOptions): Runner {
  const budget = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const startedAt = Date.now();
  let timedOut = false;
  return {
    async run(args: string[]): Promise<ProcessResult | undefined> {
      if (timedOut) return undefined;
      const remaining = budget - (Date.now() - startedAt);
      if (remaining <= 0) {
        timedOut = true;
        return undefined;
      }
      const result = await runProcess(cliPath, args, {
        timeoutMs: remaining,
        maxStdoutBytes: PROCESS_STDIO_LIMIT,
        maxStderrBytes: PROCESS_STDIO_LIMIT,
        ...(options.signal ? { signal: options.signal } : {}),
      });
      if (result.timedOut) {
        timedOut = true;
        return undefined;
      }
      return result;
    },
    timedOut(): boolean {
      return timedOut;
    },
  };
}

function cropViewBox(bounds: PcbOutlineBounds): Crop {
  return {
    x: round3(bounds.minX - OUTLINE_MARGIN_MM),
    y: round3(bounds.minY - OUTLINE_MARGIN_MM),
    w: round3(bounds.maxX - bounds.minX + 2 * OUTLINE_MARGIN_MM),
    h: round3(bounds.maxY - bounds.minY + 2 * OUTLINE_MARGIN_MM),
  };
}

interface LayerRequest {
  group: BoardLayerGroup | "outline";
  layer: string;
  side: BoardSide | "outline";
  drillShape: "0" | "2";
}

function collectLayerRequests(declared: Set<string>): LayerRequest[] {
  const requests: LayerRequest[] = [];
  for (const group of GROUP_ORDER) {
    const pair = GROUP_LAYERS.get(group);
    if (!pair) continue;
    for (const side of SIDES) {
      const layer = side === "front" ? pair.front : pair.back;
      if (!declared.has(layer)) continue;
      requests.push({ group, layer, side, drillShape: group === "copper" ? "2" : "0" });
    }
  }
  if (declared.has("Edge.Cuts")) {
    requests.push({ group: "outline", layer: "Edge.Cuts", side: "outline", drillShape: "0" });
  }
  return requests;
}

async function exportLayers(
  boardFile: string,
  declared: Set<string>,
  crop: Crop | undefined,
  runner: Runner,
  tempDir: string,
  reasons: string[],
): Promise<BoardImages["layers"]> {
  const requests = collectLayerRequests(declared);
  const byDrill = groupByDrillShape(requests);
  for (const [drillShape, group] of byDrill.entries()) {
    await exportLayerGroup(boardFile, group, drillShape, runner, tempDir);
  }
  return readExportedLayers(requests, boardFile, crop, tempDir, reasons);
}

function groupByDrillShape(requests: LayerRequest[]): Map<string, LayerRequest[]> {
  const groups = new Map<string, LayerRequest[]>();
  for (const request of requests) {
    const existing = groups.get(request.drillShape) ?? [];
    existing.push(request);
    groups.set(request.drillShape, existing);
  }
  return groups;
}

async function exportLayerGroup(
  boardFile: string,
  requests: LayerRequest[],
  drillShape: string,
  runner: Runner,
  tempDir: string,
): Promise<void> {
  if (requests.length === 0) return;
  const layers = requests.map((request) => request.layer).join(",");
  await runner.run([
    "pcb",
    "export",
    "svg",
    "--layers",
    layers,
    "--mode-multi",
    "--page-size-mode",
    "0",
    "--exclude-drawing-sheet",
    "--theme",
    "_builtin_default",
    "--drill-shape-opt",
    drillShape,
    "--output",
    tempDir,
    boardFile,
  ]);
}

async function readExportedLayers(
  requests: LayerRequest[],
  boardFile: string,
  crop: Crop | undefined,
  tempDir: string,
  reasons: string[],
): Promise<BoardImages["layers"]> {
  const layers: BoardImages["layers"] = { front: [], back: [] };
  const stem = path.basename(boardFile, path.extname(boardFile));
  for (const request of requests) {
    const image = await readExportedLayer(request, stem, crop, tempDir, reasons);
    if (!image) continue;
    if (request.side === "front") layers.front.push(image);
    else if (request.side === "back") layers.back.push(image);
    else layers.outline = image;
  }
  return layers;
}

async function readExportedLayer(
  request: LayerRequest,
  stem: string,
  crop: Crop | undefined,
  tempDir: string,
  reasons: string[],
): Promise<BoardLayerImage | undefined> {
  const candidates = LAYER_FILE_NAMES.get(request.layer) ?? [];
  const raw = await readFirstMatchingSvg(tempDir, stem, candidates);
  if (raw === undefined) {
    reasons.push(`layer export failed (${request.layer})`);
    return undefined;
  }
  const svg = sanitizeBoardSvg(raw, `bri-${request.layer.replaceAll(/\W/gu, "_")}-`, crop);
  if (!svg) {
    reasons.push(`invalid layer SVG (${request.layer})`);
    return undefined;
  }
  return { group: request.group, layer: request.layer, svg };
}

async function readFirstMatchingSvg(tempDir: string, stem: string, candidates: string[]): Promise<string | undefined> {
  for (const candidate of candidates) {
    const raw = await readSvgFile(path.join(tempDir, `${stem}-${candidate}.svg`));
    if (raw !== undefined) return raw;
  }
  return readCaseInsensitiveSvg(tempDir, stem, candidates);
}

async function readCaseInsensitiveSvg(
  tempDir: string,
  stem: string,
  candidates: string[],
): Promise<string | undefined> {
  const wanted = new Set(candidates.map((name) => `${stem}-${name}.svg`.toLowerCase()));
  let entries: string[];
  try {
    entries = await fs.readdir(tempDir);
  } catch {
    return undefined;
  }
  for (const entry of entries) {
    if (!wanted.has(entry.toLowerCase())) continue;
    const raw = await readSvgFile(path.join(tempDir, entry));
    if (raw !== undefined) return raw;
  }
  return undefined;
}

async function readSvgFile(file: string): Promise<string | undefined> {
  try {
    const stat = await fs.stat(file);
    if (!stat.isFile() || stat.size === 0 || stat.size > MAX_SVG_BYTES) return undefined;
    return await fs.readFile(file, "utf8");
  } catch {
    return undefined;
  }
}

interface PhotoRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function renderPhotos(
  boardFile: string,
  boardText: string,
  bounds: PcbOutlineBounds,
  runner: Runner,
  tempDir: string,
  reasons: string[],
): Promise<{ front?: BoardPhoto; back?: BoardPhoto }> {
  const frontPng = path.join(tempDir, "photo-front.png");
  const backPng = path.join(tempDir, "photo-back.png");
  const [frontOk, backOk] = await Promise.all([
    renderPhoto(boardFile, frontPng, "top", PHOTO_WIDTH_PX, undefined, "high", runner, reasons, "front"),
    renderPhoto(boardFile, backPng, "bottom", PHOTO_WIDTH_PX, undefined, "high", runner, reasons, "back"),
  ]);

  const frontImage = frontOk ? await readPng(frontPng) : undefined;
  const backImage = backOk ? await readPng(backPng) : undefined;
  if (frontOk && !frontImage) reasons.push("invalid render image (front)");
  if (backOk && !backImage) reasons.push("invalid render image (back)");

  const reference = frontImage ?? backImage;
  const rect = await renderBoardOnlyRect(boardText, reference, bounds, runner, tempDir, reasons);
  if (!rect) {
    return {};
  }

  const photo: { front?: BoardPhoto; back?: BoardPhoto } = {};
  if (frontImage) {
    const png = await fs.readFile(frontPng).catch(() => undefined);
    if (png)
      photo.front = {
        png,
        width: frontImage.width,
        height: frontImage.height,
        rect: toPhotoRect(rect, frontImage, false),
      };
  }
  if (backImage) {
    const png = await fs.readFile(backPng).catch(() => undefined);
    if (png)
      photo.back = { png, width: backImage.width, height: backImage.height, rect: toPhotoRect(rect, backImage, true) };
  }
  return photo;
}

async function renderPhoto(
  boardFile: string,
  output: string,
  side: "top" | "bottom",
  width: number,
  height: number | undefined,
  quality: "high" | "basic",
  runner: Runner,
  reasons: string[],
  label: string,
): Promise<boolean> {
  const args = [
    "pcb",
    "render",
    "--output",
    output,
    "--width",
    String(width),
    ...(height === undefined ? [] : ["--height", String(height)]),
    "--side",
    side,
    "--background",
    "transparent",
    "--quality",
    quality,
    boardFile,
  ];
  const result = await runner.run(args);
  if (!result) return false;
  if (result.code === 0) return true;
  reasons.push(photoFailureReason(label, result.stderr));
  return false;
}

function photoFailureReason(side: string, stderr: string): string {
  const missing3d = /3d\s*model|opengl|3d\s*render|raytrac/iu.test(stderr);
  if (missing3d) return `photo render failed (${side}): 3D models or renderer unavailable`;
  return `photo render failed (${side})`;
}

async function renderBoardOnlyRect(
  boardText: string,
  reference: { width: number; height: number } | undefined,
  bounds: PcbOutlineBounds,
  runner: Runner,
  tempDir: string,
  reasons: string[],
): Promise<PhotoRect | undefined> {
  if (!reference) return undefined;
  const bareBoard = path.join(tempDir, "board-bare.kicad_pcb");
  const stripped = stripTopLevelFootprints(boardText);
  await fs.writeFile(bareBoard, stripped, "utf8");
  const output = path.join(tempDir, "photo-bare.png");
  // Same width as the photos; omit height so KiCad keeps the same camera.
  const ok = await renderPhoto(
    bareBoard,
    output,
    "top",
    PHOTO_WIDTH_PX,
    undefined,
    "basic",
    runner,
    reasons,
    "outline",
  );
  if (!ok) return undefined;
  const image = await readPng(output);
  if (!image) {
    reasons.push("invalid render image (outline)");
    return undefined;
  }
  const box = opaqueBounds(image, ALPHA_MIN);
  if (!box) {
    reasons.push("no board outline");
    return undefined;
  }
  const rect = {
    x: box.minX / image.width,
    y: box.minY / image.height,
    width: (box.maxX + 1 - box.minX) / image.width,
    height: (box.maxY + 1 - box.minY) / image.height,
  };
  const scaleReason = scaleMismatchReason(rect, image, bounds);
  if (scaleReason) {
    reasons.push(scaleReason);
    return undefined;
  }
  return rect;
}

function toPhotoRect(rect: PhotoRect, _image: { width: number; height: number }, _mirrorX: boolean): PhotoRect {
  // Same board rectangle for both sides; back mapping mirrors the fraction.
  return rect;
}

function scaleMismatchReason(
  rect: PhotoRect,
  image: { width: number; height: number },
  bounds: PcbOutlineBounds,
): string | undefined {
  const boardWidthMm = bounds.maxX - bounds.minX;
  const boardHeightMm = bounds.maxY - bounds.minY;
  if (boardWidthMm <= 0 || boardHeightMm <= 0) return boardImageReason.photoScaleInconsistent;
  const pxPerMmX = (rect.width * image.width) / boardWidthMm;
  const pxPerMmY = (rect.height * image.height) / boardHeightMm;
  const denom = Math.max(pxPerMmX, pxPerMmY);
  if (denom <= 0) return boardImageReason.photoScaleInconsistent;
  const diff = Math.abs(pxPerMmX - pxPerMmY) / denom;
  if (diff > PX_PER_MM_TOLERANCE) return boardImageReason.photoScaleInconsistent;
  return undefined;
}

function stripTopLevelFootprints(boardText: string): string {
  const out: string[] = [];
  let index = 0;
  let depth = 0;
  let quote: '"' | undefined;
  let escaped = false;
  while (index < boardText.length) {
    const char = boardText[index] ?? "";
    if (quote) {
      out.push(char);
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === quote) {
        quote = undefined;
      }
      index += 1;
      continue;
    }
    if (char === '"') {
      quote = '"';
      out.push(char);
      index += 1;
      continue;
    }
    if (char === "(") {
      if (depth === 1 && isFootprintStart(boardText, index)) {
        index = skipSExpr(boardText, index);
        continue;
      }
      depth += 1;
      out.push(char);
      index += 1;
      continue;
    }
    if (char === ")") {
      depth = Math.max(0, depth - 1);
      out.push(char);
      index += 1;
      continue;
    }
    out.push(char);
    index += 1;
  }
  return out.join("");
}

function isFootprintStart(text: string, index: number): boolean {
  return text.startsWith("(footprint", index) || text.startsWith("(module", index);
}

function skipSExpr(text: string, start: number): number {
  let depth = 0;
  let quote: '"' | undefined;
  let escaped = false;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index] ?? "";
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === quote) {
        quote = undefined;
      }
      continue;
    }
    if (char === '"') {
      quote = '"';
      continue;
    }
    if (char === "(") depth += 1;
    if (char === ")") {
      depth -= 1;
      if (depth === 0) return index + 1;
    }
  }
  return text.length;
}

function buildResult(
  layers: BoardImages["layers"],
  photo: { front?: BoardPhoto; back?: BoardPhoto },
  bounds: PcbOutlineBounds | undefined,
  crop: Crop | undefined,
  reasons: string[],
): BoardImages {
  const outline = bounds ? { minX: bounds.minX, minY: bounds.minY, maxX: bounds.maxX, maxY: bounds.maxY } : undefined;
  return {
    layers,
    photo,
    ...(outline ? { outline } : {}),
    reasons: uniqueStrings(reasons),
    toPicture: (x: number, y: number, side: BoardSide) => toPicture(x, y, side, bounds, crop, photo),
  };
}

function toPicture(
  x: number,
  y: number,
  side: BoardSide,
  bounds: PcbOutlineBounds | undefined,
  crop: Crop | undefined,
  photo: { front?: BoardPhoto; back?: BoardPhoto },
): BoardPicturePosition | undefined {
  if (!bounds || !crop) return undefined;
  const position: BoardPicturePosition = {
    layer: { x: (x - crop.x) / crop.w, y: (y - crop.y) / crop.h },
  };
  const current = side === "front" ? photo.front : photo.back;
  const photoPosition = photoPositionFor(current, side, x, y, bounds);
  if (photoPosition) position.photo = photoPosition;
  return position;
}

function photoPositionFor(
  photo: BoardPhoto | undefined,
  side: BoardSide,
  x: number,
  y: number,
  bounds: PcbOutlineBounds,
): { x: number; y: number } | undefined {
  if (!photo) return undefined;
  const widthMm = bounds.maxX - bounds.minX;
  const heightMm = bounds.maxY - bounds.minY;
  if (widthMm <= 0 || heightMm <= 0) return undefined;
  const fractionX = (x - bounds.minX) / widthMm;
  const fractionY = (y - bounds.minY) / heightMm;
  return {
    x: photo.rect.x + (side === "front" ? fractionX : 1 - fractionX) * photo.rect.width,
    y: photo.rect.y + fractionY * photo.rect.height,
  };
}

interface BoardSidecars {
  prl: string;
  existed: boolean;
}

async function snapshotBoardSidecars(boardFile: string): Promise<BoardSidecars> {
  const dir = path.dirname(boardFile);
  const stem = path.basename(boardFile, path.extname(boardFile));
  const prl = path.join(dir, `${stem}.kicad_prl`);
  let existed = false;
  try {
    await fs.access(prl);
    existed = true;
  } catch {
    existed = false;
  }
  return { prl, existed };
}

async function cleanupBoardSidecars(sidecar: BoardSidecars): Promise<void> {
  if (sidecar.existed) return;
  await fs.rm(sidecar.prl, { force: true }).catch(() => undefined);
}

function emptyBoardImages(reasons: string[]): BoardImages {
  return {
    layers: { front: [], back: [] },
    photo: {},
    reasons: uniqueStrings(reasons),
    toPicture: () => undefined,
  };
}

async function readBoardText(boardFile: string): Promise<string | undefined> {
  try {
    const stat = await fs.stat(boardFile);
    if (!stat.isFile() || stat.size > MAX_BOARD_BYTES) return undefined;
    return await fs.readFile(boardFile, "utf8");
  } catch {
    return undefined;
  }
}

function declaredLayers(model: ReturnType<typeof parseKicadDocument>): Set<string> {
  const block = findKiCadLists(model, "layers").at(0);
  if (!block) return new Set();
  return new Set(
    directChildLists(block)
      .map((entry) => listValue(entry, 1))
      .filter((name): name is string => Boolean(name)),
  );
}

function round3(value: number): number {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)];
}
