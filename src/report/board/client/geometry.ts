import type { BoardPageData } from "../types.js";

export type Side = "front" | "back";
type Box = NonNullable<BoardPageData["box"]>;

/** Screen position = board position × k + offset. On the back the board position is mirrored first. */
export interface Camera {
  k: number;
  tx: number;
  ty: number;
}

export interface Frame {
  width: number;
  height: number;
}

export interface Tick {
  /** Screen position in pixels. */
  at: number;
  /** Only the main ticks have a label. */
  label?: string;
}

interface Point {
  x: number;
  y: number;
}

const MAX_SCALE = 400;
/** Free pixels around the board: left, top, right, bottom. The tools lie over the lower edge. */
const WIDE_INSETS = { left: 60, top: 44, right: 34, bottom: 78 };
const NARROW_INSETS = { left: 14, top: 14, right: 14, bottom: 62 };
const NARROW_WIDTH = 620;

function insets(frame: Frame) {
  return frame.width > NARROW_WIDTH ? WIDE_INSETS : NARROW_INSETS;
}

/** The back is seen from behind: left and right are swapped around the middle of the board. */
export function seenX(x: number, side: Side, box: Box): number {
  return side === "back" ? 2 * box[0] + box[2] - x : x;
}

export function toScreen(point: Point, camera: Camera, side: Side, box: Box): Point {
  return { x: seenX(point.x, side, box) * camera.k + camera.tx, y: point.y * camera.k + camera.ty };
}

/** The scale at which the whole board fits, with a little room for parts that reach over the edge. */
export function fitScale(frame: Frame, box: Box): number {
  const free = insets(frame);
  const horizontal = (frame.width - free.left - free.right) / (box[2] + 4);
  const vertical = (frame.height - free.top - free.bottom) / (box[3] + 3);
  return Math.max(Math.min(horizontal, vertical), 0.05);
}

export function limitScale(k: number, frame: Frame, box: Box): number {
  return Math.min(MAX_SCALE, Math.max(fitScale(frame, box) * 0.6, k));
}

/** A camera that shows the point, as seen from its side, in the middle of the free area. */
export function centreOn(point: Point, k: number, frame: Frame): Camera {
  const free = insets(frame);
  return {
    k,
    tx: free.left + (frame.width - free.left - free.right) / 2 - point.x * k,
    ty: free.top + (frame.height - free.top - free.bottom) / 2 - point.y * k,
  };
}

export function fitCamera(frame: Frame, box: Box): Camera {
  return centreOn({ x: box[0] + box[2] / 2, y: box[1] + box[3] / 2 }, fitScale(frame, box), frame);
}

/** Zooms so that the board stays where it is under the given screen position. */
export function zoomAt(camera: Camera, factor: number, at: Point, frame: Frame, box: Box): Camera {
  const k = limitScale(camera.k * factor, frame, box);
  const ratio = k / camera.k;
  return { k, tx: at.x - (at.x - camera.tx) * ratio, ty: at.y - (at.y - camera.ty) * ratio };
}

/** The same place in the middle of the picture after the board was turned over. */
export function turned(camera: Camera, frame: Frame, box: Box): Camera {
  const middle = frame.width / 2;
  const seen = (middle - camera.tx) / camera.k;
  return { ...camera, tx: middle - (2 * box[0] + box[2] - seen) * camera.k };
}

/** Travel between two cameras. While zooming, one point of the board stays in place, which is easy to follow. */
export function between(from: Camera, to: Camera, progress: number, frame: Frame): Camera {
  if (progress >= 1) return to;
  const ratio = to.k / from.k;
  const k = from.k * ratio ** progress;
  const share = Math.abs(ratio - 1) < 1e-6 ? progress : (1 - ratio ** -progress) / (1 - 1 / ratio);
  const start = middleOf(from, frame);
  const end = middleOf(to, frame);
  const x = start.x + (end.x - start.x) * share;
  const y = start.y + (end.y - start.y) * share;
  return { k, tx: frame.width / 2 - x * k, ty: frame.height / 2 - y * k };
}

function middleOf(camera: Camera, frame: Frame): Point {
  return { x: (frame.width / 2 - camera.tx) / camera.k, y: (frame.height / 2 - camera.ty) / camera.k };
}

/** Longer ways take a little longer, up to a good half second. */
export function travelTime(from: Camera, to: Camera, frame: Frame): number {
  const start = middleOf(from, frame);
  const end = middleOf(to, frame);
  const pixels = Math.hypot(start.x - end.x, start.y - end.y) * Math.min(from.k, to.k);
  return Math.min(620, 240 + pixels * 0.35 + Math.abs(Math.log(to.k / from.k)) * 140);
}

const STEPS_MM = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500];
const MIN_LABEL_GAP_PX = 56;
const MINOR_TICKS = 5;

/**
 * Ticks of a ruler from zero at the given screen position. On the back the numbers run to the left,
 * so that a position has the same numbers on both sides, as in KiCad.
 */
export function rulerTicks(zero: number, k: number, length: number, reversed = false): Tick[] {
  const step = STEPS_MM.find((candidate) => candidate * k >= MIN_LABEL_GAP_PX) ?? 1000;
  const gap = (step * k) / MINOR_TICKS;
  const ticks: Tick[] = [];
  for (let index = Math.ceil(-zero / gap); zero + index * gap < length; index += 1) {
    const at = zero + index * gap;
    if (index % MINOR_TICKS === 0) ticks.push({ at, label: tickLabel((index / MINOR_TICKS) * step, reversed) });
    else ticks.push({ at });
  }
  return ticks;
}

function tickLabel(value: number, reversed: boolean): string {
  const shown = Number((reversed ? -value : value).toFixed(1));
  return String(shown === 0 ? 0 : shown);
}
