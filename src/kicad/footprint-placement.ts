import { directChildLists, listValue } from "./project-model.js";
import type { SexprListNode } from "./sexpr.js";

export interface FootprintPlacement {
  x: number;
  y: number;
  rotation?: number | undefined;
}

const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/u;

function parseDecimal(raw: string | undefined): number | undefined {
  if (raw === undefined || !DECIMAL.test(raw)) return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

function scalarValuesAfterHead(node: SexprListNode): string[] | undefined {
  const values: string[] = [];
  for (let index = 1; index < node.children.length; index += 1) {
    if (node.children[index]?.kind === "list") return undefined;
    values.push(listValue(node, index) ?? "");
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

function parseScalarPair(node: SexprListNode | undefined): [number, number] | undefined {
  if (node?.children.length !== 3 || node.children.some((child) => child.kind === "list")) return undefined;
  const first = parseDecimal(listValue(node, 1));
  const second = parseDecimal(listValue(node, 2));
  return first === undefined || second === undefined ? undefined : [first, second];
}

function parseTransformPlacement(node: SexprListNode): FootprintPlacement | undefined {
  const translateNodes = directChildLists(node, "translate");
  const rotateNodes = directChildLists(node, "rotate");
  const scaleNodes = directChildLists(node, "scale");
  if (translateNodes.length !== 1 || scaleNodes.length !== 1 || rotateNodes.length > 1) return undefined;
  if (node.children.length !== 1 + translateNodes.length + rotateNodes.length + scaleNodes.length) return undefined;
  const translate = parseScalarPair(translateNodes[0]);
  const scale = parseScalarPair(scaleNodes[0]);
  if (!translate || !scale || scale[0] !== 1 || scale[1] !== 1) return undefined;
  if (rotateNodes.length === 0) return { x: translate[0], y: translate[1] };
  const rotateNode = rotateNodes[0];
  if (rotateNode?.children.length !== 2 || rotateNode.children.some((child) => child.kind === "list")) {
    return undefined;
  }
  const rotation = parseDecimal(listValue(rotateNode, 1));
  if (rotation === undefined) return undefined;
  return { x: translate[0], y: translate[1], rotation };
}

/**
 * Read exact footprint placement from either KiCad 10 `(at x y [rotation])` or
 * KiCad 11 `(transform (translate x y) (rotate degrees) (scale 1 1))`.
 * Missing or non-unit transforms and malformed scalar slots are refused, never guessed.
 */
export function verifiedFootprintPlacement(footprint: SexprListNode): FootprintPlacement | undefined {
  const atNodes = directChildLists(footprint, "at");
  const transformNodes = directChildLists(footprint, "transform");
  if (atNodes.length > 1 || transformNodes.length > 1) return undefined;
  if (atNodes.length === 1 && transformNodes.length === 1) return undefined;
  const atNode = atNodes[0];
  if (atNode) return parseAtPlacement(atNode);
  const transformNode = transformNodes[0];
  if (transformNode) return parseTransformPlacement(transformNode);
  return undefined;
}
