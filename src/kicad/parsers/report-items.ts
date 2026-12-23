import type { FindingAffectedItem } from "../../util/affected-item.js";
import { redactControlCharacters } from "../../util/strings.js";

const MAX_ITEM_TEXT_LENGTH = 200;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

type CoordinateUnits = "mm" | "in";
type ItemKind = "track" | "via" | "pad" | "footprint" | "zone" | "segment" | "symbol" | "pin";

const KIND_PREFIXES: ReadonlyArray<readonly [string, ItemKind]> = [
  ["Track ", "track"],
  ["Via ", "via"],
  ["Blind via ", "via"],
  ["Buried via ", "via"],
  ["Micro via ", "via"],
  ["Pad ", "pad"],
  ["PTH pad ", "pad"],
  ["NPTH pad ", "pad"],
  ["Footprint ", "footprint"],
  ["Zone ", "zone"],
  ["Segment ", "segment"],
];

const NET_KINDS = new Set<ItemKind>(["track", "via", "pad", "zone"]);

function hasNetKind(kind: ItemKind | undefined): boolean {
  return kind !== undefined && NET_KINDS.has(kind);
}

interface SchematicInfo {
  kind: "symbol" | "pin";
  reference?: string | undefined;
  pad?: string | undefined;
}

interface LayerFields {
  layer?: string | undefined;
  layers?: string[] | undefined;
}

export function parseKicadReportItems(
  raw: Record<string, unknown>,
  coordinateUnits?: string | undefined,
): FindingAffectedItem[] {
  const items = raw.items;
  if (!Array.isArray(items)) {
    return [];
  }
  const units = reportUnits(coordinateUnits ?? raw.coordinate_units);
  const output: FindingAffectedItem[] = [];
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

function parseItem(
  entry: Record<string, unknown>,
  units: CoordinateUnits | undefined,
): FindingAffectedItem | undefined {
  const description = boundedText(entry.description);
  const item = itemTextFields(entry, description);
  addDefinedValues(item, itemPosition(entry.pos, units));
  return Object.keys(item).length > 0 ? item : undefined;
}

function itemTextFields(entry: Record<string, unknown>, description: string | undefined): FindingAffectedItem {
  const schematic = schematicInfo(description);
  const kind = itemKind(description) ?? schematic?.kind;
  const layers = itemLayer(description);
  return definedValues({
    uuid: itemUuid(entry.uuid),
    kind,
    net: hasNetKind(kind) ? netValue(description) : undefined,
    pad: itemPad(description, kind, schematic),
    reference: schematic?.reference ?? itemReference(description, kind),
    layer: layers.layer,
    layers: layers.layers,
  });
}

function itemPad(
  description: string | undefined,
  kind: ItemKind | undefined,
  schematic: SchematicInfo | undefined,
): string | undefined {
  if (kind === "pad") {
    return padNumber(description);
  }
  if (kind === "pin") {
    return schematic?.pad;
  }
  return undefined;
}

function definedValues(values: FindingAffectedItem): FindingAffectedItem {
  const defined: FindingAffectedItem = {};
  addDefinedValues(defined, values);
  return defined;
}

function addDefinedValues(target: FindingAffectedItem, values: FindingAffectedItem): void {
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined) {
      (target as Record<string, unknown>)[key] = value;
    }
  }
}

function itemKind(description: string | undefined): ItemKind | undefined {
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

function schematicInfo(description: string | undefined): SchematicInfo | undefined {
  if (!description?.startsWith("Symbol ")) {
    return undefined;
  }
  const rest = description.slice("Symbol ".length).trim();
  const pinMatch = /^(\S+)\s+Pin\s+(\S+)/.exec(rest);
  if (pinMatch !== null) {
    return {
      kind: "pin",
      reference: boundedText(pinMatch[1]),
      pad: boundedText(pinMatch[2]),
    };
  }
  const reference = boundedText(firstToken(rest));
  if (reference === undefined) {
    return undefined;
  }
  return { kind: "symbol", reference };
}

function netValue(description: string | undefined): string | undefined {
  if (!description) {
    return undefined;
  }
  const bounds = netBounds(description);
  if (bounds.net === undefined || isPlaceholder(bounds.net)) {
    return undefined;
  }
  return bounds.net;
}

function netBounds(description: string | undefined): { net?: string | undefined } {
  if (!description) {
    return {};
  }
  let cut = description.length;
  const ofIndex = markerIndex(description, " of ");
  if (ofIndex >= 0 && ofIndex < cut) {
    cut = ofIndex;
  }
  const onIndex = markerIndex(description, " on ");
  if (onIndex >= 0 && onIndex < cut) {
    cut = onIndex;
  }
  const prefix = description.slice(0, cut);
  const open = prefix.indexOf("[");
  if (open < 0) {
    return {};
  }
  const close = prefix.lastIndexOf("]");
  if (close <= open) {
    return {};
  }
  return { net: boundedText(prefix.slice(open + 1, close)) };
}

function markerIndex(description: string, marker: string): number {
  const boundary = Math.max(description.lastIndexOf("]"), description.lastIndexOf("'"));
  return description.indexOf(marker, boundary + 1);
}

function padNumber(description: string | undefined): string | undefined {
  if (!description) {
    return undefined;
  }
  const match = /^(?:(?:PTH|NPTH) )?pad ([^\s[]+)/iu.exec(description);
  if (match === null || match[1] === "of") {
    return undefined;
  }
  return boundedText(match[1]);
}

function itemReference(description: string | undefined, kind: ItemKind | undefined): string | undefined {
  if (!description) {
    return undefined;
  }
  const marker = referenceMarker(description, kind);
  if (marker === undefined) {
    return undefined;
  }
  const index = markerIndex(description, marker);
  if (index < 0) {
    return undefined;
  }
  const rest = description.slice(index + marker.length).trim();
  if (isPlaceholder(rest)) {
    return undefined;
  }
  const token = firstToken(rest);
  if (token === undefined || isPlaceholder(token)) {
    return undefined;
  }
  return boundedText(token);
}

function referenceMarker(description: string, kind: ItemKind | undefined): string | undefined {
  if (markerIndex(description, " of ") >= 0) {
    return " of ";
  }
  if (kind === "footprint") {
    return "Footprint ";
  }
  return undefined;
}

function itemLayer(description: string | undefined): LayerFields {
  if (!description) {
    return {};
  }
  const index = markerIndex(description, " on ");
  if (index < 0) {
    return {};
  }
  const suffix = description.slice(index + " on ".length);
  let cut = suffix.length;
  const lengthIndex = suffix.indexOf(", length ");
  if (lengthIndex >= 0 && lengthIndex < cut) {
    cut = lengthIndex;
  }
  const priorityIndex = suffix.indexOf(", priority ");
  if (priorityIndex >= 0 && priorityIndex < cut) {
    cut = priorityIndex;
  }
  const spec = boundedText(suffix.slice(0, cut));
  if (spec === undefined) {
    return {};
  }
  const names = layerNamesFromSpec(spec);
  if (names.length === 0) {
    return {};
  }
  if (names.length === 1) {
    return { layer: names[0] };
  }
  return { layers: names };
}

const LAYER_SEPARATORS = [", ", " and ", " - "] as const;

function layerNamesFromSpec(spec: string): string[] {
  const names: string[] = [];
  for (const raw of splitLayerParts(spec, LAYER_SEPARATORS)) {
    const name = raw.trim();
    if (name.length > 0 && !isPlaceholder(name) && !isMoreCount(name)) {
      names.push(name);
    }
  }
  return names;
}

function splitLayerParts(value: string, separators: readonly string[]): string[] {
  let parts = [value];
  for (const separator of separators) {
    parts = parts.flatMap((part) => part.split(separator));
  }
  return parts;
}

function isMoreCount(value: string): boolean {
  return /^[0-9]+ more$/u.test(value);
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

function isPlaceholder(value: string | undefined): boolean {
  return value !== undefined && /^<.*>$/u.test(value);
}

function firstToken(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  return trimmed.split(/\s+/)[0];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
