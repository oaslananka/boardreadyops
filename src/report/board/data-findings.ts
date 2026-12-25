import type { Finding, Severity } from "../../core/findings.js";
import { isExcludedInKicad, severityRankValue } from "../../core/findings.js";
import { listRules, type RuleMetadata } from "../../core/rule-registry.js";
import { compareCodePoints } from "../../util/strings.js";
import { readableId } from "./check-names.js";
import type { BoardPageGroup, BoardPagePlace } from "./types.js";
import { openPlaces } from "./words.js";

type Level = BoardPageGroup["level"];
type AffectedItem = NonNullable<Finding["affectedItems"]>[number];

export interface PartPosition {
  x: number;
  y: number;
  side: "front" | "back";
}

export interface FindingPlacement {
  /** The project whose board is drawn. Positions of other boards would be wrong on it. */
  project?: string | undefined;
  /** Position of every part of the drawn board by reference. */
  parts: ReadonlyMap<string, PartPosition>;
  /** True when the run covers more than one project. */
  severalProjects: boolean;
  /** Lowest severity that stops the order. */
  blockFrom: Severity;
  /** What happened to a finding since an earlier result. */
  changeOf?: ((finding: Finding) => BoardPagePlace["change"]) | undefined;
}

const LEVEL_ORDER: Record<Level, number> = { block: 0, look: 1, note: 2 };
const GENERIC_FIX = /^Resolve the \S+ finding before fabrication\.$/u;

/** One group per rule, sorted by level and then by the number of places. */
export function findingGroups(findings: readonly Finding[], placement: FindingPlacement): BoardPageGroup[] {
  const rules = new Map(listRules().map((rule) => [rule.meta.id, rule.meta]));
  const byKey = new Map<string, { level: Level; ruleId: string; findings: Finding[] }>();
  for (const finding of findings) {
    const level = findingLevel(finding, placement.blockFrom);
    const key = `${level} ${finding.ruleId}`;
    const group = byKey.get(key) ?? { level, ruleId: finding.ruleId, findings: [] };
    group.findings.push(finding);
    byKey.set(key, group);
  }
  return [...byKey.values()]
    .map((group) => ({
      key: group.ruleId,
      level: group.level,
      ...groupText(group.ruleId, group.findings, rules.get(group.ruleId)),
      places: openFirst(group.findings.map((finding) => findingPlace(finding, placement))),
    }))
    .sort(
      (a, b) =>
        LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] ||
        openPlaces(b).length - openPlaces(a).length ||
        compareCodePoints(a.key, b.key),
    );
}

function openFirst(places: BoardPagePlace[]): BoardPagePlace[] {
  return places.toSorted((a, b) => Number(a.change === "fixed") - Number(b.change === "fixed"));
}

function findingLevel(finding: Finding, blockFrom: Severity): Level {
  if (finding.suppressed) return "note";
  const rank = severityRankValue(finding.severity);
  if (rank >= severityRankValue(blockFrom)) return "block";
  return rank >= severityRankValue("medium") ? "look" : "note";
}

type GroupText = Pick<BoardPageGroup, "title" | "why" | "steps" | "link">;

/** Title and steps of the findings of one rule, as the report words them. */
export function problemText(ruleId: string, findings: readonly Finding[]): GroupText {
  return groupText(ruleId, findings, listRules().find((rule) => rule.meta.id === ruleId)?.meta);
}

function groupText(ruleId: string, findings: readonly Finding[], rule: RuleMetadata | undefined): GroupText {
  const first = findings.at(0);
  const fix = first?.fix;
  const reference = [...(first?.references ?? []), ...(fix?.references ?? [])].find((url) =>
    url.startsWith("https://"),
  );
  const link = reference ? { link: reference } : {};
  if (rule) {
    const generic = fix === undefined || GENERIC_FIX.test(fix.description);
    return { title: rule.title, why: rule.rationale, steps: generic ? [] : [...(fix.steps ?? [])], ...link };
  }
  const explained = fix?.steps && fix.steps.length > 0 ? splitExplanation(fix.description) : undefined;
  if (explained) return { title: explained.title, why: explained.why, steps: [...(fix?.steps ?? [])], ...link };
  const sameMessage = new Set(findings.map((finding) => finding.message)).size === 1;
  return { title: sameMessage && first ? first.message : readableId(ruleId), why: "", steps: [], ...link };
}

interface Explanation {
  title: string;
  /** Measured values and names of this one place, without the brackets. */
  values?: string;
  why: string;
}

/** Takes "Title (values). Consequence" apart, the form in which KiCad results are explained. */
export function splitExplanation(description: string): Explanation | undefined {
  const open = description.indexOf(" (");
  const stop = description.indexOf(". ");
  const close = open < 0 || (stop >= 0 && stop < open) ? -1 : description.indexOf("). ", open);
  if (close >= 0) {
    return {
      title: description.slice(0, open),
      values: description.slice(open + 2, close),
      why: description.slice(close + 3),
    };
  }
  return stop < 0 ? undefined : { title: description.slice(0, stop), why: description.slice(stop + 2) };
}

function findingPlace(finding: Finding, placement: FindingPlacement): BoardPagePlace {
  const value = measuredValue(finding);
  const onOtherBoard = placement.severalProjects && finding.project !== placement.project;
  const position = onOtherBoard ? undefined : boardPosition(finding, placement.parts);
  const sheet = finding.location?.sheet;
  const change = placement.changeOf?.(finding);
  return {
    text: `${placeText(finding)}${placeNote(finding)}`,
    ...(change === undefined ? {} : { change }),
    ...position,
    ...(sheet === undefined ? {} : { sheet }),
    ...(value === undefined ? {} : { value }),
    ...(position || sheet !== undefined || aboutWholeFolder(finding) ? {} : { file: finding.resource.path }),
    facts: placeFacts(finding),
  };
}

function measuredValue(finding: Finding): string | undefined {
  const values = splitExplanation(finding.fix?.description ?? "")?.values;
  return values?.startsWith("required ") ? values.split(", nets ").at(0)?.split(", reference ").at(0) : undefined;
}

type Position = Pick<BoardPagePlace, "x" | "y" | "side" | "layer">;

function boardPosition(finding: Finding, parts: FindingPlacement["parts"]): Position | undefined {
  const board = finding.location?.boardCoordinates;
  const items = finding.affectedItems ?? [];
  if (board?.units === "mm") {
    const item = items.find((entry) => entry.x === board.x && entry.y === board.y);
    return {
      x: board.x,
      y: board.y,
      side: itemSide(item, board.layer, parts),
      ...(board.layer === undefined ? {} : { layer: board.layer }),
    };
  }
  const reference = items.find((entry) => entry.reference !== undefined)?.reference ?? detailReference(finding);
  return reference === undefined ? undefined : parts.get(reference);
}

function detailReference(finding: Finding): string | undefined {
  const reference = finding.details?.reference;
  return typeof reference === "string" ? reference : undefined;
}

/** Vias, plated pads and holes go through the board, so they are on both sides. */
function itemSide(
  item: AffectedItem | undefined,
  layer: string | undefined,
  parts: FindingPlacement["parts"],
): "front" | "back" | "both" {
  const layers = item?.layers ?? (layer === undefined ? [] : [layer]);
  const sides = new Set(layers.map(layerSide));
  if (sides.size === 1) return layers.map(layerSide)[0] ?? "both";
  if (sides.size === 0 && item?.kind === "footprint" && item.reference !== undefined) {
    return parts.get(item.reference)?.side ?? "both";
  }
  return "both";
}

function layerSide(layer: string): "front" | "back" | "both" {
  if (layer.startsWith("F.")) return "front";
  return layer.startsWith("B.") ? "back" : "both";
}

const MAX_NAMED_ITEMS = 2;

/** The items that KiCad names, or the message of the check. */
function placeNote(finding: Finding): string {
  if (finding.suppressed) return " (accepted for this project)";
  // Without items the text is the message, which already says it.
  return isExcludedInKicad(finding) && itemDescriptions(finding.details?.items).length > 0
    ? " (excluded in KiCad)"
    : "";
}

function placeText(finding: Finding): string {
  const items = itemDescriptions(finding.details?.items);
  if (items.length === 0) return finding.message;
  const named = items.slice(0, MAX_NAMED_ITEMS).map(shortItem);
  const more = items.length - named.length;
  if (more > 0) named.push(`${more} more`);
  return named.join(" and ");
}

function itemDescriptions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const descriptions = value.map((entry: unknown) =>
    typeof entry === "object" && entry !== null && "description" in entry ? entry.description : undefined,
  );
  const texts = descriptions.filter((entry): entry is string => typeof entry === "string" && entry !== "");
  // The board edge itself is never the thing to look for.
  return [...texts.filter((text) => !isBoardEdge(text)), ...texts.filter(isBoardEdge)];
}

function isBoardEdge(text: string): boolean {
  return text.includes(" on Edge.Cuts");
}

/** "Track [GND] on F.Cu, length 1.5 mm" becomes "Track [GND]": layer and position are shown separately. */
function shortItem(text: string): string {
  if (isBoardEdge(text)) return "the board edge";
  const length = text.lastIndexOf(", length ");
  const item = length < 0 ? text : text.slice(0, length);
  const layer = item.lastIndexOf(" on ");
  return layer < 0 ? item : item.slice(0, layer);
}

function placeFacts(finding: Finding): [string, string][] {
  const facts: [string, string | undefined][] = [
    ["Severity", finding.severity],
    ["Message", finding.message],
    ["Project", finding.project],
    ["File", aboutWholeFolder(finding) ? undefined : fileWithLine(finding)],
    ["Confidence", finding.confidence],
    ["Fingerprint", finding.fingerprint],
    ...Object.entries(finding.details ?? {}).map(([name, value]): [string, string] => [name, detailText(value)]),
  ];
  return facts.filter((fact): fact is [string, string] => fact[1] !== undefined && fact[1] !== "");
}

function aboutWholeFolder(finding: Finding): boolean {
  return finding.resource.path === ".";
}

function fileWithLine(finding: Finding): string {
  const region = finding.location?.region;
  if (region) return `${finding.resource.path}, lines ${region.startLine} to ${region.endLine}`;
  const { line, column } = finding.location ?? {};
  if (line === undefined) return finding.resource.path;
  const place = `${finding.resource.path}, line ${line}`;
  return column === undefined ? place : `${place}, column ${column}`;
}

function detailText(value: unknown): string {
  if (value === undefined) return "";
  return typeof value === "string" ? value : JSON.stringify(value);
}
