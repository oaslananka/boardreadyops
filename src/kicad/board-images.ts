import path from "node:path";
import { settleAll } from "../util/async.js";
import {
  createTempDirectory,
  fileMtimeMs,
  pathExists,
  readTextFileLimited,
  removeFile,
  removePath,
  writeTextFile,
} from "../util/fs.js";
import { type ProcessResult, runProcess } from "../util/process.js";
import { boardOutlineBounds } from "./board-outline.js";
import { type Crop, sanitizeBoardSvg } from "./board-svg.js";
import { detectKicadCli } from "./cli.js";
import type { PcbOutlineBounds } from "./pcb.js";
import { opaqueBounds, type PngAsset, readPng, readPngAsset } from "./png-bounds.js";
import {
  directChildLists,
  findKiCadLists,
  type KiCadDocumentModel,
  listValue,
  parseKicadDocument,
} from "./project-model.js";
import { type SexprListNode, sexprHead } from "./sexpr.js";
import { parseKicadMajor } from "./version.js";

type BoardSide = "front" | "back";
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
  /** Board silhouette inside the photo as 0..1 fractions; absent when it cannot be measured. */
  rect?: { x: number; y: number; width: number; height: number };
}

interface BoardOutline {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface BoardPicturePosition {
  /** 0..1 inside the shared layer viewBox (outline plus margin). */
  layer: { x: number; y: number };
  /** 0..1 inside the photo of the requested side; absent while the photo is missing. */
  photo?: { x: number; y: number };
}

export interface BoardImages {
  layers: {
    front: BoardLayerImage[];
    back: BoardLayerImage[];
    /** Inner copper from the front to the back. */
    inner: BoardLayerImage[];
    outline?: BoardLayerImage;
  };
  photo: { front?: BoardPhoto; back?: BoardPhoto };
  outline?: BoardOutline;
  /** Version of the KiCad that drew the board. */
  kicadVersion?: string;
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

const DEFAULT_TIMEOUT_MS = 120_000;
const MAX_BOARD_BYTES = 64 * 1024 * 1024;
const MAX_SVG_BYTES = 4 * 1024 * 1024;
const OUTLINE_MARGIN_MM = 4;
/** Connectors reach over the left and right edge more often, so there is more room at the sides. */
const OUTLINE_SIDE_MARGIN_MM = 7;
const INNER_COPPER = /^In\d+\.Cu$/u;
/** The better qualities of KiCad add a floor shadow around the board and take several times as long. */
const PHOTO_QUALITY = "basic";
const PHOTO_WIDTH_PX = 3200;
const PHOTO_HEIGHT_PX = 1800;
const PROCESS_STDIO_LIMIT = 64 * 1024;
const PX_PER_MM_TOLERANCE = 0.01;
const ALPHA_MIN = 200;
const BYTES_PER_MB = 1024 * 1024;

const LAYER_GROUPS: { group: BoardLayerGroup; front: string; back: string }[] = [
  { group: "copper", front: "F.Cu", back: "B.Cu" },
  { group: "mask", front: "F.Mask", back: "B.Mask" },
  { group: "silkscreen", front: "F.SilkS", back: "B.SilkS" },
  { group: "paste", front: "F.Paste", back: "B.Paste" },
  { group: "fabrication", front: "F.Fab", back: "B.Fab" },
  { group: "courtyard", front: "F.CrtYd", back: "B.CrtYd" },
];

/** KiCad 10 mode-multi filename suffixes when a board does not name its layers. */
const DEFAULT_LAYER_FILE_NAMES = new Map<string, string>([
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
]);
const LAYER_FILE_UNSAFE = new Set([".", "/", "\\", ":", "*", "?", '"', "<", ">", "|", "%"]);

interface Runner {
  run(args: string[]): Promise<ProcessResult | undefined>;
  timedOut(): boolean;
  lastCommandAt(): number | undefined;
}

/** Layer user names become filenames; KiCad replaces these characters with underscores. */
export function layerFileSuffix(layer: string, userName?: string): string {
  const base = userName && userName.length > 0 ? userName : (DEFAULT_LAYER_FILE_NAMES.get(layer) ?? layer);
  let out = "";
  for (const char of base) out += LAYER_FILE_UNSAFE.has(char) ? "_" : char;
  return out;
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
  const runner = createRunner(detection.path, options);
  const tempDir = await createTempDirectory(boardImagesTempPrefix);
  try {
    const images = await drawWithTempDir({ boardFile, tempDir, canRender, reasons, runner });
    return detection.version ? { ...images, kicadVersion: detection.version } : images;
  } finally {
    await removePath(tempDir);
    await cleanupBoardSidecars(sidecar, runner.lastCommandAt());
  }
}

interface DrawContext {
  boardFile: string;
  tempDir: string;
  canRender: boolean;
  reasons: string[];
  runner: Runner;
}

async function drawWithTempDir(context: DrawContext): Promise<BoardImages> {
  const { boardFile, tempDir, canRender, reasons, runner } = context;
  const boardRead = await readTextFileLimited(boardFile, MAX_BOARD_BYTES);
  if (boardRead.status === "tooLarge") {
    return emptyBoardImages([...reasons, boardTooLargeReason(boardRead.bytes)]);
  }
  if (boardRead.status !== "ok") {
    return emptyBoardImages([...reasons, boardImageReason.boardUnreadable]);
  }
  const parsed = parseBoardModel(boardRead.value);
  if (!parsed) return emptyBoardImages([...reasons, boardImageReason.boardUnreadable]);

  const bounds = boardOutlineBounds(parsed.model);
  const crop = bounds ? cropViewBox(bounds) : undefined;
  if (!bounds) reasons.push(boardImageReason.noOutline);

  // Reasons keep their order although both parts run at the same time.
  const layerReasons: string[] = [];
  const photoReasons: string[] = [];
  const [layers, photo] = await settleAll([
    exportLayers({ boardFile, declared: parsed.declared, crop, runner, tempDir, reasons: layerReasons }),
    canRender
      ? renderPhotos({
          boardFile,
          boardText: boardRead.value,
          root: parsed.model.root,
          bounds,
          runner,
          tempDir,
          reasons: photoReasons,
        })
      : Promise.resolve({}),
  ]);
  reasons.push(...layerReasons, ...photoReasons);

  if (runner.timedOut()) reasons.push(boardImageReason.timedOut);
  return buildResult(layers, photo, bounds, crop, reasons);
}

interface ParsedBoard {
  model: KiCadDocumentModel;
  declared: Map<string, string | undefined>;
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
  let lastAt: number | undefined;
  return {
    async run(args: string[]): Promise<ProcessResult | undefined> {
      if (timedOut) return undefined;
      const remaining = budget - (Date.now() - startedAt);
      if (remaining <= 0) {
        timedOut = true;
        return undefined;
      }
      try {
        const result = await runProcess(cliPath, args, {
          timeoutMs: remaining,
          maxStdoutBytes: PROCESS_STDIO_LIMIT,
          maxStderrBytes: PROCESS_STDIO_LIMIT,
          ...(options.signal ? { signal: options.signal } : {}),
        });
        lastAt = Date.now();
        if (result.timedOut) {
          timedOut = true;
          return undefined;
        }
        return result;
      } catch (error) {
        lastAt = Date.now();
        throw error;
      }
    },
    timedOut(): boolean {
      return timedOut;
    },
    lastCommandAt(): number | undefined {
      return lastAt;
    },
  };
}

/** The area that every drawing of a board shows. It has the same middle as the board. */
export function cropViewBox(bounds: PcbOutlineBounds): Crop {
  return {
    x: round3(bounds.minX - OUTLINE_SIDE_MARGIN_MM),
    y: round3(bounds.minY - OUTLINE_MARGIN_MM),
    w: round3(bounds.maxX - bounds.minX + 2 * OUTLINE_SIDE_MARGIN_MM),
    h: round3(bounds.maxY - bounds.minY + 2 * OUTLINE_MARGIN_MM),
  };
}

interface LayerRequest {
  group: BoardLayerGroup | "outline";
  layer: string;
  side: BoardSide | "inner" | "outline";
  drillShape: "0" | "2";
  fileSuffix: string;
}

function collectLayerRequests(declared: Map<string, string | undefined>): LayerRequest[] {
  const requests: LayerRequest[] = [];
  for (const { group, front, back } of LAYER_GROUPS) {
    const drillShape = group === "copper" ? "2" : "0";
    const sides = [
      layerRequest(group, front, "front", declared, drillShape),
      layerRequest(group, back, "back", declared, drillShape),
    ];
    requests.push(...sides.filter((request) => declared.has(request.layer)));
  }
  for (const layer of declared.keys()) {
    if (INNER_COPPER.test(layer)) requests.push(layerRequest("copper", layer, "inner", declared, "2"));
  }
  if (declared.has("Edge.Cuts")) {
    requests.push(layerRequest("outline", "Edge.Cuts", "outline", declared, "0"));
  }
  return requests;
}

function layerRequest(
  group: BoardLayerGroup | "outline",
  layer: string,
  side: LayerRequest["side"],
  declared: Map<string, string | undefined>,
  drillShape: "0" | "2",
): LayerRequest {
  return { group, layer, side, drillShape, fileSuffix: layerFileSuffix(layer, declared.get(layer)) };
}

interface LayerExportContext {
  boardFile: string;
  declared: Map<string, string | undefined>;
  crop: Crop | undefined;
  runner: Runner;
  tempDir: string;
  reasons: string[];
}

async function exportLayers(context: LayerExportContext): Promise<BoardImages["layers"]> {
  const requests = collectLayerRequests(context.declared);
  const byDrill = groupByDrillShape(requests);
  for (const [drillShape, group] of byDrill.entries()) {
    await exportLayerGroup({
      boardFile: context.boardFile,
      requests: group,
      drillShape,
      runner: context.runner,
      tempDir: context.tempDir,
    });
  }
  return readExportedLayers({
    requests,
    boardFile: context.boardFile,
    crop: context.crop,
    tempDir: context.tempDir,
    reasons: context.reasons,
  });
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

interface LayerGroupContext {
  boardFile: string;
  requests: LayerRequest[];
  drillShape: string;
  runner: Runner;
  tempDir: string;
}

async function exportLayerGroup(context: LayerGroupContext): Promise<void> {
  const layers = context.requests.map((request) => request.layer).join(",");
  await context.runner.run([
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
    context.drillShape,
    "--output",
    context.tempDir,
    context.boardFile,
  ]);
}

interface ReadLayersContext {
  requests: LayerRequest[];
  boardFile: string;
  crop: Crop | undefined;
  tempDir: string;
  reasons: string[];
}

async function readExportedLayers(context: ReadLayersContext): Promise<BoardImages["layers"]> {
  const layers: BoardImages["layers"] = { front: [], back: [], inner: [] };
  const stem = path.basename(context.boardFile, path.extname(context.boardFile));
  for (const request of context.requests) {
    const image = await readExportedLayer({
      request,
      stem,
      crop: context.crop,
      tempDir: context.tempDir,
      reasons: context.reasons,
    });
    if (!image) continue;
    if (request.side === "front") layers.front.push(image);
    else if (request.side === "back") layers.back.push(image);
    else if (request.side === "inner") layers.inner.push(image);
    else layers.outline = image;
  }
  return layers;
}

interface ReadLayerContext {
  request: LayerRequest;
  stem: string;
  crop: Crop | undefined;
  tempDir: string;
  reasons: string[];
}

async function readExportedLayer(context: ReadLayerContext): Promise<BoardLayerImage | undefined> {
  const { request, stem, crop, tempDir, reasons } = context;
  const file = path.join(tempDir, `${stem}-${request.fileSuffix}.svg`);
  const read = await readTextFileLimited(file, MAX_SVG_BYTES);
  if (read.status === "tooLarge") {
    reasons.push(`layer drawing too large (${request.layer})`);
    return undefined;
  }
  if (read.status !== "ok" || read.value.length === 0) {
    reasons.push(`layer export failed (${request.layer})`);
    return undefined;
  }
  const svg = sanitizeBoardSvg(read.value, `bri-${request.layer.replaceAll(/\W/gu, "_")}-`, crop);
  if (!svg) {
    reasons.push(`invalid layer SVG (${request.layer})`);
    return undefined;
  }
  return { group: request.group, layer: request.layer, svg };
}

interface PhotoRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface RenderPhotoRequest {
  boardFile: string;
  output: string;
  side: "top" | "bottom";
  runner: Runner;
  label: string;
}

interface PhotoRenderOutcome {
  ok: boolean;
  reason?: string;
}

async function renderPhoto(request: RenderPhotoRequest): Promise<PhotoRenderOutcome> {
  const args = [
    "pcb",
    "render",
    "--output",
    request.output,
    "--width",
    String(PHOTO_WIDTH_PX),
    "--height",
    String(PHOTO_HEIGHT_PX),
    "--side",
    request.side,
    "--background",
    "transparent",
    "--quality",
    PHOTO_QUALITY,
    request.boardFile,
  ];
  const result = await request.runner.run(args);
  if (!result) return { ok: false };
  if (result.code === 0) return { ok: true };
  return { ok: false, reason: photoFailureReason(request.label, result.stderr) };
}

function photoFailureReason(side: string, stderr: string): string {
  const missing3d = /3d\s*model|opengl|3d\s*render|raytrac/iu.test(stderr);
  if (missing3d) return `photo render failed (${side}): 3D models or renderer unavailable`;
  return `photo render failed (${side})`;
}

interface PhotoContext {
  boardFile: string;
  boardText: string;
  root: SexprListNode | undefined;
  bounds: PcbOutlineBounds | undefined;
  runner: Runner;
  tempDir: string;
  reasons: string[];
}

async function renderPhotos(context: PhotoContext): Promise<{ front?: BoardPhoto; back?: BoardPhoto }> {
  const { boardFile, runner, tempDir, reasons } = context;
  const frontPng = path.join(tempDir, "photo-front.png");
  const backPng = path.join(tempDir, "photo-back.png");
  const rectReasons: string[] = [];
  const [frontOutcome, backOutcome, rect] = await settleAll([
    renderPhoto({
      boardFile,
      output: frontPng,
      side: "top",
      runner,
      label: "front",
    }),
    renderPhoto({
      boardFile,
      output: backPng,
      side: "bottom",
      runner,
      label: "back",
    }),
    context.bounds
      ? measureBoardRect({ ...context, bounds: context.bounds, reasons: rectReasons })
      : Promise.resolve(undefined),
  ]);
  if (frontOutcome.reason) reasons.push(frontOutcome.reason);
  if (backOutcome.reason) reasons.push(backOutcome.reason);

  const frontAsset = frontOutcome.ok ? await readPngAsset(frontPng) : undefined;
  const backAsset = backOutcome.ok ? await readPngAsset(backPng) : undefined;
  if (frontOutcome.ok && !frontAsset) reasons.push("invalid render image (front)");
  if (backOutcome.ok && !backAsset) reasons.push("invalid render image (back)");

  // Without a photo it does not matter where the board would be on it.
  if (frontAsset || backAsset) reasons.push(...rectReasons);

  const photo: { front?: BoardPhoto; back?: BoardPhoto } = {};
  if (frontAsset) photo.front = makeBoardPhoto(frontAsset, rect);
  if (backAsset) photo.back = makeBoardPhoto(backAsset, rect);
  return photo;
}

function makeBoardPhoto(asset: PngAsset, rect: PhotoRect | undefined): BoardPhoto {
  return {
    png: asset.png,
    width: asset.width,
    height: asset.height,
    ...(rect ? { rect } : {}),
  };
}

interface MeasureRectContext {
  boardText: string;
  root: SexprListNode | undefined;
  bounds: PcbOutlineBounds;
  runner: Runner;
  tempDir: string;
  reasons: string[];
}

async function measureBoardRect(context: MeasureRectContext): Promise<PhotoRect | undefined> {
  const { boardText, root, bounds, runner, tempDir, reasons } = context;
  const bareBoard = path.join(tempDir, "board-bare.kicad_pcb");
  await writeTextFile(bareBoard, stripTopLevelFootprints(boardText, root));
  const output = path.join(tempDir, "photo-bare.png");
  // The same picture size as the photos, so that KiCad keeps the same camera.
  const outcome = await renderPhoto({
    boardFile: bareBoard,
    output,
    side: "top",
    runner,
    label: "outline",
  });
  if (outcome.reason) reasons.push(outcome.reason);
  if (!outcome.ok) return undefined;
  const image = await readPng(output);
  if (!image) {
    reasons.push("invalid render image (outline)");
    return undefined;
  }
  const box = opaqueBounds(image, ALPHA_MIN);
  if (!box) {
    reasons.push(boardImageReason.noOutline);
    return undefined;
  }
  const rect: PhotoRect = {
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

function stripTopLevelFootprints(boardText: string, root: SexprListNode | undefined): string {
  if (!root) return boardText;
  let cursor = 0;
  let stripped = "";
  for (const child of root.children) {
    if (child.kind !== "list" || !isFootprintHead(sexprHead(child))) continue;
    const start = child.span.start.offset;
    const end = child.span.end.offset;
    if (start < cursor) continue;
    stripped += boardText.slice(cursor, start);
    cursor = end;
  }
  return stripped + boardText.slice(cursor);
}

function isFootprintHead(head: string | undefined): boolean {
  return head === "footprint" || head === "module";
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
  const rect = photo?.rect;
  if (!rect) return undefined;
  const widthMm = bounds.maxX - bounds.minX;
  const heightMm = bounds.maxY - bounds.minY;
  if (widthMm <= 0 || heightMm <= 0) return undefined;
  const fractionX = (x - bounds.minX) / widthMm;
  const fractionY = (y - bounds.minY) / heightMm;
  return {
    x: rect.x + (side === "front" ? fractionX : 1 - fractionX) * rect.width,
    y: rect.y + fractionY * rect.height,
  };
}

interface BoardSidecars {
  prl: string;
  lock: string;
  existed: boolean;
}

async function snapshotBoardSidecars(boardFile: string): Promise<BoardSidecars> {
  const dir = path.dirname(boardFile);
  const basename = path.basename(boardFile);
  const stem = path.basename(boardFile, path.extname(boardFile));
  const prl = path.join(dir, `${stem}.kicad_prl`);
  const lock = path.join(dir, `~${basename}.lck`);
  return { prl, lock, existed: await pathExists(prl) };
}

async function cleanupBoardSidecars(sidecar: BoardSidecars, lastCommandAt: number | undefined): Promise<void> {
  if (sidecar.existed) return;
  if (await pathExists(sidecar.lock)) return;
  const mtime = await fileMtimeMs(sidecar.prl);
  if (mtime === undefined) return;
  if (lastCommandAt === undefined || mtime > lastCommandAt) return;
  await removeFile(sidecar.prl);
}

function emptyBoardImages(reasons: string[]): BoardImages {
  return {
    layers: { front: [], back: [], inner: [] },
    photo: {},
    reasons: uniqueStrings(reasons),
    toPicture: () => undefined,
  };
}

function boardTooLargeReason(bytes: number): string {
  return `board file too large (${Math.round(bytes / BYTES_PER_MB)} MB, limit ${Math.round(MAX_BOARD_BYTES / BYTES_PER_MB)} MB)`;
}

function declaredLayers(model: KiCadDocumentModel): Map<string, string | undefined> {
  const declared = new Map<string, string | undefined>();
  const block = findKiCadLists(model, "layers").at(0);
  if (!block) return declared;
  for (const entry of directChildLists(block)) {
    const layer = listValue(entry, 1);
    if (!layer) continue;
    declared.set(layer, listValue(entry, 3));
  }
  return declared;
}

function round3(value: number): number {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)];
}
