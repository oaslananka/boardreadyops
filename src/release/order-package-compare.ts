import type { OrderBoardFacts, OrderFootprint } from "./order-package-board.js";
import { fileFunctionMatchesLayer, type GerberJobFile } from "./order-package-layers.js";

export function isPlatedDrillFile(name: string): boolean {
  return /-PTH\./iu.test(name);
}

function isNonPlatedDrillFile(name: string): boolean {
  return /-NPTH\./iu.test(name);
}

export function checkGerberFiles(
  facts: OrderBoardFacts,
  fileNames: readonly string[],
  job: readonly GerberJobFile[],
): string[] {
  const written = job.filter((entry) => fileNames.includes(entry.path));
  return facts.requiredGerberLayers
    .filter((layer) => !written.some((entry) => fileFunctionMatchesLayer(entry.fileFunction, layer)))
    .map((layer) => `missing Gerber file for layer ${layer}`);
}

/** Every coordinate line is one hole; a slot is one line with G85. */
function countDrillHoles(text: string): number {
  return text.split("\n").filter((line) => /^[XY]/u.test(line)).length;
}

export function checkDrillHoles(facts: OrderBoardFacts, drillFiles: ReadonlyMap<string, string>): string[] {
  const kinds = [
    { label: "plated", expected: facts.holes.plated, matches: isPlatedDrillFile },
    { label: "non-plated", expected: facts.holes.nonPlated, matches: isNonPlatedDrillFile },
  ];
  return kinds.flatMap(({ label, expected, matches }) => {
    const files = [...drillFiles].filter(([name]) => matches(name));
    if (files.length === 0 && expected > 0) {
      return [`missing drill file for ${expected} ${label} hole(s)`];
    }
    const actual = files.reduce((sum, [, text]) => sum + countDrillHoles(text), 0);
    return actual === expected ? [] : [`the drill file has ${actual} ${label} hole(s), the board has ${expected}`];
  });
}

interface ListComparison {
  /** How the list is called in messages. */
  list: string;
  /** What the board says about a part that must not be listed. */
  excluded: string;
  required: (footprint: OrderFootprint) => boolean;
  allowed: (footprint: OrderFootprint) => boolean;
}

function compareReferences(
  footprints: readonly OrderFootprint[],
  listed: readonly string[],
  { list, excluded, required, allowed }: ListComparison,
): string[] {
  const present = new Set(listed);
  const onBoard = new Set(footprints.map((footprint) => footprint.reference));
  // Two footprints may share a reference such as "REF**"; one allowed footprint is enough to list it.
  const permitted = new Set(footprints.filter(allowed).map((footprint) => footprint.reference));
  const needed = new Set(footprints.filter(required).map((footprint) => footprint.reference));
  return [
    ...[...needed]
      .filter((reference) => !present.has(reference))
      .map((reference) => `${reference} is missing from ${list}`),
    ...[...present]
      .filter((reference) => !onBoard.has(reference))
      .map((reference) => `${list} lists ${reference}, which is not on the board`),
    ...[...present]
      .filter((reference) => onBoard.has(reference) && !permitted.has(reference))
      .map((reference) => `${list} lists ${reference}, but ${excluded}`),
  ];
}

export function checkPlacementReferences(facts: OrderBoardFacts, listed: readonly string[]): string[] {
  const placed = (footprint: OrderFootprint) => !footprint.dnpAttribute && !footprint.excludeFromPosFiles;
  return compareReferences(facts.footprints, listed, {
    list: "the placement file",
    excluded: "the board marks it as not placed",
    required: placed,
    allowed: placed,
  });
}

export function checkBomReferences(facts: OrderBoardFacts, listed: readonly string[]): string[] {
  const inBom = (footprint: OrderFootprint) => !footprint.dnpAttribute && !footprint.excludeFromBom;
  return compareReferences(facts.footprints, listed, {
    list: "the BOM",
    excluded: "the board leaves it out of the BOM; update the board from the schematic",
    // A logo or mounting hole placed only on the board has no symbol, so the schematic cannot list it.
    required: (footprint) => inBom(footprint) && footprint.hasSymbol && !footprint.boardOnly,
    allowed: inBom,
  });
}
