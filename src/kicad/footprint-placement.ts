import { directChildLists, listValue } from "./project-model.js";
import type { SexprListNode } from "./sexpr.js";

export interface FootprintPlacement {
  x: number;
  y: number;
  rotation?: number | undefined;
}

type SingleList<T> = { kind: "zero" } | { kind: "one"; value: T } | { kind: "many" };

function exactlyOne<T>(items: T[]): SingleList<T> {
  const [first, second] = items;
  if (first === undefined) return { kind: "zero" };
  return second === undefined ? { kind: "one", value: first } : { kind: "many" };
}

function parseDecimal(raw: string | undefined): number | undefined {
  if (raw === undefined || raw === "" || /[^0-9.eE+-]/u.test(raw)) return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

function scalarValuesAfterHead(node: SexprListNode): string[] | undefined {
  const values: string[] = [];
  for (const [index, child] of node.children.slice(1).entries()) {
    if (child.kind === "list") return undefined;
    const value = listValue(node, index + 1);
    if (value === undefined) return undefined;
    values.push(value);
  }
  return values;
}

function parseAtPlacement(node: SexprListNode): FootprintPlacement | undefined {
  if (node.children.length < 3 || node.children.length > 4) return undefined;
  const values = scalarValuesAfterHead(node);
  if (!values) return undefined;
  const x = parseDecimal(values[0]);
  const y = parseDecimal(values[1]);
  if (x === undefined || y === undefined) return undefined;
  if (values.length === 2) return { x, y };
  const rotation = parseDecimal(values[2]);
  return rotation === undefined ? undefined : { x, y, rotation };
}

function parseScalarPair(node: SexprListNode): [number, number] | undefined {
  if (node.children.length !== 3 || node.children.some((child) => child.kind === "list")) return undefined;
  const first = parseDecimal(listValue(node, 1));
  const second = parseDecimal(listValue(node, 2));
  return first === undefined || second === undefined ? undefined : [first, second];
}

function parseRotation(node: SexprListNode): number | undefined {
  if (node.children.length !== 2 || node.children.some((child) => child.kind === "list")) return undefined;
  return parseDecimal(listValue(node, 1));
}

function isUnitScale(node: SexprListNode): boolean {
  return (
    node.children.length === 3 && [listValue(node, 1), listValue(node, 2)].every((value) => parseDecimal(value) === 1)
  );
}

function parseTransformPlacement(node: SexprListNode): FootprintPlacement | undefined {
  const translateNodes = directChildLists(node, "translate");
  const rotateNodes = directChildLists(node, "rotate");
  const scaleNodes = directChildLists(node, "scale");
  if (node.children.length !== 1 + translateNodes.length + rotateNodes.length + scaleNodes.length) return undefined;
  const translate = exactlyOne(translateNodes);
  const rotate = exactlyOne(rotateNodes);
  const scale = exactlyOne(scaleNodes);
  if (translate.kind !== "one" || scale.kind !== "one" || rotate.kind === "many") return undefined;
  const translatePair = parseScalarPair(translate.value);
  if (!translatePair || !isUnitScale(scale.value)) return undefined;
  if (rotate.kind === "zero") return { x: translatePair[0], y: translatePair[1] };
  const rotation = parseRotation(rotate.value);
  return rotation === undefined ? undefined : { x: translatePair[0], y: translatePair[1], rotation };
}

/**
 * Read exact footprint placement from either KiCad 10 `(at x y [rotation])` or
 * KiCad 11 `(transform (translate x y) (rotate degrees) (scale 1 1))`.
 * Missing or non-unit transforms and malformed scalar slots are refused, never guessed.
 */
export function verifiedFootprintPlacement(footprint: SexprListNode): FootprintPlacement | undefined {
  const at = exactlyOne(directChildLists(footprint, "at"));
  const transform = exactlyOne(directChildLists(footprint, "transform"));
  if (at.kind === "many" || transform.kind === "many") return undefined;
  if (at.kind === "one" && transform.kind === "one") return undefined;
  if (at.kind === "one") return parseAtPlacement(at.value);
  if (transform.kind === "one") return parseTransformPlacement(transform.value);
  return undefined;
}
