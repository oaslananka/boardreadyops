import { type FootprintPlacement, verifiedFootprintPlacement } from "./footprint-placement.js";
import {
  directChildLists,
  findKiCadLists,
  type KiCadDocumentModel,
  listChildValue,
  listValue,
} from "./project-model.js";

export interface PcbOutlineBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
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
  | { kind: "curve"; p0: Point; p1: Point; p2: Point; p3: Point };

const SHAPES = ["line", "rect", "circle", "arc", "poly", "curve"] as const;
type Shape = (typeof SHAPES)[number];

/** Bounding box of Edge.Cuts geometry in board millimetres. */
export function boardOutlineBounds(model: KiCadDocumentModel): PcbOutlineBounds | undefined {
  const primitives = edgePrimitives(model);
  return primitives.length > 0 ? outlineBounds(primitives) : undefined;
}

/** Ends of two outline items closer than this belong together; KiCad joins them as well. */
const JOIN_TOLERANCE_MM = 0.01;

/** SVG path data of the Edge.Cuts shapes in board millimetres; empty when the outline is missing or open. */
export function boardOutlinePath(model: KiCadDocumentModel): string {
  const open: OpenPrimitive[] = [];
  let closed = "";
  for (const primitive of edgePrimitives(model)) {
    if (primitive.kind === "line" || primitive.kind === "arc" || primitive.kind === "curve") open.push(primitive);
    else closed += closedShape(primitive);
  }
  const chains = joinPrimitives(open);
  return chains === undefined ? "" : chains + closed;
}

type OpenPrimitive = Extract<EdgePrimitive, { kind: "line" | "arc" | "curve" }>;
type ClosedPrimitive = Exclude<EdgePrimitive, OpenPrimitive>;

function closedShape(shape: ClosedPrimitive): string {
  if (shape.kind === "rect") {
    return `M${at(shape.start)}H${mm(shape.end.x)}V${mm(shape.end.y)}H${mm(shape.start.x)}Z`;
  }
  if (shape.kind === "circle") {
    const r = mm(shape.radius);
    const width = mm(2 * shape.radius);
    const left = at({ x: shape.center.x - shape.radius, y: shape.center.y });
    return `M${left}a${r} ${r} 0 1 0 ${width} 0a${r} ${r} 0 1 0 -${width} 0Z`;
  }
  return `M${shape.points.map(at).join("L")}Z`;
}

function ends(primitive: OpenPrimitive): [Point, Point] {
  return primitive.kind === "curve" ? [primitive.p0, primitive.p3] : [primitive.start, primitive.end];
}

function reversed(primitive: OpenPrimitive): OpenPrimitive {
  if (primitive.kind === "curve") {
    return { kind: "curve", p0: primitive.p3, p1: primitive.p2, p2: primitive.p1, p3: primitive.p0 };
  }
  return { ...primitive, start: primitive.end, end: primitive.start };
}

/** Joins the items end to end. Undefined when one of the chains does not close. */
function joinPrimitives(primitives: readonly OpenPrimitive[]): string | undefined {
  const rest = [...primitives];
  let path = "";
  for (let first = rest.shift(); first; first = rest.shift()) {
    const [start, firstEnd] = ends(first);
    let end = firstEnd;
    path += `M${at(start)}${segment(first)}`;
    while (!near(end, start)) {
      const next = takeNext(rest, end);
      if (!next) return undefined;
      path += segment(next);
      end = ends(next)[1];
    }
    path += "Z";
  }
  return path;
}

/** Removes the item that starts or ends at the point and returns it in the direction of travel. */
function takeNext(rest: OpenPrimitive[], from: Point): OpenPrimitive | undefined {
  const index = rest.findIndex((primitive) => ends(primitive).some((end) => near(end, from)));
  const found = index < 0 ? undefined : rest.splice(index, 1).at(0);
  if (found === undefined) return undefined;
  return near(ends(found)[0], from) ? found : reversed(found);
}

function segment(primitive: OpenPrimitive): string {
  if (primitive.kind === "curve") return `C${at(primitive.p1)} ${at(primitive.p2)} ${at(primitive.p3)}`;
  const info = primitive.kind === "arc" ? arcInfo(primitive) : undefined;
  if (!info) return `L${at(primitive.end)}`;
  const radius = mm(info.radius);
  return `A${radius} ${radius} 0 ${info.span > Math.PI ? 1 : 0} ${info.sweep} ${at(primitive.end)}`;
}

function near(a: Point, b: Point): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) < JOIN_TOLERANCE_MM;
}

function at(point: Point): string {
  return `${mm(point.x)} ${mm(point.y)}`;
}

function mm(value: number): string {
  return String(Number(value.toFixed(3)));
}

/** The board edge: its own shapes, and the edge shapes that footprints bring with them. */
function edgePrimitives(model: KiCadDocumentModel): EdgePrimitive[] {
  const primitives: EdgePrimitive[] = [];
  for (const shape of SHAPES) {
    for (const list of findKiCadLists(model, `gr_${shape}`)) {
      if (listChildValue(list, "layer") !== "Edge.Cuts") continue;
      const primitive = parsePrimitive(shape, list);
      if (primitive) primitives.push(primitive);
    }
  }
  // KiCad 5 calls a footprint a module.
  for (const head of ["footprint", "module"]) {
    for (const footprint of findKiCadLists(model, head)) primitives.push(...footprintEdges(footprint));
  }
  return primitives;
}

/** A footprint's edge shapes are told from the footprint; here they are told from the board. */
function footprintEdges(footprint: Parameters<typeof directChildLists>[0]): EdgePrimitive[] {
  const local: EdgePrimitive[] = [];
  for (const shape of SHAPES) {
    for (const list of directChildLists(footprint, `fp_${shape}`)) {
      if (listChildValue(list, "layer") !== "Edge.Cuts") continue;
      const primitive = parsePrimitive(shape, list);
      if (primitive) local.push(primitive);
    }
  }
  if (local.length === 0) return [];
  // Without a placement that can be read, the shapes are left out rather than guessed at.
  const placement = verifiedFootprintPlacement(footprint);
  return placement ? local.map((primitive) => placed(primitive, placement)) : [];
}

/** The shape where the footprint stands. KiCad turns counterclockwise on a board whose y axis points down. */
function placed(primitive: EdgePrimitive, { x, y, rotation = 0 }: FootprintPlacement): EdgePrimitive {
  const angle = (rotation * Math.PI) / 180;
  const move = (point: Point): Point => ({
    x: x + point.x * Math.cos(angle) + point.y * Math.sin(angle),
    y: y + point.y * Math.cos(angle) - point.x * Math.sin(angle),
  });
  if (primitive.kind === "line") return { kind: "line", start: move(primitive.start), end: move(primitive.end) };
  if (primitive.kind === "arc") {
    return { kind: "arc", start: move(primitive.start), mid: move(primitive.mid), end: move(primitive.end) };
  }
  if (primitive.kind === "circle") return { ...primitive, center: move(primitive.center) };
  if (primitive.kind === "curve") {
    const { p0, p1, p2, p3 } = primitive;
    return { kind: "curve", p0: move(p0), p1: move(p1), p2: move(p2), p3: move(p3) };
  }
  if (primitive.kind === "poly") return { kind: "poly", points: primitive.points.map(move) };
  // A turned rectangle is no longer one with level sides.
  const { start, end } = primitive;
  return { kind: "poly", points: [start, { x: end.x, y: start.y }, end, { x: start.x, y: end.y }].map(move) };
}

function parsePrimitive(shape: Shape, list: Parameters<typeof directChildLists>[0]): EdgePrimitive | undefined {
  if (shape === "line") return linePrimitive(list);
  if (shape === "rect") return rectPrimitive(list);
  if (shape === "circle") return circlePrimitive(list);
  if (shape === "arc") return arcPrimitive(list);
  if (shape === "poly") return polyPrimitive(list);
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
  if (!start || !end) return undefined;
  if (mid) return { kind: "arc", start, mid, end };
  return legacyArc(start, end, Number(listChildValue(list, "angle")));
}

/** KiCad 5 names the centre "start" and the first point "end", and gives the angle the arc turns. */
function legacyArc(centre: Point, first: Point, angle: number): EdgePrimitive | undefined {
  if (!Number.isFinite(angle) || angle === 0) return undefined;
  const turned = (degrees: number): Point => {
    const radians = (degrees * Math.PI) / 180;
    const x = first.x - centre.x;
    const y = first.y - centre.y;
    return {
      x: centre.x + x * Math.cos(radians) - y * Math.sin(radians),
      y: centre.y + x * Math.sin(radians) + y * Math.cos(radians),
    };
  };
  return { kind: "arc", start: first, mid: turned(angle / 2), end: turned(angle) };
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
