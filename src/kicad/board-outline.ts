import type { PcbOutlineBounds } from "./pcb.js";
import {
  directChildLists,
  findKiCadLists,
  type KiCadDocumentModel,
  listChildValue,
  listValue,
} from "./project-model.js";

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
  | { kind: "curve"; p0: Point; p1: Point; p2: Point; p3: Point };

const EDGE_HEADS = ["gr_line", "gr_rect", "gr_circle", "gr_arc", "gr_poly", "gr_curve"] as const;

/** Bounding box of Edge.Cuts geometry in board millimetres. */
export function boardOutlineBounds(model: KiCadDocumentModel): PcbOutlineBounds | undefined {
  const primitives = edgePrimitives(model);
  return primitives.length > 0 ? outlineBounds(primitives) : undefined;
}

function edgePrimitives(model: KiCadDocumentModel): EdgePrimitive[] {
  const primitives: EdgePrimitive[] = [];
  for (const head of EDGE_HEADS) {
    for (const list of findKiCadLists(model, head)) {
      if (listChildValue(list, "layer") !== "Edge.Cuts") continue;
      const primitive = parsePrimitive(head, list);
      if (primitive) primitives.push(primitive);
    }
  }
  return primitives;
}

function parsePrimitive(
  head: (typeof EDGE_HEADS)[number],
  list: Parameters<typeof directChildLists>[0],
): EdgePrimitive | undefined {
  if (head === "gr_line") return linePrimitive(list);
  if (head === "gr_rect") return rectPrimitive(list);
  if (head === "gr_circle") return circlePrimitive(list);
  if (head === "gr_arc") return arcPrimitive(list);
  if (head === "gr_poly") return polyPrimitive(list);
  return curvePrimitive(list);
}

function linePrimitive(list: Parameters<typeof directChildLists>[0]): EdgePrimitive | undefined {
  const start = childPoint(list, "start");
  const end = childPoint(list, "end");
  return start && end ? { kind: "line", start, end } : undefined;
}

function rectPrimitive(list: Parameters<typeof directChildLists>[0]): EdgePrimitive | undefined {
  const start = childPoint(list, "start");
  const end = childPoint(list, "end");
  return start && end ? { kind: "rect", start, end } : undefined;
}

function circlePrimitive(list: Parameters<typeof directChildLists>[0]): EdgePrimitive | undefined {
  const center = childPoint(list, "center");
  const end = childPoint(list, "end");
  if (!center || !end) return undefined;
  const radius = Math.hypot(end.x - center.x, end.y - center.y);
  return radius > 0 ? { kind: "circle", center, radius } : undefined;
}

function arcPrimitive(list: Parameters<typeof directChildLists>[0]): EdgePrimitive | undefined {
  const start = childPoint(list, "start");
  const mid = childPoint(list, "mid");
  const end = childPoint(list, "end");
  return start && mid && end ? { kind: "arc", start, mid, end } : undefined;
}

function polyPrimitive(list: Parameters<typeof directChildLists>[0]): EdgePrimitive | undefined {
  for (const points of polygonPointSets(list)) {
    if (points.length >= 3) return { kind: "poly", points };
  }
  return undefined;
}

function curvePrimitive(list: Parameters<typeof directChildLists>[0]): EdgePrimitive | undefined {
  const points = polygonPointSets(list).at(0);
  if (points?.length !== 4) return undefined;
  const p0 = points.at(0);
  const p1 = points.at(1);
  const p2 = points.at(2);
  const p3 = points.at(3);
  if (!p0 || !p1 || !p2 || !p3) return undefined;
  return { kind: "curve", p0, p1, p2, p3 };
}

function childPoint(list: Parameters<typeof directChildLists>[0], head: string): Point | undefined {
  const child = directChildLists(list, head).at(0);
  if (!child) return undefined;
  const x = Number(listValue(child, 1));
  const y = Number(listValue(child, 2));
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : undefined;
}

function polygonPointSets(list: Parameters<typeof directChildLists>[0]): Point[][] {
  return directChildLists(list, "pts").map((set) =>
    directChildLists(set, "xy")
      .map((xy) => pointFromValues(listValue(xy, 1), listValue(xy, 2)))
      .filter((point): point is Point => point !== undefined),
  );
}

function pointFromValues(rawX: unknown, rawY: unknown): Point | undefined {
  const x = Number(rawX);
  const y = Number(rawY);
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : undefined;
}

function outlineBounds(primitives: EdgePrimitive[]): PcbOutlineBounds | undefined {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  const add = (point: Point): void => {
    if (point.x < minX) minX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.x > maxX) maxX = point.x;
    if (point.y > maxY) maxY = point.y;
  };
  for (const primitive of primitives) {
    addPrimitiveBounds(primitive, add);
  }
  if (!Number.isFinite(minX) || maxX <= minX || maxY <= minY) return undefined;
  return { minX, minY, maxX, maxY };
}

function addPrimitiveBounds(primitive: EdgePrimitive, add: (point: Point) => void): void {
  if (primitive.kind === "line" || primitive.kind === "rect") {
    add(primitive.start);
    add(primitive.end);
    return;
  }
  if (primitive.kind === "circle") {
    add({ x: primitive.center.x - primitive.radius, y: primitive.center.y - primitive.radius });
    add({ x: primitive.center.x + primitive.radius, y: primitive.center.y + primitive.radius });
    return;
  }
  if (primitive.kind === "arc") {
    addArcBounds(primitive, add);
    return;
  }
  if (primitive.kind === "poly") {
    for (const point of primitive.points) add(point);
    return;
  }
  for (const point of cubicBounds(primitive.p0, primitive.p1, primitive.p2, primitive.p3)) add(point);
}

interface ArcInfo {
  center: Point;
  radius: number;
  sweep: 0 | 1;
  span: number;
}

function addArcBounds(arc: { start: Point; mid: Point; end: Point }, add: (point: Point) => void): void {
  const info = arcInfo(arc);
  if (!info) {
    add(arc.start);
    add(arc.mid);
    add(arc.end);
    return;
  }
  add(arc.start);
  add(arc.end);
  const base = Math.atan2(arc.start.y - info.center.y, arc.start.x - info.center.x);
  const candidates = cardinalPoints(info.center, info.radius);
  for (const candidate of candidates) {
    const angle = Math.atan2(candidate.y - info.center.y, candidate.x - info.center.x);
    const delta = info.sweep === 1 ? positiveModulo(angle - base) : positiveModulo(base - angle);
    if (delta <= info.span + 1e-9) add(candidate);
  }
}

function cardinalPoints(center: Point, radius: number): Point[] {
  return [
    { x: center.x + radius, y: center.y },
    { x: center.x - radius, y: center.y },
    { x: center.x, y: center.y + radius },
    { x: center.x, y: center.y - radius },
  ];
}

function arcInfo(arc: { start: Point; mid: Point; end: Point }): ArcInfo | undefined {
  const circle = circumcircle(arc.start, arc.mid, arc.end);
  if (!circle || circle.radius <= 0) return undefined;
  const base = Math.atan2(arc.start.y - circle.center.y, arc.start.x - circle.center.x);
  const through = Math.atan2(arc.mid.y - circle.center.y, arc.mid.x - circle.center.x);
  const target = Math.atan2(arc.end.y - circle.center.y, arc.end.x - circle.center.x);
  const direction = normalizeAngle(through - base);
  if (direction === 0) return undefined;
  const sweep: 0 | 1 = direction > 0 ? 1 : 0;
  const span = sweep === 1 ? positiveModulo(target - base) : positiveModulo(base - target);
  if (span <= 0) return undefined;
  return { center: circle.center, radius: circle.radius, sweep, span };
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

function cubicBounds(p0: Point, p1: Point, p2: Point, p3: Point): Point[] {
  const result: Point[] = [p0, p3];
  for (const t of cubicExtrema(p0.x, p1.x, p2.x, p3.x)) {
    result.push({ x: cubicAt(p0.x, p1.x, p2.x, p3.x, t), y: p0.y });
  }
  for (const t of cubicExtrema(p0.y, p1.y, p2.y, p3.y)) {
    result.push({ x: p0.x, y: cubicAt(p0.y, p1.y, p2.y, p3.y, t) });
  }
  return result;
}

function cubicExtrema(p0: number, p1: number, p2: number, p3: number): number[] {
  const a = -p0 + 3 * p1 - 3 * p2 + p3;
  const b = 2 * (p0 - 2 * p1 + p2);
  const c = p1 - p0;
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
  return roots.filter((t) => t > 0 && t < 1);
}

function cubicAt(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const inv = 1 - t;
  return inv * inv * inv * p0 + 3 * inv * inv * t * p1 + 3 * inv * t * t * p2 + t * t * t * p3;
}
