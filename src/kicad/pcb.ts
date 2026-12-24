import { oncePerRun } from "../util/run-scope.js";
import { boardOutlinePath } from "./board-outline.js";
import { verifiedFootprintPlacement } from "./footprint-placement.js";
import { readDesignFile } from "./parsers/project-files.js";
import type { KiCadDocumentModel } from "./project-model.js";
import {
  descendantScalars,
  directChildLists,
  findKiCadLists,
  listChildValue,
  listHead,
  listValue,
  parseKicadDocument,
  propertyValue,
  sourceText,
} from "./project-model.js";
import type { SexprListNode } from "./sexpr.js";

export interface PcbFootprint {
  reference: string;
  footprint: string;
  dnp: boolean;
  /** True only for KiCad's own "do not populate" attribute; `dnp` also trusts the text "not populated". */
  dnpAttribute: boolean;
  boardOnly: boolean;
  /** Linked to a schematic symbol; false for a part that was placed only on the board. */
  hasSymbol: boolean;
  /** Present as the `exclude_from_pos_files` footprint attribute. */
  excludeFromPosFiles: boolean;
  /** Present as the `exclude_from_bom` footprint attribute. */
  excludeFromBom: boolean;
  mountType?: "smd" | "through_hole" | "virtual" | "unknown" | undefined;
  layers: string[];
  at?:
    | {
        x: number;
        y: number;
        rotation?: number | undefined;
      }
    | undefined;
}

export interface PcbOutlineBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface ParsedPcb {
  footprints: PcbFootprint[];
  /** Only a verified rectangle or quarter-arc rounded rectangle has a known native plot transform. */
  outlineBounds?: PcbOutlineBounds | undefined;
  revision?: string | undefined;
  drillSizes: string[];
  layerNames: string[];
  copperLayers: string[];
  /** Actual plot-capable copper, including KiCad jumper-layer designation. */
  plotCopperLayers: string[];
  copperAreas: Map<string, number>;
  boardArea?: number | undefined;
  outlineClosed: boolean;
  copperLayerCount: number;
  stackupLayerCount?: number | undefined;
  designBlockInstances: number;
}

export function parsePcb(file: string): Promise<ParsedPcb> {
  return oncePerRun(`read ${file}`, async () => {
    const text = (await readDesignFile(file)) ?? "";
    return describePcb(parseKicadDocument(text, "pcb"));
  });
}

/** The same facts from a board that is already parsed. */
export function describePcb(model: KiCadDocumentModel): ParsedPcb {
  const copperLayerNames = copperLayers(model);
  const outlineBounds = rectangularOutlineBounds(model) ?? roundedRectangleOutlineBounds(model);
  return {
    footprints: footprints(model),
    revision: revision(model),
    drillSizes: drillSizes(model),
    layerNames: layerNames(model),
    copperLayers: copperLayerNames,
    plotCopperLayers: pcbPlotLayers(model),
    copperAreas: copperAreas(model),
    boardArea: boardArea(model),
    ...(outlineBounds ? { outlineBounds } : {}),
    outlineClosed: isOutlineClosed(model),
    copperLayerCount: copperLayerNames.length,
    stackupLayerCount: stackupLayerCount(model),
    designBlockInstances: findKiCadLists(model, "design_block_instance").length,
  };
}

function footprints(model: KiCadDocumentModel): PcbFootprint[] {
  const parsed: PcbFootprint[] = [];
  for (const footprint of findKiCadLists(model, "footprint")) {
    const reference = propertyValue(footprint, "Reference");
    if (!reference) {
      continue;
    }
    const attributes = new Set(directChildLists(footprint, "attr").flatMap((attr) => descendantScalars(attr).slice(1)));

    parsed.push({
      reference,
      footprint: listValue(footprint) ?? "",
      dnp: attributes.has("dnp") || /not\s+populated/i.test(sourceText(model, footprint)),
      dnpAttribute: attributes.has("dnp"),
      boardOnly: attributes.has("board_only"),
      hasSymbol: directChildLists(footprint, "path").length > 0,
      excludeFromPosFiles: attributes.has("exclude_from_pos_files"),
      excludeFromBom: attributes.has("exclude_from_bom"),
      mountType: footprintMountType(footprint, attributes),
      layers: findKiCadLists(footprint, "layer")
        .map((layer) => listValue(layer) ?? "")
        .filter(Boolean),
      at: footprintPosition(footprint),
    });
  }
  return parsed;
}

function footprintMountType(footprint: SexprListNode, attributes: Set<string>): PcbFootprint["mountType"] {
  const padTypes = findKiCadLists(footprint, "pad").map((pad) => listValue(pad, 2));
  if (padTypes.includes("smd")) {
    return "smd";
  }
  if (padTypes.some((type) => type === "thru_hole" || type === "np_thru_hole")) {
    return "through_hole";
  }
  if (attributes.has("smd")) {
    return "smd";
  }
  if (attributes.has("through_hole")) {
    return "through_hole";
  }
  if (attributes.has("virtual")) {
    return "virtual";
  }
  return "unknown";
}

function footprintPosition(footprint: SexprListNode): PcbFootprint["at"] {
  return verifiedFootprintPlacement(footprint);
}

function revision(model: KiCadDocumentModel): string | undefined {
  const titleBlock = findKiCadLists(model, "title_block")[0];
  return (
    (titleBlock ? listChildValue(titleBlock, "rev") : undefined) ??
    firstListValue(model, "rev") ??
    firstListValue(model, "revision")
  );
}

function drillSizes(model: KiCadDocumentModel): string[] {
  return findKiCadLists(model, "drill")
    .map((drill) => listValue(drill))
    .filter((value): value is string => Boolean(value && Number.isFinite(Number(value))));
}

function pcbPlotLayers(model: KiCadDocumentModel): string[] {
  const definitions = findKiCadLists(model, "layers")[0];
  if (!definitions) return copperLayers(model);
  const layers = directChildLists(definitions)
    .filter((layer) => ["signal", "power", "jumper"].includes(listValue(layer, 2) ?? ""))
    .map((layer) => listValue(layer, 1) ?? "")
    .filter((layer) => /^(?:F|B|In\d+)\.Cu$/u.test(layer));
  return layers.length ? [...new Set(layers)] : copperLayers(model);
}

/** Every layer the board has, by KiCad's own names; without a layer table, the layers its items use. */
function layerNames(model: KiCadDocumentModel): string[] {
  const table = findKiCadLists(model, "layers").at(0);
  const defined = (table ? directChildLists(table) : []).map((layer) => listValue(layer, 1) ?? "").filter(Boolean);
  const used = () => findKiCadLists(model, "layer").map((layer) => listValue(layer) ?? "");
  return [...new Set(defined.length > 0 ? defined : used())];
}

function copperLayers(model: KiCadDocumentModel): string[] {
  const layerBlock = findKiCadLists(model, "layers")[0];
  if (layerBlock) {
    const layers = directChildLists(layerBlock)
      .filter((layer) => /^\d+$/.test(listHead(layer) ?? ""))
      .filter((layer) => ["signal", "power"].includes(listValue(layer, 2) ?? ""))
      .map((layer) => listValue(layer, 1) ?? "")
      .filter(Boolean);
    if (layers.length > 0) {
      return [...new Set(layers)];
    }
  }
  return [
    ...new Set(
      findKiCadLists(model, "layer")
        .map((layer) => listValue(layer) ?? "")
        .filter((layer) => layer.endsWith(".Cu")),
    ),
  ];
}

function copperAreas(model: KiCadDocumentModel): Map<string, number> {
  const areas = new Map<string, number>();
  for (const zone of findKiCadLists(model, "zone")) {
    const layer = layerName(zone);
    if (!layer) {
      continue;
    }
    for (const polygon of findKiCadLists(zone, "filled_polygon")) {
      const area = polygonAreaFromList(polygon);
      if (area > 0) {
        areas.set(layer, (areas.get(layer) ?? 0) + area);
      }
    }
  }
  return areas;
}

function rectangularOutlineBounds(model: KiCadDocumentModel): PcbOutlineBounds | undefined {
  const rectangles = edgePrimitiveLists(model, "gr_rect");
  // Multiple/disconnected Edge.Cuts shapes or arcs require a real board geometry API,
  // not guessed pixel coordinates. Fail closed.
  if (
    rectangles.length !== 1 ||
    ["gr_line", "gr_arc", "gr_circle", "gr_poly", "gr_curve"].some((name) => edgePrimitiveLists(model, name).length > 0)
  )
    return undefined;
  const rect = rectangles[0] && startEndFromList(rectangles[0]);
  if (!rect) return undefined;
  const minX = Math.min(rect.start.x, rect.end.x);
  const minY = Math.min(rect.start.y, rect.end.y);
  const maxX = Math.max(rect.start.x, rect.end.x);
  const maxY = Math.max(rect.start.y, rect.end.y);
  return maxX > minX && maxY > minY ? { minX, minY, maxX, maxY } : undefined;
}

/**
 * KiCad's --fit-page-to-board SVG has the exact design extent for a closed,
 * axis-aligned rounded rectangle. Verify all four quarter-circles and all
 * straight sides before mapping DRC source coordinates onto that SVG.
 * Other arbitrary arcs, polygon edges, cutouts and ambiguous loops are
 * deliberately not mapped; a misleading fault marker is worse than none.
 */
function straightRoundedRectangleSides(
  lines: SexprListNode[],
): { horizontal: Segment[]; vertical: Segment[] } | undefined {
  const horizontal: Segment[] = [];
  const vertical: Segment[] = [];
  for (const block of lines) {
    const segment = startEndFromList(block);
    if (!segment) return undefined;
    if (Math.abs(segment.start.y - segment.end.y) < 0.0001 && Math.abs(segment.start.x - segment.end.x) > 0.001) {
      horizontal.push(segment);
    } else if (
      Math.abs(segment.start.x - segment.end.x) < 0.0001 &&
      Math.abs(segment.start.y - segment.end.y) > 0.001
    ) {
      vertical.push(segment);
    } else {
      return undefined;
    }
  }
  return horizontal.length === 2 && vertical.length === 2 ? { horizontal, vertical } : undefined;
}

function completeRoundedRectangleSides(horizontal: Segment[], vertical: Segment[], bounds: PcbOutlineBounds): boolean {
  const near = (a: number, b: number) => Math.abs(a - b) < 0.0001;
  return (
    bounds.maxX > bounds.minX &&
    bounds.maxY > bounds.minY &&
    horizontal.every((line) => near(line.start.y, bounds.minY) || near(line.start.y, bounds.maxY)) &&
    vertical.every((line) => near(line.start.x, bounds.minX) || near(line.start.x, bounds.maxX)) &&
    horizontal.some((line) => near(line.start.y, bounds.minY)) &&
    horizontal.some((line) => near(line.start.y, bounds.maxY)) &&
    vertical.some((line) => near(line.start.x, bounds.minX)) &&
    vertical.some((line) => near(line.start.x, bounds.maxX))
  );
}

function registerVerifiedQuarterCorner(
  arc: SexprListNode,
  hEnds: Point[],
  vEnds: Point[],
  bounds: PcbOutlineBounds,
  used: Set<Point>,
  corners: Set<string>,
): boolean {
  const start = pointFromChild(arc, "start");
  const mid = pointFromChild(arc, "mid");
  const end = pointFromChild(arc, "end");
  if (!start || !mid || !end) return false;
  // Each quarter-circle must connect exactly one unused horizontal endpoint
  // to one unused vertical endpoint, with genuine radius and midpoint.
  const h = hEnds.find((point) => samePoint(point, start)) ?? hEnds.find((point) => samePoint(point, end));
  const v = vEnds.find((point) => samePoint(point, start)) ?? vEnds.find((point) => samePoint(point, end));
  if (!h || !v || used.has(h) || used.has(v) || samePoint(start, h) === samePoint(start, v)) return false;
  const rX = Math.abs(v.x - h.x);
  const rY = Math.abs(h.y - v.y);
  if (!(rX > 0.001 && rX < Math.min(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) / 2)) return false;
  if (Math.abs(rX - rY) > 0.002) return false;
  if (
    Math.abs(mid.x - (h.x + (v.x - h.x) / Math.SQRT2)) > 0.002 ||
    Math.abs(mid.y - (v.y + (h.y - v.y) / Math.SQRT2)) > 0.002
  )
    return false;
  const corner = `${Math.abs(h.y - bounds.minY) < 0.0001 ? "top" : "bottom"}:${Math.abs(v.x - bounds.minX) < 0.0001 ? "left" : "right"}`;
  if (corners.has(corner)) return false;
  corners.add(corner);
  used.add(h);
  used.add(v);
  return true;
}

function roundedRectangleOutlineBounds(model: KiCadDocumentModel): PcbOutlineBounds | undefined {
  const lines = edgePrimitiveLists(model, "gr_line");
  const arcs = edgePrimitiveLists(model, "gr_arc");
  if (
    lines.length !== 4 ||
    arcs.length !== 4 ||
    ["gr_rect", "gr_circle", "gr_poly", "gr_curve"].some((name) => edgePrimitiveLists(model, name).length > 0)
  )
    return undefined;

  const sides = straightRoundedRectangleSides(lines);
  if (!sides) return undefined;
  const hEnds = sides.horizontal.flatMap((segment) => [segment.start, segment.end]);
  const vEnds = sides.vertical.flatMap((segment) => [segment.start, segment.end]);
  const ends = [...hEnds, ...vEnds];
  if (ends.some((point, index) => ends.slice(index + 1).some((other) => samePoint(point, other)))) return undefined;
  const bounds = {
    minX: Math.min(...ends.map((point) => point.x)),
    maxX: Math.max(...ends.map((point) => point.x)),
    minY: Math.min(...ends.map((point) => point.y)),
    maxY: Math.max(...ends.map((point) => point.y)),
  };
  if (!completeRoundedRectangleSides(sides.horizontal, sides.vertical, bounds)) return undefined;

  const used = new Set<Point>();
  const corners = new Set<string>();
  for (const arc of arcs) {
    if (!registerVerifiedQuarterCorner(arc, hEnds, vEnds, bounds, used, corners)) return undefined;
  }
  return corners.size === 4 && used.size === 8 ? bounds : undefined;
}

function boardArea(model: KiCadDocumentModel): number | undefined {
  const rect = edgePrimitiveLists(model, "gr_rect")
    .map((block) => startEndFromList(block))
    .find((segment): segment is Segment => Boolean(segment));
  if (rect) {
    return Math.abs((rect.end.x - rect.start.x) * (rect.end.y - rect.start.y));
  }
  const circle = edgePrimitiveLists(model, "gr_circle")
    .map((block) => circleRadiusPoints(block))
    .find((segment): segment is Segment => Boolean(segment));
  if (circle) {
    const radius = distance(circle.start, circle.end);
    return Math.PI * radius * radius;
  }
  return orderedLoopArea(edgeSegments(model));
}

function isOutlineClosed(model: KiCadDocumentModel): boolean {
  if (edgePrimitiveLists(model, "gr_rect").length > 0 || edgePrimitiveLists(model, "gr_circle").length > 0) {
    return true;
  }
  const counts = new Map<string, number>();
  for (const segment of edgeSegments(model)) {
    for (const point of [segment.start, segment.end]) {
      const key = `${point.x.toFixed(4)},${point.y.toFixed(4)}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  if (counts.size > 0 && [...counts.values()].every((count) => count === 2)) return true;
  // Curves, and edges that footprints bring with them, close outlines the lines alone leave open.
  return boardOutlinePath(model) !== "";
}

function stackupLayerCount(model: KiCadDocumentModel): number | undefined {
  const stackup = findKiCadLists(model, "stackup")[0];
  if (!stackup) {
    return undefined;
  }
  return findKiCadLists(stackup, "layer").filter((layer) => (listValue(layer) ?? "").endsWith(".Cu")).length;
}

interface Point {
  x: number;
  y: number;
}

interface Segment {
  start: Point;
  end: Point;
}

function edgeSegments(model: KiCadDocumentModel): Segment[] {
  return [...edgePrimitiveLists(model, "gr_line"), ...edgePrimitiveLists(model, "gr_arc")]
    .map(startEndFromList)
    .filter((segment): segment is Segment => Boolean(segment));
}

function edgePrimitiveLists(model: KiCadDocumentModel, head: string): SexprListNode[] {
  return findKiCadLists(model, head).filter((block) => layerName(block) === "Edge.Cuts");
}

function startEndFromList(list: SexprListNode): Segment | undefined {
  const start = pointFromChild(list, "start");
  const end = pointFromChild(list, "end");
  if (!start || !end) {
    return undefined;
  }
  return { start, end };
}

function circleRadiusPoints(list: SexprListNode): Segment | undefined {
  const center = pointFromChild(list, "center");
  const end = pointFromChild(list, "end");
  if (!center || !end) {
    return undefined;
  }
  return { start: center, end };
}

function pointFromChild(list: SexprListNode, head: string): Point | undefined {
  const child = directChildLists(list, head)[0];
  return child ? pointFromList(child) : undefined;
}

function pointFromList(list: SexprListNode): Point | undefined {
  const x = Number(listValue(list, 1));
  const y = Number(listValue(list, 2));
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return undefined;
  }
  return { x, y };
}

function layerName(list: SexprListNode): string | undefined {
  return listChildValue(list, "layer");
}

function polygonAreaFromList(list: SexprListNode): number {
  const pointSets = findKiCadLists(list, "pts")
    .map(pointsFromList)
    .filter((points) => points.length >= 3);
  if (pointSets.length === 0) {
    return 0;
  }
  const outer = pointSets[0] as Point[];
  const holes = pointSets.slice(1);
  return Math.max(0, polygonArea(outer) - holes.reduce((sum, points) => sum + polygonArea(points), 0));
}

function orderedLoopArea(segments: Segment[]): number | undefined {
  if (segments.length < 3) {
    return undefined;
  }
  const unused = [...segments];
  const areas: number[] = [];
  while (unused.length > 0) {
    const first = unused.shift() as Segment;
    const points = [first.start, first.end];
    while (!samePoint(points[0] as Point, points.at(-1) as Point)) {
      const tail = points.at(-1) as Point;
      const nextIndex = unused.findIndex((segment) => samePoint(segment.start, tail) || samePoint(segment.end, tail));
      if (nextIndex === -1) {
        return undefined;
      }
      const [next] = unused.splice(nextIndex, 1) as [Segment];
      points.push(samePoint(next.start, tail) ? next.end : next.start);
    }
    areas.push(polygonArea(points.slice(0, -1)));
  }
  const [outer, ...holes] = areas.toSorted((left, right) => right - left);
  if (!outer) {
    return undefined;
  }
  return Math.max(0, outer - holes.reduce((sum, area) => sum + area, 0));
}

function samePoint(left: Point, right: Point): boolean {
  return Math.abs(left.x - right.x) < 0.0001 && Math.abs(left.y - right.y) < 0.0001;
}

function distance(left: Point, right: Point): number {
  return Math.hypot(left.x - right.x, left.y - right.y);
}

function pointsFromList(list: SexprListNode): Point[] {
  return directChildLists(list, "xy")
    .map(pointFromList)
    .filter((point): point is Point => Boolean(point));
}

function polygonArea(points: Point[]): number {
  let sum = 0;
  for (const [index, point] of points.entries()) {
    const next = points[(index + 1) % points.length];
    if (next) {
      sum += point.x * next.y - next.x * point.y;
    }
  }
  return Math.abs(sum / 2);
}

function firstListValue(model: KiCadDocumentModel, head: string): string | undefined {
  const list = findKiCadLists(model, head)[0];
  return list ? listValue(list) : undefined;
}
