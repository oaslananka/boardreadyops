/**
 * How much of each copper layer is copper: filled zones, tracks, vias, pads and copper drawings.
 *
 * The shapes are painted on a grid, so that copper lying over copper counts once: a track inside a
 * filled zone adds nothing. Drilled holes are taken out again. The grid has about a million cells,
 * which keeps the error well below a tenth of a percent of a board.
 */
import type { KiCadDocumentModel } from "./project-model.js";
import { directChildLists, findKiCadLists, listChildValue, listHead, listValue } from "./project-model.js";
import type { SexprListNode } from "./sexpr.js";

interface Point {
  x: number;
  y: number;
}

/** One polygon to paint. The first ring is the outline; further rings are holes in it. */
type Shape = Point[][];

interface Board {
  layers: string[];
  copper: Map<string, Shape[]>;
  holes: Shape[];
}

const CIRCLE_SIDES = 32;
/** A regular polygon with this factor on its radius has the area of the circle. */
const CIRCLE_SCALE = Math.sqrt((2 * Math.PI) / (CIRCLE_SIDES * Math.sin((2 * Math.PI) / CIRCLE_SIDES)));
const SMALLEST_CELL_MM = 0.025;
const CELLS = 1_000_000;

/** Copper area in mm2 for every layer that has copper on it. */
export function copperAreas(model: KiCadDocumentModel, layers: readonly string[]): Map<string, number> {
  const board: Board = { layers: [...layers], copper: new Map(), holes: [] };
  collectZones(model, board);
  collectTracks(model, board);
  collectPolygons(model, board);
  collectVias(model, board);
  collectPads(model, board);
  return paint(board);
}

function add(board: Board, layer: string, shape: Shape): void {
  const shapes = board.copper.get(layer);
  if (shapes) shapes.push(shape);
  else board.copper.set(layer, [shape]);
}

/** "*.Cu" and "F&B.Cu" stand for several layers; mask and paste layers are not copper. */
function copperLayersOf(list: SexprListNode, board: Board): string[] {
  const several = directChildLists(list, "layers").at(0);
  const names = several
    ? several.children.slice(1).map((_, index) => listValue(several, index + 1) ?? "")
    : [listChildValue(list, "layer") ?? ""];
  return names.flatMap((name) => {
    if (name === "*.Cu") return board.layers;
    if (name === "F&B.Cu") return ["F.Cu", "B.Cu"];
    return board.layers.includes(name) || name.endsWith(".Cu") ? [name] : [];
  });
}

function collectZones(model: KiCadDocumentModel, board: Board): void {
  for (const zone of findKiCadLists(model, "zone")) {
    for (const polygon of findKiCadLists(zone, "filled_polygon")) {
      const rings = findKiCadLists(polygon, "pts")
        .map(points)
        .filter((ring) => ring.length >= 3);
      if (rings.length === 0) continue;
      for (const layer of copperLayersOf(listChildValue(polygon, "layer") ? polygon : zone, board)) {
        add(board, layer, rings);
      }
    }
  }
}

function collectTracks(model: KiCadDocumentModel, board: Board): void {
  for (const head of ["segment", "arc", "gr_line"]) {
    for (const track of findKiCadLists(model, head)) addTrack(track, board);
  }
}

function addTrack(track: SexprListNode, board: Board): void {
  const stroke = directChildLists(track, "stroke").at(0);
  const width = numberAt(directChildLists(stroke ?? track, "width")[0], 1);
  const start = pointOf(track, "start");
  const end = pointOf(track, "end");
  if (!width || !start || !end) return;
  const mid = pointOf(track, "mid");
  // An arc goes through its middle point; a straight track has none.
  const legs: [Point, Point][] = mid
    ? [
        [start, mid],
        [mid, end],
      ]
    : [[start, end]];
  const pieces = legs.map(([from, to]) => capsule(from, to, width / 2));
  for (const layer of copperLayersOf(track, board)) {
    for (const piece of pieces) add(board, layer, [piece]);
  }
}

function collectPolygons(model: KiCadDocumentModel, board: Board): void {
  for (const polygon of findKiCadLists(model, "gr_poly")) {
    const ring = points(directChildLists(polygon, "pts")[0] ?? polygon);
    if (ring.length < 3) continue;
    for (const layer of copperLayersOf(polygon, board)) add(board, layer, [ring]);
  }
}

function collectVias(model: KiCadDocumentModel, board: Board): void {
  for (const via of findKiCadLists(model, "via")) {
    const at = pointOf(via, "at");
    const size = numberAt(directChildLists(via, "size")[0], 1);
    if (!at || !size) continue;
    for (const layer of viaLayers(via, board)) add(board, layer, [capsule(at, at, size / 2)]);
    const drill = numberAt(directChildLists(via, "drill")[0], 1);
    if (drill) board.holes.push([capsule(at, at, drill / 2)]);
  }
}

/** A via has copper on its two end layers and on every layer between them. */
function viaLayers(via: SexprListNode, board: Board): string[] {
  const ends = copperLayersOf(via, board);
  const positions = ends.map((layer) => board.layers.indexOf(layer)).filter((index) => index >= 0);
  if (positions.length < 2) return ends;
  return board.layers.slice(Math.min(...positions), Math.max(...positions) + 1);
}

function collectPads(model: KiCadDocumentModel, board: Board): void {
  for (const footprint of findKiCadLists(model, "footprint")) {
    const at = directChildLists(footprint, "at")[0];
    const origin = { x: numberAt(at, 1) ?? 0, y: numberAt(at, 2) ?? 0 };
    const turn = numberAt(at, 3) ?? 0;
    for (const pad of directChildLists(footprint, "pad")) addPad(pad, origin, turn, board);
  }
}

function addPad(pad: SexprListNode, origin: Point, turn: number, board: Board): void {
  const at = directChildLists(pad, "at")[0];
  const size = directChildLists(pad, "size")[0];
  const width = numberAt(size, 1);
  const height = numberAt(size, 2);
  if (!width || !height) return;
  const offset = rotate({ x: numberAt(at, 1) ?? 0, y: numberAt(at, 2) ?? 0 }, turn);
  const center = { x: origin.x + offset.x, y: origin.y + offset.y };
  // The angle of a pad in the file already includes the angle of its footprint.
  const angle = numberAt(at, 3) ?? 0;
  const place = (point: Point): Point => {
    const turned = rotate(point, angle);
    return { x: center.x + turned.x, y: center.y + turned.y };
  };

  addHole(pad, place, board);
  if (listValue(pad, 2) === "np_thru_hole") return;
  const outline = padOutline(pad, width, height).map(place);
  for (const layer of copperLayersOf(pad, board)) add(board, layer, [outline]);
}

function addHole(pad: SexprListNode, place: (point: Point) => Point, board: Board): void {
  const drill = directChildLists(pad, "drill").at(0);
  if (!drill) return;
  const oval = listValue(drill, 1) === "oval";
  const width = numberAt(drill, oval ? 2 : 1);
  if (!width) return;
  const height = (oval ? numberAt(drill, 3) : undefined) ?? width;
  board.holes.push([stadium(width, height).map(place)]);
}

/** The pad around its own middle, before it is turned and moved. */
function padOutline(pad: SexprListNode, width: number, height: number): Point[] {
  const shape = listValue(pad, 3);
  if (shape === "circle" || shape === "oval") return stadium(width, height);
  const ratio = numberAt(directChildLists(pad, "roundrect_rratio")[0], 1) ?? 0;
  const radius = shape === "roundrect" ? ratio * Math.min(width, height) : 0;
  return roundedRectangle(width, height, radius);
}

function stadium(width: number, height: number): Point[] {
  const radius = Math.min(width, height) / 2;
  const reach = (Math.max(width, height) - Math.min(width, height)) / 2;
  const along = width >= height ? { x: reach, y: 0 } : { x: 0, y: reach };
  return capsule({ x: -along.x, y: -along.y }, along, radius);
}

function roundedRectangle(width: number, height: number, radius: number): Point[] {
  const x = width / 2;
  const y = height / 2;
  if (radius <= 0) {
    return [
      { x: -x, y: -y },
      { x, y: -y },
      { x, y },
      { x: -x, y },
    ];
  }
  const corners: [number, number, number][] = [
    [x - radius, y - radius, 0],
    [-x + radius, y - radius, 90],
    [-x + radius, -y + radius, 180],
    [x - radius, -y + radius, 270],
  ];
  return corners.flatMap(([cx, cy, from]) =>
    Array.from({ length: CIRCLE_SIDES / 4 + 1 }, (_, step) => {
      const angle = ((from + (step * 360) / CIRCLE_SIDES) * Math.PI) / 180;
      return { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
    }),
  );
}

/** A line with round ends, as one polygon; a circle when both ends are the same point. */
function capsule(from: Point, to: Point, radius: number): Point[] {
  const scaled = radius * CIRCLE_SCALE;
  const direction = Math.atan2(to.y - from.y, to.x - from.x);
  const half = CIRCLE_SIDES / 2;
  const end = (center: Point, start: number): Point[] =>
    Array.from({ length: half + 1 }, (_, step) => {
      const angle = start + (step * Math.PI) / half;
      return { x: center.x + scaled * Math.cos(angle), y: center.y + scaled * Math.sin(angle) };
    });
  return [...end(to, direction - Math.PI / 2), ...end(from, direction + Math.PI / 2)];
}

/** KiCad turns counter-clockwise on a screen whose y axis points down. */
function rotate(point: Point, degrees: number): Point {
  const angle = (degrees * Math.PI) / 180;
  return {
    x: point.x * Math.cos(angle) + point.y * Math.sin(angle),
    y: -point.x * Math.sin(angle) + point.y * Math.cos(angle),
  };
}

interface Grid {
  left: number;
  top: number;
  cell: number;
  columns: number;
  rows: number;
}

function paint(board: Board): Map<string, number> {
  const grid = gridFor([...board.copper.values()].flat());
  const areas = new Map<string, number>();
  if (!grid) return areas;
  const cells = new Uint8Array(grid.columns * grid.rows);
  for (const [layer, shapes] of board.copper) {
    cells.fill(0);
    for (const shape of shapes) fill(cells, grid, shape, 1);
    for (const hole of board.holes) fill(cells, grid, hole, 0);
    let painted = 0;
    for (const value of cells) painted += value;
    if (painted > 0) areas.set(layer, painted * grid.cell * grid.cell);
  }
  return areas;
}

function gridFor(shapes: readonly Shape[]): Grid | undefined {
  let left = Number.POSITIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  for (const shape of shapes) {
    for (const point of shape[0] ?? []) {
      left = Math.min(left, point.x);
      right = Math.max(right, point.x);
      top = Math.min(top, point.y);
      bottom = Math.max(bottom, point.y);
    }
  }
  if (!(right > left && bottom > top)) return undefined;
  const cell = Math.max(SMALLEST_CELL_MM, Math.sqrt(((right - left) * (bottom - top)) / CELLS));
  return { left, top, cell, columns: Math.ceil((right - left) / cell), rows: Math.ceil((bottom - top) / cell) };
}

/** Sets every cell whose middle lies inside the outline and outside its holes. */
function fill(cells: Uint8Array, grid: Grid, shape: Shape, value: 0 | 1): void {
  const crossings = new Map<number, number[]>();
  for (const ring of shape) {
    // The last corner closes the ring with the first one.
    let from = ring.at(-1);
    for (const to of ring) {
      if (from) cross(crossings, grid, from, to);
      from = to;
    }
  }
  const column = (x: number) => Math.min(grid.columns, Math.max(0, Math.ceil((x - grid.left) / grid.cell - 0.5)));
  for (const [row, found] of crossings) {
    found.sort((a, b) => a - b);
    const start = row * grid.columns;
    // The row is inside the shape from every odd crossing to the one after it.
    let from: number | undefined;
    for (const x of found) {
      if (from === undefined) {
        from = column(x);
      } else {
        cells.fill(value, start + from, start + column(x));
        from = undefined;
      }
    }
  }
}

/** Notes where one edge of a polygon crosses the middle line of each row it passes. */
function cross(crossings: Map<number, number[]>, grid: Grid, a: Point, b: Point): void {
  if (a.y === b.y) return;
  const [low, high] = a.y < b.y ? [a, b] : [b, a];
  const first = Math.max(0, Math.ceil((low.y - grid.top) / grid.cell - 0.5));
  const end = Math.min(grid.rows, Math.ceil((high.y - grid.top) / grid.cell - 0.5));
  for (let row = first; row < end; row += 1) {
    const y = grid.top + (row + 0.5) * grid.cell;
    const x = low.x + ((y - low.y) / (high.y - low.y)) * (high.x - low.x);
    const found = crossings.get(row);
    if (found) found.push(x);
    else crossings.set(row, [x]);
  }
}

function points(list: SexprListNode): Point[] {
  return list.children.flatMap((child) => {
    if (child.kind !== "list" || listHead(child) !== "xy") return [];
    const x = numberAt(child, 1);
    const y = numberAt(child, 2);
    return x === undefined || y === undefined ? [] : [{ x, y }];
  });
}

function pointOf(list: SexprListNode, head: string): Point | undefined {
  const child = directChildLists(list, head)[0];
  const x = numberAt(child, 1);
  const y = numberAt(child, 2);
  return x === undefined || y === undefined ? undefined : { x, y };
}

function numberAt(list: SexprListNode | undefined, index: number): number | undefined {
  if (!list) return undefined;
  const value = Number(listValue(list, index));
  return Number.isFinite(value) ? value : undefined;
}
