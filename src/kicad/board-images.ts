import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { inflateSync } from "node:zlib";
import { type ProcessResult, runProcess } from "../util/process.js";
import { detectKicadCli } from "./cli.js";
import type { PcbOutlineBounds } from "./pcb.js";
import type { KiCadDocumentModel } from "./project-model.js";
import { directChildLists, findKiCadLists, listChildValue, listValue, parseKicadDocument } from "./project-model.js";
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
  /** Closed Edge.Cuts contours as SVG path data in mm; absent while a contour is open. */
  path?: string;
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
  openOutline: "open board outline",
  timedOut: "timed out",
} as const;

/** Every byte this module writes lives under a directory with this prefix and is removed again. */
export const boardImagesTempPrefix = "boardreadyops-images-";

const DEFAULT_TIMEOUT_MS = 120_000;
const MAX_BOARD_BYTES = 64 * 1024 * 1024;
const MAX_SVG_BYTES = 4 * 1024 * 1024;
const MAX_PNG_BYTES = 32 * 1024 * 1024;
const MAX_PNG_PIXELS = 40_000_000;
const MAX_SVG_DEPTH = 24;
const OUTLINE_MARGIN_MM = 4;
const PHOTO_WIDTH_PX = 1600;
const CHAIN_TOLERANCE_MM = 0.01;
const PROCESS_STDIO_LIMIT = 64 * 1024;

const GROUP_LAYERS: Record<BoardLayerGroup, { front: string; back: string }> = {
  copper: { front: "F.Cu", back: "B.Cu" },
  mask: { front: "F.Mask", back: "B.Mask" },
  silkscreen: { front: "F.SilkS", back: "B.SilkS" },
  paste: { front: "F.Paste", back: "B.Paste" },
  fabrication: { front: "F.Fab", back: "B.Fab" },
  courtyard: { front: "F.CrtYd", back: "B.CrtYd" },
};
const GROUP_ORDER: BoardLayerGroup[] = ["copper", "mask", "silkscreen", "paste", "fabrication", "courtyard"];
const SIDES: BoardSide[] = ["front", "back"];
const EDGE_HEADS = ["gr_line", "gr_rect", "gr_circle", "gr_arc", "gr_poly", "gr_curve"] as const;

interface Crop {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Point {
  x: number;
  y: number;
}

type EdgePrimitive =
  | { kind: "line"; start: Point; end: Point }
  | { kind: "rect"; start: Point; end: Point }
  | { kind: "circle"; center: Point; radius: number }
  | { kind: "arc"; start: Point; mid: Point; end: Point }
  | { kind: "poly"; points: Point[] }
  | { kind: "curve"; points: Point[] };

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
  const cliPath = detection.path;
  const reasons: string[] = [];
  const majorVersion = parseKicadMajor(detection.version ?? "");
  // `pcb render` was introduced in KiCad 9; older releases cannot produce a photo.
  const canRender = majorVersion === undefined || majorVersion >= 9;
  if (!canRender) reasons.push(boardImageReason.kicadTooOld);
  const budget = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const startedAt = Date.now();
  let timedOut = false;
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), boardImagesTempPrefix));
  try {
    const boardText = await readBoardText(boardFile);
    if (boardText === undefined) {
      return emptyBoardImages([...reasons, boardImageReason.boardUnreadable]);
    }
    let model: KiCadDocumentModel;
    try {
      model = parseKicadDocument(boardText, "pcb");
    } catch {
      return emptyBoardImages([...reasons, boardImageReason.boardUnreadable]);
    }
    const declared = declaredLayers(model);
    const primitives = edgePrimitives(model);
    const bounds = primitives.length > 0 ? outlineBounds(primitives) : undefined;
    const crop = bounds ? cropViewBox(bounds) : undefined;
    if (!bounds) reasons.push(boardImageReason.noOutline);
    const outlinePath = bounds ? buildOutlinePath(primitives) : undefined;
    if (bounds && outlinePath === undefined) reasons.push(boardImageReason.openOutline);

    const staged = path.join(tempDir, "board.kicad_pcb");
    await fs.copyFile(boardFile, staged);

    const run = async (args: string[]): Promise<ProcessResult | undefined> => {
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
    };

    const exportLayer = async (
      layer: string,
      group: BoardLayerGroup | "outline",
    ): Promise<BoardLayerImage | undefined> => {
      const output = path.join(tempDir, `layer-${layer.replaceAll(/[^\w]/gu, "_")}.svg`);
      const result = await run([
        "pcb",
        "export",
        "svg",
        "--layers",
        layer,
        "--mode-single",
        "--page-size-mode",
        "0",
        "--exclude-drawing-sheet",
        "--theme",
        "_builtin_default",
        "--drill-shape-opt",
        group === "copper" ? "2" : "0",
        "--output",
        output,
        staged,
      ]);
      if (!result) return undefined;
      if (result.code !== 0) {
        reasons.push(`layer export failed (${layer})`);
        return undefined;
      }
      let raw: string;
      try {
        const stat = await fs.stat(output);
        if (!stat.isFile() || stat.size === 0 || stat.size > MAX_SVG_BYTES) throw new Error("bad svg");
        raw = await fs.readFile(output, "utf8");
      } catch {
        reasons.push(`layer export failed (${layer})`);
        return undefined;
      }
      const svg = sanitizeBoardSvg(raw, `bri-${layer.replaceAll(/\W/gu, "_")}-`, crop);
      if (!svg) {
        reasons.push(`invalid layer SVG (${layer})`);
        return undefined;
      }
      return { group, layer, svg };
    };

    const layers: { front: BoardLayerImage[]; back: BoardLayerImage[]; outline?: BoardLayerImage } = {
      front: [],
      back: [],
    };
    for (const group of GROUP_ORDER) {
      for (const side of SIDES) {
        const layer = GROUP_LAYERS[group][side];
        if (!declared.has(layer)) continue;
        const image = await exportLayer(layer, group);
        if (image) layers[side].push(image);
      }
    }
    if (declared.has("Edge.Cuts")) {
      const image = await exportLayer("Edge.Cuts", "outline");
      if (image) layers.outline = image;
    }

    const photo: { front?: BoardPhoto; back?: BoardPhoto } = {};
    // Without an outline the photo scale cannot be derived from real pixels,
    // so an unframed picture would only invite a guessed mapping.
    if (bounds && canRender) {
      for (const side of SIDES) {
        const output = path.join(tempDir, `photo-${side}.png`);
        const result = await run([
          "pcb",
          "render",
          "--output",
          output,
          "--width",
          String(PHOTO_WIDTH_PX),
          "--side",
          side === "front" ? "top" : "bottom",
          "--background",
          "transparent",
          "--quality",
          "high",
          staged,
        ]);
        if (!result) continue;
        if (result.code !== 0) {
          // Do not surface raw stderr (paths, credentials in paths, driver noise);
          // classify the failure so a missing 3D engine or models is legible.
          const missing3d = /3d\s*model|opengl|3d\s*render|raytrac/iu.test(result.stderr);
          reasons.push(
            missing3d
              ? `photo render failed (${side}): 3D models or renderer unavailable`
              : `photo render failed (${side})`,
          );
          continue;
        }
        const boardPhoto = await readBoardPhoto(output);
        if (!boardPhoto) {
          reasons.push(`invalid render image (${side})`);
          continue;
        }
        photo[side] = boardPhoto;
      }
    }

    if (timedOut) reasons.push(boardImageReason.timedOut);
    return {
      layers,
      photo,
      ...(bounds
        ? {
            outline: {
              minX: bounds.minX,
              minY: bounds.minY,
              maxX: bounds.maxX,
              maxY: bounds.maxY,
              ...(outlinePath === undefined ? {} : { path: outlinePath }),
            },
          }
        : {}),
      reasons: [...new Set(reasons)],
      toPicture: (x: number, y: number, side: BoardSide) => {
        if (!bounds || !crop) return undefined;
        const position: BoardPicturePosition = {
          layer: { x: (x - crop.x) / crop.w, y: (y - crop.y) / crop.h },
        };
        const current = side === "front" ? photo.front : photo.back;
        if (current && bounds.maxX > bounds.minX && bounds.maxY > bounds.minY) {
          const fractionX = (x - bounds.minX) / (bounds.maxX - bounds.minX);
          const fractionY = (y - bounds.minY) / (bounds.maxY - bounds.minY);
          position.photo = {
            x: current.rect.x + (side === "front" ? fractionX : 1 - fractionX) * current.rect.width,
            y: current.rect.y + fractionY * current.rect.height,
          };
        }
        return position;
      },
    };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

function emptyBoardImages(reasons: string[]): BoardImages {
  return {
    layers: { front: [], back: [] },
    photo: {},
    reasons,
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

function declaredLayers(model: KiCadDocumentModel): Set<string> {
  const block = findKiCadLists(model, "layers")[0];
  if (!block) return new Set();
  return new Set(
    directChildLists(block)
      .map((entry) => listValue(entry, 1))
      .filter((name): name is string => Boolean(name)),
  );
}

// --- Edge.Cuts geometry -----------------------------------------------------

function edgePrimitives(model: KiCadDocumentModel): EdgePrimitive[] {
  const primitives: EdgePrimitive[] = [];
  for (const head of EDGE_HEADS) {
    for (const list of findKiCadLists(model, head)) {
      if (listChildValue(list, "layer") !== "Edge.Cuts") continue;
      const start = childPoint(list, "start");
      const end = childPoint(list, "end");
      if (head === "gr_line" && start && end) {
        primitives.push({ kind: "line", start, end });
      } else if (head === "gr_rect" && start && end) {
        primitives.push({ kind: "rect", start, end });
      } else if (head === "gr_circle") {
        const center = childPoint(list, "center");
        if (center && end) {
          const radius = Math.hypot(end.x - center.x, end.y - center.y);
          if (radius > 0) primitives.push({ kind: "circle", center, radius });
        }
      } else if (head === "gr_arc") {
        const mid = childPoint(list, "mid");
        if (start && mid && end) primitives.push({ kind: "arc", start, mid, end });
      } else if (head === "gr_poly") {
        for (const points of polygonPointSets(list)) {
          if (points.length >= 3) primitives.push({ kind: "poly", points });
        }
      } else if (head === "gr_curve") {
        const points = polygonPointSets(list)[0];
        if (points && points.length === 4) primitives.push({ kind: "curve", points });
      }
    }
  }
  return primitives;
}

function childPoint(list: Parameters<typeof directChildLists>[0], head: string): Point | undefined {
  const child = directChildLists(list, head)[0];
  if (!child) return undefined;
  const x = Number(listValue(child, 1));
  const y = Number(listValue(child, 2));
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : undefined;
}

function polygonPointSets(list: Parameters<typeof directChildLists>[0]): Point[][] {
  return directChildLists(list, "pts").map((set) =>
    directChildLists(set, "xy")
      .map((xy) => {
        const x = Number(listValue(xy, 1));
        const y = Number(listValue(xy, 2));
        return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : undefined;
      })
      .filter((point): point is Point => Boolean(point)),
  );
}

function outlineBounds(primitives: EdgePrimitive[]): PcbOutlineBounds | undefined {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const add = (point: Point) => {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  };
  for (const primitive of primitives) {
    if (primitive.kind === "line" || primitive.kind === "rect") {
      add(primitive.start);
      add(primitive.end);
    } else if (primitive.kind === "circle") {
      add({ x: primitive.center.x - primitive.radius, y: primitive.center.y - primitive.radius });
      add({ x: primitive.center.x + primitive.radius, y: primitive.center.y + primitive.radius });
    } else if (primitive.kind === "arc") {
      const info = arcInfo(primitive);
      if (!info) {
        add(primitive.start);
        add(primitive.mid);
        add(primitive.end);
      } else {
        add(primitive.start);
        add(primitive.end);
        const base = Math.atan2(primitive.start.y - info.center.y, primitive.start.x - info.center.x);
        const candidates = [
          { x: info.center.x + info.radius, y: info.center.y },
          { x: info.center.x - info.radius, y: info.center.y },
          { x: info.center.x, y: info.center.y + info.radius },
          { x: info.center.x, y: info.center.y - info.radius },
        ];
        for (const candidate of candidates) {
          const angle = Math.atan2(candidate.y - info.center.y, candidate.x - info.center.x);
          const delta = info.sweep === 1 ? positiveModulo(angle - base) : positiveModulo(base - angle);
          if (delta <= info.span + 1e-9) add(candidate);
        }
      }
    } else if (primitive.kind === "poly") {
      for (const point of primitive.points) add(point);
    } else {
      for (const point of cubicBounds(primitive.points)) add(point);
    }
  }
  if (!Number.isFinite(minX) || maxX <= minX || maxY <= minY) return undefined;
  return { minX, minY, maxX, maxY };
}

function cropViewBox(bounds: PcbOutlineBounds): Crop {
  return {
    x: round3(bounds.minX - OUTLINE_MARGIN_MM),
    y: round3(bounds.minY - OUTLINE_MARGIN_MM),
    w: round3(bounds.maxX - bounds.minX + 2 * OUTLINE_MARGIN_MM),
    h: round3(bounds.maxY - bounds.minY + 2 * OUTLINE_MARGIN_MM),
  };
}

interface ArcInfo {
  center: Point;
  radius: number;
  sweep: 0 | 1;
  large: 0 | 1;
  span: number;
}

function arcInfo(arc: { start: Point; mid: Point; end: Point }): ArcInfo | undefined {
  const circle = circumcircle(arc.start, arc.mid, arc.end);
  if (!circle) return undefined;
  const base = Math.atan2(arc.start.y - circle.center.y, arc.start.x - circle.center.x);
  const through = Math.atan2(arc.mid.y - circle.center.y, arc.mid.x - circle.center.x);
  const target = Math.atan2(arc.end.y - circle.center.y, arc.end.x - circle.center.x);
  const direction = normalizeAngle(through - base);
  if (direction === 0 || circle.radius <= 0) return undefined;
  const sweep: 0 | 1 = direction > 0 ? 1 : 0;
  const span = sweep === 1 ? positiveModulo(target - base) : positiveModulo(base - target);
  if (span <= 0) return undefined;
  return { center: circle.center, radius: circle.radius, sweep, large: span > Math.PI ? 1 : 0, span };
}

function circumcircle(a: Point, b: Point, c: Point): { center: Point; radius: number } | undefined {
  const denominator = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(denominator) < 1e-9) return undefined;
  const a2 = a.x * a.x + a.y * a.y;
  const b2 = b.x * b.x + b.y * b.y;
  const c2 = c.x * c.x + c.y * c.y;
  const center = {
    x: (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / denominator,
    y: (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / denominator,
  };
  return { center, radius: Math.hypot(a.x - center.x, a.y - center.y) };
}

function normalizeAngle(angle: number): number {
  const wrapped = positiveModulo(angle + Math.PI) - Math.PI;
  return Object.is(wrapped, -Math.PI) ? Math.PI : wrapped;
}

function positiveModulo(angle: number): number {
  const full = Math.PI * 2;
  return ((angle % full) + full) % full;
}

function cubicBounds(points: Point[]): Point[] {
  const [p0, p1, p2, p3] = points as [Point, Point, Point, Point];
  const result: Point[] = [p0, p3];
  for (const axis of ["x", "y"] as const) {
    const a = -p0[axis] + 3 * p1[axis] - 3 * p2[axis] + p3[axis];
    const b = 2 * (p0[axis] - 2 * p1[axis] + p2[axis]);
    const c = p1[axis] - p0[axis];
    const roots: number[] = [];
    if (Math.abs(a) < 1e-12) {
      if (Math.abs(b) > 1e-12) roots.push(-c / b);
    } else {
      const discriminant = b * b - 4 * a * c;
      if (discriminant >= 0) {
        const sqrt = Math.sqrt(discriminant);
        roots.push((-b + sqrt) / (2 * a), (-b - sqrt) / (2 * a));
      }
    }
    for (const t of roots) {
      if (t <= 0 || t >= 1) continue;
      const inv = 1 - t;
      const value =
        inv * inv * inv * p0[axis] + 3 * inv * inv * t * p1[axis] + 3 * inv * t * t * p2[axis] + t * t * t * p3[axis];
      result.push(axis === "x" ? { x: value, y: p0.y } : { x: p0.x, y: value });
    }
  }
  return result;
}

// --- outline path data ------------------------------------------------------

interface Piece {
  start: Point;
  end: Point;
  emit(reverse: boolean, first: boolean): string;
}

function buildOutlinePath(primitives: EdgePrimitive[]): string | undefined {
  const closed: string[] = [];
  const open: Piece[] = [];
  for (const primitive of primitives) {
    if (primitive.kind === "rect") {
      const minX = Math.min(primitive.start.x, primitive.end.x);
      const minY = Math.min(primitive.start.y, primitive.end.y);
      const maxX = Math.max(primitive.start.x, primitive.end.x);
      const maxY = Math.max(primitive.start.y, primitive.end.y);
      closed.push(
        `M ${fmt(minX)} ${fmt(minY)} L ${fmt(maxX)} ${fmt(minY)} L ${fmt(maxX)} ${fmt(maxY)} L ${fmt(minX)} ${fmt(maxY)} Z`,
      );
    } else if (primitive.kind === "circle") {
      const left = fmt(primitive.center.x - primitive.radius);
      const right = fmt(primitive.center.x + primitive.radius);
      const cy = fmt(primitive.center.y);
      const r = fmt(primitive.radius);
      closed.push(`M ${left} ${cy} A ${r} ${r} 0 1 1 ${right} ${cy} A ${r} ${r} 0 1 1 ${left} ${cy} Z`);
    } else if (primitive.kind === "poly") {
      const [first, ...rest] = primitive.points;
      if (!first) continue;
      closed.push(`M ${pointText(first)}${rest.map((point) => ` L ${pointText(point)}`).join("")} Z`);
    } else if (primitive.kind === "line") {
      open.push(linePiece(primitive.start, primitive.end));
    } else if (primitive.kind === "arc") {
      open.push(arcPiece(primitive));
    } else {
      open.push(curvePiece(primitive.points));
    }
  }

  const chains: { pieces: Piece[]; reversed: boolean[] }[] = [];
  const remaining = [...open];
  while (remaining.length > 0) {
    const seed = remaining.shift();
    if (!seed) break;
    const chain = { pieces: [seed], reversed: [false] };
    let grew = true;
    while (grew) {
      grew = false;
      const tail = chain.pieces[chain.pieces.length - 1];
      const tailReversed = chain.reversed[chain.reversed.length - 1];
      if (!tail || tailReversed === undefined) break;
      const tailEnd = tailReversed ? tail.start : tail.end;
      let index = remaining.findIndex((piece) => distance(piece.start, tailEnd) <= CHAIN_TOLERANCE_MM);
      if (index >= 0) {
        const [piece] = remaining.splice(index, 1);
        if (piece) {
          chain.pieces.push(piece);
          chain.reversed.push(false);
          grew = true;
        }
        continue;
      }
      index = remaining.findIndex((piece) => distance(piece.end, tailEnd) <= CHAIN_TOLERANCE_MM);
      if (index >= 0) {
        const [piece] = remaining.splice(index, 1);
        if (piece) {
          chain.pieces.push(piece);
          chain.reversed.push(true);
          grew = true;
        }
        continue;
      }
      const head = chain.pieces[0];
      const headReversed = chain.reversed[0];
      if (!head || headReversed === undefined) break;
      const headStart = headReversed ? head.end : head.start;
      index = remaining.findIndex((piece) => distance(piece.end, headStart) <= CHAIN_TOLERANCE_MM);
      if (index >= 0) {
        const [piece] = remaining.splice(index, 1);
        if (piece) {
          chain.pieces.unshift(piece);
          chain.reversed.unshift(false);
          grew = true;
        }
        continue;
      }
      index = remaining.findIndex((piece) => distance(piece.start, headStart) <= CHAIN_TOLERANCE_MM);
      if (index >= 0) {
        const [piece] = remaining.splice(index, 1);
        if (piece) {
          chain.pieces.unshift(piece);
          chain.reversed.unshift(true);
          grew = true;
        }
      }
    }
    chains.push(chain);
  }

  const rendered: { text: string; area: number }[] = [];
  for (const chain of chains) {
    const head = chain.pieces[0];
    const tail = chain.pieces[chain.pieces.length - 1];
    if (!head || !tail) continue;
    const headReversed = chain.reversed[0] === true;
    const tailReversed = chain.reversed[chain.reversed.length - 1] === true;
    const start = headReversed ? head.end : head.start;
    const end = tailReversed ? tail.start : tail.end;
    if (distance(start, end) > CHAIN_TOLERANCE_MM) {
      // A single open contour makes the whole path ambiguous; fail closed.
      return undefined;
    }
    const body = chain.pieces.map((piece, index) => piece.emit(chain.reversed[index] === true, index === 0)).join(" ");
    rendered.push({ text: `${body} Z`, area: chainArea(chain) });
  }
  rendered.sort((left, right) => right.area - left.area);
  const parts = [...closed, ...rendered.map((entry) => entry.text)];
  return parts.length > 0 ? parts.join(" ") : undefined;
}

function linePiece(start: Point, end: Point): Piece {
  return {
    start,
    end,
    emit(reverse, first) {
      const from = reverse ? end : start;
      const to = reverse ? start : end;
      return `${first ? `M ${pointText(from)} ` : ""}L ${pointText(to)}`;
    },
  };
}

function arcPiece(arc: { start: Point; mid: Point; end: Point }): Piece {
  const info = arcInfo(arc);
  if (!info) return linePiece(arc.start, arc.end);
  const radius = fmt(info.radius);
  return {
    start: arc.start,
    end: arc.end,
    emit(reverse, first) {
      const from = reverse ? arc.end : arc.start;
      const to = reverse ? arc.start : arc.end;
      const sweep = reverse ? 1 - info.sweep : info.sweep;
      return `${first ? `M ${pointText(from)} ` : ""}A ${radius} ${radius} 0 ${info.large} ${sweep} ${pointText(to)}`;
    },
  };
}

function curvePiece(points: Point[]): Piece {
  const [p0, p1, p2, p3] = points as [Point, Point, Point, Point];
  return {
    start: p0,
    end: p3,
    emit(reverse, first) {
      const from = reverse ? p3 : p0;
      const via = reverse ? [p2, p1] : [p1, p2];
      const to = reverse ? p0 : p3;
      const controls = via.map(pointText).join(" ");
      return `${first ? `M ${pointText(from)} ` : ""}C ${controls} ${pointText(to)}`;
    },
  };
}

function chainArea(chain: { pieces: Piece[]; reversed: boolean[] }): number {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  chain.pieces.forEach((piece, index) => {
    const reversed = chain.reversed[index] === true;
    for (const point of [reversed ? piece.end : piece.start, reversed ? piece.start : piece.end]) {
      minX = Math.min(minX, point.x);
      minY = Math.min(minY, point.y);
      maxX = Math.max(maxX, point.x);
      maxY = Math.max(maxY, point.y);
    }
  });
  if (!Number.isFinite(minX)) return 0;
  return Math.max(0, (maxX - minX) * (maxY - minY));
}

function distance(left: Point, right: Point): number {
  return Math.hypot(left.x - right.x, left.y - right.y);
}

function round3(value: number): number {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function fmt(value: number): string {
  return String(round3(value));
}

function pointText(point: Point): string {
  return `${fmt(point.x)} ${fmt(point.y)}`;
}

// --- photos -----------------------------------------------------------------

interface RgbaImage {
  width: number;
  height: number;
  data: Buffer;
}

async function readBoardPhoto(file: string): Promise<BoardPhoto | undefined> {
  try {
    const stat = await fs.stat(file);
    if (!stat.isFile() || stat.size === 0 || stat.size > MAX_PNG_BYTES) return undefined;
    const png = await fs.readFile(file);
    const image = decodePng(png);
    if (!image) return undefined;
    const box = opaqueBounds(image);
    if (!box) return undefined;
    return {
      png,
      width: image.width,
      height: image.height,
      rect: {
        x: box.minX / image.width,
        y: box.minY / image.height,
        width: (box.maxX + 1 - box.minX) / image.width,
        height: (box.maxY + 1 - box.minY) / image.height,
      },
    };
  } catch {
    return undefined;
  }
}

function decodePng(buffer: Buffer): RgbaImage | undefined {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buffer.length < 8 || signature.some((byte, index) => buffer[index] !== byte)) return undefined;
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let sawHeader = false;
  const idat: Buffer[] = [];
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("latin1", offset + 4, offset + 8);
    if (offset + 12 + length > buffer.length) return undefined;
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      if (length !== 13) return undefined;
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8] ?? 0;
      colorType = data[9] ?? 0;
      interlace = data[12] ?? 0;
      sawHeader = true;
    } else if (type === "IDAT") {
      idat.push(data);
    } else if (type === "IEND") {
      break;
    }
    offset += 12 + length;
  }
  // Only the non-interlaced 8-bit RGBA KiCad writes is accepted; anything else
  // would make the transparent-background silhouette measurement unreliable.
  if (!sawHeader || idat.length === 0 || bitDepth !== 8 || colorType !== 6 || interlace !== 0) return undefined;
  if (!width || !height || width * height > MAX_PNG_PIXELS) return undefined;
  let raw: Buffer;
  try {
    raw = inflateSync(Buffer.concat(idat));
  } catch {
    return undefined;
  }
  const stride = width * 4;
  if (raw.length < (stride + 1) * height) return undefined;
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
      else if (filter === 4) value = (value + paeth(left, up, upLeft)) & 0xff;
      else if (filter !== 0) return undefined;
      current[x] = value;
    }
  }
  return { width, height, data: out };
}

function paeth(left: number, up: number, upLeft: number): number {
  const estimate = left + up - upLeft;
  const distanceLeft = Math.abs(estimate - left);
  const distanceUp = Math.abs(estimate - up);
  const distanceUpLeft = Math.abs(estimate - upLeft);
  if (distanceLeft <= distanceUp && distanceLeft <= distanceUpLeft) return left;
  return distanceUp <= distanceUpLeft ? up : upLeft;
}

function opaqueBounds(image: RgbaImage): { minX: number; minY: number; maxX: number; maxY: number } | undefined {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let transparent = 0;
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const alpha = image.data[(y * image.width + x) * 4 + 3] ?? 0;
      if (alpha >= 128) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      } else {
        transparent += 1;
      }
    }
  }
  if (!Number.isFinite(minX) || transparent === 0) return undefined;
  return { minX, minY, maxX, maxY };
}

// --- SVG sanitization -------------------------------------------------------

const SVG_ELEMENTS = new Set([
  "svg",
  "g",
  "defs",
  "title",
  "desc",
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "text",
  "tspan",
]);

interface SvgNode {
  name: string;
  attrs: [string, string][];
  children: SvgNode[];
  text: string;
}

const NUMBER = String.raw`[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?`;
const NUMBER_LIST = new RegExp(String.raw`^${NUMBER}(?:[\s,]+${NUMBER})*$`);
const NUMBER_WITH_UNIT = new RegExp(`^${NUMBER}(?:%|px|mm|cm|in|pt|em|ex)?$`);
const COLOR =
  /^(?:#[0-9a-fA-F]{3,8}|none|currentcolor|transparent|[a-zA-Z]+|rgb\(\s*[\d.%\s,]+\)|rgba\(\s*[\d.%\s,]+\))$/;
const TRANSFORM = /^(?:\s*(?:matrix|translate|scale|rotate|skewX|skewY)\s*\(\s*[-+0-9.eE\s,]*\))*\s*$/;
const PATH_DATA = /^[0-9eE\s.,+\-MLHVZmlhvzCSQqTtAa]+$/;
const STYLE_PROPERTIES = new Set([
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-miterlimit",
  "stroke-dasharray",
  "stroke-dashoffset",
  "opacity",
  "display",
  "visibility",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "text-anchor",
  "letter-spacing",
  "word-spacing",
  "paint-order",
]);

const ATTRIBUTE_RULES: Record<string, (value: string) => boolean> = {
  viewBox: (value) => NUMBER_LIST.test(value) && value.trim().split(/\s+/u).length === 4,
  width: (value) => NUMBER_WITH_UNIT.test(value),
  height: (value) => NUMBER_WITH_UNIT.test(value),
  x: (value) => NUMBER_WITH_UNIT.test(value),
  y: (value) => NUMBER_WITH_UNIT.test(value),
  cx: (value) => NUMBER_WITH_UNIT.test(value),
  cy: (value) => NUMBER_WITH_UNIT.test(value),
  r: (value) => NUMBER_WITH_UNIT.test(value),
  rx: (value) => NUMBER_WITH_UNIT.test(value),
  ry: (value) => NUMBER_WITH_UNIT.test(value),
  x1: (value) => NUMBER_WITH_UNIT.test(value),
  y1: (value) => NUMBER_WITH_UNIT.test(value),
  x2: (value) => NUMBER_WITH_UNIT.test(value),
  y2: (value) => NUMBER_WITH_UNIT.test(value),
  "font-size": (value) => NUMBER_WITH_UNIT.test(value),
  textLength: (value) => NUMBER_WITH_UNIT.test(value),
  opacity: (value) => NUMBER_WITH_UNIT.test(value),
  "fill-opacity": (value) => NUMBER_WITH_UNIT.test(value),
  "stroke-opacity": (value) => NUMBER_WITH_UNIT.test(value),
  "stroke-width": (value) => NUMBER_WITH_UNIT.test(value),
  "stroke-miterlimit": (value) => NUMBER_WITH_UNIT.test(value),
  "stroke-dashoffset": (value) => NUMBER_WITH_UNIT.test(value),
  "stroke-dasharray": (value) => value === "none" || NUMBER_LIST.test(value),
  "stroke-linecap": (value) => /^(?:butt|round|square)$/.test(value),
  "stroke-linejoin": (value) => /^(?:miter|round|bevel)$/.test(value),
  "fill-rule": (value) => /^(?:evenodd|nonzero)$/.test(value),
  "text-anchor": (value) => /^(?:start|middle|end)$/.test(value),
  lengthAdjust: (value) => /^(?:spacing|spacingAndGlyphs)$/.test(value),
  "font-family": (value) => /^[\w\s,'-]+$/.test(value),
  "font-weight": (value) => /^[\w ]+$/.test(value),
  "font-style": (value) => /^(?:normal|italic|oblique)$/.test(value),
  display: (value) => /^\w+$/.test(value),
  visibility: (value) => /^\w+$/.test(value),
  version: (value) => /^[\d.]+$/.test(value),
  transform: (value) => TRANSFORM.test(value),
  fill: (value) => COLOR.test(value),
  stroke: (value) => COLOR.test(value),
  color: (value) => COLOR.test(value),
  d: (value) => PATH_DATA.test(value) && /[MLHVZmlhvz]/.test(value),
  points: (value) => NUMBER_LIST.test(value),
};

/**
 * KiCad SVG text is untrusted design data: keep only an allow-list of elements
 * and attributes, drop scripts, foreign content, event handlers and external
 * references, and namespace every id with the layer it came from.
 */
export function sanitizeBoardSvg(raw: string, idPrefix: string, crop?: Crop): string | undefined {
  const document = parseSvgDocument(raw);
  if (!document) return undefined;
  const serialized = serializeSvg(document, idPrefix, crop);
  if (!serialized || Buffer.byteLength(serialized, "utf8") > MAX_SVG_BYTES) return undefined;
  if (!serialized.includes("</svg>")) return undefined;
  return serialized;
}

function parseSvgDocument(raw: string): SvgNode | undefined {
  const text = raw
    .replace(/<\?xml[\s\S]*?\?>/gu, "")
    .replace(/<!DOCTYPE\s+svg\s+[^>]*>/gu, "")
    .replace(/<!--[\s\S]*?-->/gu, "");
  // Remaining markup declarations (entities, CDATA, processing instructions)
  // are not something KiCad emits and are too easy to smuggle content through.
  if (/<!(?!\s*DOCTYPE)|<\?\s*(?!xml)/u.test(text)) return undefined;
  const root: SvgNode = { name: "#root", attrs: [], children: [], text: "" };
  const stack: SvgNode[] = [root];
  let index = 0;
  while (index < text.length) {
    const open = text.indexOf("<", index);
    if (open < 0) {
      appendText(stack[stack.length - 1], text.slice(index));
      break;
    }
    if (open > index) appendText(stack[stack.length - 1], text.slice(index, open));
    if (text.startsWith("</", open)) {
      const close = text.indexOf(">", open);
      if (close < 0) return undefined;
      const name = text.slice(open + 2, close).trim();
      const top = stack[stack.length - 1];
      if (stack.length === 1 || !top || top.name !== name) return undefined;
      stack.pop();
      index = close + 1;
      continue;
    }
    const tag = parseOpenTag(text, open);
    if (!tag) return undefined;
    const node: SvgNode = { name: tag.name, attrs: tag.attrs, children: [], text: "" };
    stack[stack.length - 1]?.children.push(node);
    if (!tag.selfClosing) {
      stack.push(node);
      if (stack.length > MAX_SVG_DEPTH + 1) return undefined;
    }
    index = tag.end;
  }
  if (stack.length !== 1) return undefined;
  const candidates = root.children.filter((child) => child.name === "svg");
  if (root.children.length !== 1 || candidates.length !== 1) return undefined;
  return candidates[0];
}

function appendText(node: SvgNode | undefined, value: string): void {
  if (node) node.text += value;
}

function parseOpenTag(
  text: string,
  start: number,
): { name: string; attrs: [string, string][]; end: number; selfClosing: boolean } | undefined {
  const nameMatch = /^<([a-zA-Z][\w:-]*)/u.exec(text.slice(start));
  if (!nameMatch) return undefined;
  const name = nameMatch[1];
  if (!name) return undefined;
  let cursor = start + nameMatch[0].length;
  const attrs: [string, string][] = [];
  while (cursor < text.length) {
    while (/\s/u.test(text[cursor] ?? "")) cursor += 1;
    if (text[cursor] === ">") return { name, attrs, end: cursor + 1, selfClosing: false };
    if (text[cursor] === "/" && text[cursor + 1] === ">") return { name, attrs, end: cursor + 2, selfClosing: true };
    const attrName = /^[\w:.-]+/u.exec(text.slice(cursor));
    if (!attrName) return undefined;
    cursor += attrName[0].length;
    while (/\s/u.test(text[cursor] ?? "")) cursor += 1;
    let value = "";
    if (text[cursor] === "=") {
      cursor += 1;
      while (/\s/u.test(text[cursor] ?? "")) cursor += 1;
      const quote = text[cursor];
      if (quote === '"' || quote === "'") {
        const end = text.indexOf(quote, cursor + 1);
        if (end < 0) return undefined;
        value = text.slice(cursor + 1, end);
        cursor = end + 1;
      } else {
        const unquoted = /^[^\s>]*/u.exec(text.slice(cursor));
        if (!unquoted || unquoted[0].length === 0) return undefined;
        value = unquoted[0];
        cursor += unquoted[0].length;
      }
    }
    attrs.push([attrName[0], value]);
  }
  return undefined;
}

function serializeSvg(root: SvgNode, idPrefix: string, crop: Crop | undefined): string | undefined {
  const cleaned = cleanNode(root, idPrefix, 0);
  if (!cleaned) return undefined;
  const attributes = cleaned.attrs.filter(([, value]) => value !== undefined) as [string, string][];
  const names = new Set(attributes.map(([name]) => name));
  if (crop) {
    const filtered = attributes.filter(([name]) => name !== "viewBox" && name !== "width" && name !== "height");
    filtered.push(
      ["width", `${fmt(crop.w)}mm`],
      ["height", `${fmt(crop.h)}mm`],
      ["viewBox", `${fmt(crop.x)} ${fmt(crop.y)} ${fmt(crop.w)} ${fmt(crop.h)}`],
    );
    attributes.length = 0;
    attributes.push(...filtered);
  } else {
    const viewBox = attributes.find(([name]) => name === "viewBox");
    if (!viewBox || !ATTRIBUTE_RULES.viewBox?.(viewBox[1])) return undefined;
  }
  if (!names.has("xmlns") && !attributes.some(([name]) => name === "xmlns")) {
    attributes.unshift(["xmlns", "http://www.w3.org/2000/svg"]);
  }
  return `<svg${renderAttributes(attributes)}>${cleaned.body}</svg>`;
}

function cleanNode(
  node: SvgNode,
  idPrefix: string,
  depth: number,
): { attrs: [string, string | undefined][]; body: string } | undefined {
  if (depth > MAX_SVG_DEPTH || !SVG_ELEMENTS.has(node.name)) return undefined;
  const attrs: [string, string | undefined][] = [];
  for (const [name, value] of node.attrs) {
    if (/^on/iu.test(name)) continue;
    if (name === "id") {
      if (/^[\w:.-]+$/u.test(value)) attrs.push([name, `${idPrefix}${value}`]);
      continue;
    }
    if (name === "xmlns") {
      if (value === "http://www.w3.org/2000/svg") attrs.push([name, value]);
      continue;
    }
    if (name === "style") {
      const style = cleanStyle(value);
      if (style) attrs.push([name, style]);
      continue;
    }
    if (ATTRIBUTE_RULES[name]?.(value)) attrs.push([name, value]);
  }
  const children: string[] = [];
  for (const child of node.children) {
    const cleaned = cleanNode(child, idPrefix, depth + 1);
    if (cleaned)
      children.push(
        `<${child.name}${renderAttributes(cleaned.attrs as [string, string][])}>${cleaned.body}</${child.name}>`,
      );
  }
  const text = escapeText(node.text);
  return { attrs, body: `${text}${children.join("")}` };
}

function cleanStyle(value: string): string | undefined {
  const declarations: string[] = [];
  for (const declaration of value.split(";")) {
    const separator = declaration.indexOf(":");
    if (separator < 0) continue;
    const property = declaration.slice(0, separator).trim().toLowerCase();
    const candidate = declaration.slice(separator + 1).trim();
    if (!STYLE_PROPERTIES.has(property) || candidate === "") continue;
    if (
      /[<>\\]/u.test(candidate) ||
      /url\(/iu.test(candidate) ||
      /@|expression|javascript|vbscript/iu.test(candidate)
    ) {
      continue;
    }
    if (!styleValueAcceptable(property, candidate)) continue;
    declarations.push(`${property}: ${candidate}`);
  }
  return declarations.length > 0 ? declarations.join("; ") : undefined;
}

function styleValueAcceptable(property: string, value: string): boolean {
  if (property === "fill" || property === "stroke") return COLOR.test(value);
  if (property === "fill-rule") return /^(?:evenodd|nonzero)$/.test(value);
  if (property === "stroke-linecap") return /^(?:butt|round|square)$/.test(value);
  if (property === "stroke-linejoin") return /^(?:miter|round|bevel)$/.test(value);
  if (property === "text-anchor") return /^(?:start|middle|end)$/.test(value);
  if (property === "font-family") return /^[\w\s,'-]+$/.test(value);
  if (property === "font-weight") return /^[\w ]+$/.test(value);
  if (property === "font-style") return /^(?:normal|italic|oblique)$/.test(value);
  if (property === "display" || property === "visibility" || property === "paint-order")
    return /^\w[\w\s]*$/.test(value);
  if (property === "stroke-dasharray") return value === "none" || NUMBER_LIST.test(value);
  return NUMBER_WITH_UNIT.test(value);
}

function renderAttributes(attributes: [string, string][]): string {
  return attributes.map(([name, value]) => ` ${name}="${escapeAttribute(value)}"`).join("");
}

function escapeText(value: string): string {
  return value
    .replace(/&(?!#[0-9]+;|#x[0-9a-fA-F]+;|amp;|lt;|gt;|quot;|apos;)/gu, "&amp;")
    .replace(/</gu, "&lt;")
    .replace(/>/gu, "&gt;");
}

function escapeAttribute(value: string): string {
  return escapeText(value).replace(/"/gu, "&quot;");
}
