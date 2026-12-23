import { redactControlCharacters } from "../../util/strings.js";

const MAX_ITEM_TEXT_LENGTH = 200;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export type KicadReportItemKind = "track" | "via" | "pad" | "footprint" | "zone" | "segment";

/**
 * A KiCad report item reduced to fields that are explicitly present in the
 * report. Unknown text is left out instead of being interpreted.
 */
export interface KicadReportItem {
  uuid?: string | undefined;
  kind?: KicadReportItemKind | undefined;
  reference?: string | undefined;
  pad?: string | undefined;
  net?: string | undefined;
  layer?: string | undefined;
  /** Millimetres, converted from the report's coordinate units. */
  x?: number | undefined;
  /** Millimetres, converted from the report's coordinate units. */
  y?: number | undefined;
}

type CoordinateUnits = "mm" | "in";

const KIND_PREFIXES: ReadonlyArray<readonly [string, KicadReportItemKind]> = [
  ["Track ", "track"],
  ["Via ", "via"],
  ["Pad ", "pad"],
  ["PTH pad ", "pad"],
  ["NPTH pad ", "pad"],
  ["Footprint ", "footprint"],
  ["Zone ", "zone"],
  ["Segment ", "segment"],
];

const NET_KINDS = new Set<KicadReportItemKind>(["track", "via", "pad", "zone"]);

export function parseKicadReportItems(
  raw: Record<string, unknown>,
  coordinateUnits?: string | undefined,
): KicadReportItem[] {
  const items = raw.items;
  if (!Array.isArray(items)) {
    return [];
  }
  const units = reportUnits(coordinateUnits ?? raw.coordinate_units);
  const output: KicadReportItem[] = [];
  for (const entry of items) {
    if (!isRecord(entry)) {
      continue;
    }
    const item = parseItem(entry, units);
    if (item) {
      output.push(item);
    }
  }
  return output;
}

function parseItem(entry: Record<string, unknown>, units: CoordinateUnits | undefined): KicadReportItem | undefined {
  const description = boundedText(entry.description);
  const kind = itemKind(description);
  const item: KicadReportItem = {};
  const uuid = itemUuid(entry.uuid);
  if (uuid) {
    item.uuid = uuid;
  }
  if (kind) {
    item.kind = kind;
  }
  const net = kind && NET_KINDS.has(kind) ? itemNet(description) : undefined;
  if (net) {
    item.net = net;
  }
  const pad = kind === "pad" ? padNumber(description) : undefined;
  if (pad) {
    item.pad = pad;
  }
  const reference = itemReference(description, kind);
  if (reference) {
    item.reference = reference;
  }
  const layer = itemLayer(description);
  if (layer) {
    item.layer = layer;
  }
  const position = itemPosition(entry.pos, units);
  if (position.x !== undefined) {
    item.x = position.x;
  }
  if (position.y !== undefined) {
    item.y = position.y;
  }
  return Object.keys(item).length > 0 ? item : undefined;
}

function itemKind(description: string | undefined): KicadReportItemKind | undefined {
  if (!description) {
    return undefined;
  }
  for (const [prefix, kind] of KIND_PREFIXES) {
    if (description.startsWith(prefix)) {
      return kind;
    }
  }
  return undefined;
}

function itemNet(description: string | undefined): string | undefined {
  const bounds = netBounds(description);
  return bounds.net;
}

function netBounds(description: string | undefined): { net?: string | undefined; end: number } {
  if (!description) {
    return { end: 0 };
  }
  const open = description.indexOf("[");
  if (open < 0) {
    return { end: 0 };
  }
  const close = description.indexOf("]", open + 1);
  if (close < 0) {
    return { end: 0 };
  }
  return { net: boundedText(description.slice(open + 1, close)), end: close + 1 };
}

function padNumber(description: string | undefined): string | undefined {
  if (!description) {
    return undefined;
  }
  const match = /^(?:PTH |NPTH )?pad ([^\s[\]]+)/iu.exec(description);
  return boundedText(match?.[1]);
}

function itemReference(description: string | undefined, kind: KicadReportItemKind | undefined): string | undefined {
  if (!description || !kind) {
    return undefined;
  }
  if (kind === "footprint") {
    return tokenAfter(description, "Footprint ");
  }
  if (kind === "pad") {
    const tail = description.slice(netBounds(description).end);
    return tokenAfter(tail, " of ");
  }
  return undefined;
}

function tokenAfter(value: string | undefined, marker: string): string | undefined {
  if (!value) {
    return undefined;
  }
  const index = value.indexOf(marker);
  if (index < 0) {
    return undefined;
  }
  const rest = value.slice(index + marker.length).trim();
  return boundedText(rest.split(/\s+/, 1)[0]);
}

function itemLayer(description: string | undefined): string | undefined {
  if (!description) {
    return undefined;
  }
  const marker = " on ";
  const index = description.lastIndexOf(marker);
  if (index < 0) {
    return undefined;
  }
  const suffix = description.slice(index + marker.length);
  const lengthIndex = suffix.indexOf(", length ");
  return boundedText(lengthIndex < 0 ? suffix : suffix.slice(0, lengthIndex));
}

function itemPosition(
  pos: unknown,
  units: CoordinateUnits | undefined,
): { x?: number | undefined; y?: number | undefined } {
  if (!isRecord(pos) || !units) {
    return {};
  }
  const x = millimetres(pos.x, units);
  const y = millimetres(pos.y, units);
  return {
    ...(x === undefined ? {} : { x }),
    ...(y === undefined ? {} : { y }),
  };
}

function millimetres(value: unknown, units: CoordinateUnits): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return undefined;
  }
  return units === "in" ? value * 25.4 : value;
}

function reportUnits(value: unknown): CoordinateUnits | undefined {
  if (value === "mm" || value === "in") {
    return value;
  }
  // KiCad's report default is millimetres when coordinate_units is absent.
  return value === undefined ? "mm" : undefined;
}

function itemUuid(value: unknown): string | undefined {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
    return undefined;
  }
  return value;
}

function boundedText(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const text = redactControlCharacters(value).trim();
  return text.length > 0 ? text.slice(0, MAX_ITEM_TEXT_LENGTH) : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
