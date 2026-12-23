import type { OrderBoardFacts } from "./order-package-board.js";

export interface OrderPackageCheckFailure {
  /** Short stable identifier of the failed check. */
  name: string;
  /** Human readable message naming the exact missing/mismatched item. */
  message: string;
}

function columnIndex(header: string[], name: string): number {
  return header.indexOf(name);
}

/** References listed in the "Refs" column (comma separated). Ranges are kept whole: "J-1" is one reference. */
export function collectBomReferences(rows: string[][]): string[] {
  const header = rows[0] ?? [];
  const index = columnIndex(header, "Refs");
  if (index < 0) {
    return [];
  }
  const references = new Set<string>();
  for (let r = 1; r < rows.length; r += 1) {
    const cell = rows[r]?.[index] ?? "";
    for (const part of cell.split(",")) {
      const reference = part.trim();
      if (reference.length > 0) {
        references.add(reference);
      }
    }
  }
  return [...references];
}

/** References listed in the "Ref" column (comma separated). */
export function collectPositionReferences(rows: string[][]): string[] {
  const header = rows[0] ?? [];
  const index = columnIndex(header, "Ref");
  if (index < 0) {
    return [];
  }
  const references = new Set<string>();
  for (let r = 1; r < rows.length; r += 1) {
    const reference = (rows[r]?.[index] ?? "").trim();
    if (reference.length > 0) {
      references.add(reference);
    }
  }
  return [...references];
}

/** References of parts that must appear in the placement file: not DNP, not board-only, and not excluded from position files. */
export function placementFittedReferences(facts: OrderBoardFacts): Set<string> {
  const references = new Set<string>();
  for (const footprint of facts.footprints) {
    if (footprint.dnp || footprint.boardOnly || footprint.excludeFromPosFiles) {
      continue;
    }
    references.add(footprint.reference);
  }
  return references;
}

/** References of parts that must have a BOM line: not DNP, not board-only, not excluded from BOM, and present on the board. */
export function bomFittedReferences(facts: OrderBoardFacts): Set<string> {
  const references = new Set<string>();
  for (const footprint of facts.footprints) {
    if (footprint.dnp || footprint.boardOnly || footprint.excludeFromBom) {
      continue;
    }
    references.add(footprint.reference);
  }
  return references;
}

export function allFootprintReferences(facts: OrderBoardFacts): Set<string> {
  return new Set(facts.footprints.map((footprint) => footprint.reference));
}

export function checkMissingGerberFiles(
  facts: OrderBoardFacts,
  gerberFileNames: readonly string[],
  boardBaseName?: string,
  gerberJob?: readonly { path: string; fileFunction: string }[],
): OrderPackageCheckFailure[] {
  const failures: OrderPackageCheckFailure[] = [];
  const jobByName = new Map<string, string>();
  for (const entry of gerberJob ?? []) {
    jobByName.set(entry.path, entry.fileFunction);
  }
  for (const layer of facts.requiredGerberLayers) {
    const expectedPrefix = boardBaseName ? `${boardBaseName}-${layer.replaceAll(".", "_")}` : layer;
    let found = false;
    for (const name of gerberFileNames) {
      if (name === expectedPrefix || name.startsWith(`${expectedPrefix}.`)) {
        found = true;
        break;
      }
      const fileFunction = jobByName.get(name);
      if (fileFunction !== undefined && fileFunctionMatchesLayer(fileFunction, layer)) {
        found = true;
        break;
      }
    }
    if (!found) {
      failures.push({
        name: `missing-gerber:${layer}`,
        message: `missing Gerber file for layer ${layer}`,
      });
    }
  }
  return failures;
}

/** Matches a .gbrjob FileFunction to a board layer, covering renamed layers. */
function fileFunctionMatchesLayer(fileFunction: string, layer: string): boolean {
  const lower = fileFunction.toLowerCase();
  const isTop = lower.includes("top") || lower.includes("l1");
  const isBottom = lower.includes("bot") || lower.includes("l2");
  if (layer === "F.Cu") {
    return lower.includes("copper") && isTop && !isBottom;
  }
  if (layer === "B.Cu") {
    return lower.includes("copper") && isBottom && !isTop;
  }
  if (layer === "F.Mask") {
    return (lower.includes("soldermask") || lower.includes("mask")) && isTop && !isBottom;
  }
  if (layer === "B.Mask") {
    return (lower.includes("soldermask") || lower.includes("mask")) && isBottom && !isTop;
  }
  if (layer === "F.SilkS" || layer === "F.Silkscreen") {
    return (lower.includes("legend") || lower.includes("silk")) && isTop && !isBottom;
  }
  if (layer === "B.SilkS" || layer === "B.Silkscreen") {
    return (lower.includes("legend") || lower.includes("silk")) && isBottom && !isTop;
  }
  if (layer === "F.Paste") {
    return (lower.includes("solderpaste") || lower.includes("paste")) && isTop && !isBottom;
  }
  if (layer === "B.Paste") {
    return (lower.includes("solderpaste") || lower.includes("paste")) && isBottom && !isTop;
  }
  if (layer === "Edge.Cuts") {
    return lower.includes("profile") || lower.includes("edge");
  }
  return false;
}

/** Counts drill holes: each coordinate line (X.../Y...) is one hole, and each G85 slot line is one hole. */
export function countDrillHoles(text: string): number {
  let holes = 0;
  for (const line of text.split("\n")) {
    if (/^[XY]/.test(line) || /G85/.test(line)) {
      holes += 1;
    }
  }
  return holes;
}

export function checkDrillHoleCounts(
  facts: OrderBoardFacts,
  drillFiles: ReadonlyMap<string, string>,
): OrderPackageCheckFailure[] {
  const failures: OrderPackageCheckFailure[] = [];
  const expectedByPlated = new Map<boolean, number>();
  for (const hole of facts.drillHoles) {
    const plated = hole.plated === true;
    expectedByPlated.set(plated, (expectedByPlated.get(plated) ?? 0) + (hole.count ?? 0));
  }
  for (const [fileName, text] of drillFiles) {
    let plated: boolean | undefined;
    if (/-PTH\./i.test(fileName)) {
      plated = true;
    } else if (/-NPTH\./i.test(fileName)) {
      plated = false;
    }
    if (plated === undefined) {
      continue;
    }
    const expected = expectedByPlated.get(plated) ?? 0;
    const actual = countDrillHoles(text);
    if (actual !== expected) {
      failures.push({
        name: `drill-count:${fileName}`,
        message: `drill file ${fileName} has ${actual} hole(s), board stats require ${expected}`,
      });
    }
  }
  // A drill file the board stats require must exist.
  for (const plated of [true, false]) {
    const expected = expectedByPlated.get(plated) ?? 0;
    if (expected <= 0) {
      continue;
    }
    const have = [...drillFiles.keys()].some((name) => (plated ? /-PTH\./i.test(name) : /-NPTH\./i.test(name)));
    if (!have) {
      failures.push({
        name: `drill-missing:${plated ? "PTH" : "NPTH"}`,
        message: `missing drill file for ${plated ? "plated" : "non-plated"} holes (board stats require ${expected})`,
      });
    }
  }
  return failures;
}

export function checkPositionReferences(
  facts: OrderBoardFacts,
  positionRefs: readonly string[],
): OrderPackageCheckFailure[] {
  const failures: OrderPackageCheckFailure[] = [];
  const present = new Set(positionRefs);
  const boardRefs = allFootprintReferences(facts);
  const fitted = placementFittedReferences(facts);
  for (const reference of fitted) {
    if (!present.has(reference)) {
      failures.push({
        name: `missing-position:${reference}`,
        message: `fitted part ${reference} is missing from the placement file`,
      });
    }
  }
  for (const reference of positionRefs) {
    if (!boardRefs.has(reference)) {
      failures.push({
        name: `unknown-position:${reference}`,
        message: `placement file lists ${reference}, which is not a footprint on the board`,
      });
    }
  }
  for (const footprint of facts.footprints) {
    if (!placementFittedReferences(facts).has(footprint.reference) && present.has(footprint.reference)) {
      failures.push({
        name: `dnp-in-position:${footprint.reference}`,
        message: `part ${footprint.reference} is not fitted but appears in the placement file`,
      });
    }
  }
  return failures;
}

export function checkBomReferences(facts: OrderBoardFacts, bomRefs: readonly string[]): OrderPackageCheckFailure[] {
  const failures: OrderPackageCheckFailure[] = [];
  const boardRefs = allFootprintReferences(facts);
  const fitted = bomFittedReferences(facts);
  const bomSet = new Set(bomRefs);
  for (const reference of bomRefs) {
    if (!boardRefs.has(reference)) {
      failures.push({
        name: `bom-unknown:${reference}`,
        message: `BOM lists ${reference}, which is not a footprint on the board`,
      });
    }
  }
  for (const reference of fitted) {
    if (!bomSet.has(reference)) {
      failures.push({
        name: `bom-missing:${reference}`,
        message: `fitted part ${reference} has no BOM line`,
      });
    }
  }
  for (const footprint of facts.footprints) {
    if (!bomFittedReferences(facts).has(footprint.reference) && bomSet.has(footprint.reference)) {
      failures.push({
        name: `bom-non-fitted:${footprint.reference}`,
        message: `part ${footprint.reference} is not fitted but has a BOM line`,
      });
    }
  }
  return failures;
}
