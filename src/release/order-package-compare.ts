import type { OrderBoardFacts } from "./order-package-board.js";

export interface OrderPackageCheckFailure {
  /** Short stable identifier of the failed check. */
  name: string;
  /** Human readable message naming the exact missing/mismatched item. */
  message: string;
}

/** Minimal RFC4180-style CSV parser: handles quoted cells with doubled quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (char === "\r") {
      // ignore: handled by \n
    } else {
      cell += char;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((entry) => entry.length > 1 || (entry.length === 1 && entry[0] !== ""));
}

function columnIndex(header: string[], name: string): number {
  const index = header.indexOf(name);
  return index;
}

/** References listed in the "Refs" column (comma separated, ranges like R1-R3). */
export function collectBomReferences(rows: string[][]): string[] {
  const header = rows[0] ?? [];
  const index = columnIndex(header, "Refs");
  if (index < 0) {
    return [];
  }
  return splitReferences(
    rows
      .slice(1)
      .map((entry) => entry[index] ?? "")
      .join(","),
  );
}

/** References listed in the "Ref" column (comma separated, ranges like R1-R3). */
export function collectPositionReferences(rows: string[][]): string[] {
  const header = rows[0] ?? [];
  const index = columnIndex(header, "Ref");
  if (index < 0) {
    return [];
  }
  return splitReferences(
    rows
      .slice(1)
      .map((entry) => entry[index] ?? "")
      .join(","),
  );
}

function splitReferences(value: string): string[] {
  return [
    ...new Set(
      value
        .split(",")
        .flatMap((item) => item.split("-"))
        .map((item) => item.trim())
        .filter((item) => item.length > 0),
    ),
  ];
}

export function fittedFootprintReferences(facts: OrderBoardFacts): Set<string> {
  const references = new Set<string>();
  for (const footprint of facts.footprints) {
    if (footprint.dnp || footprint.boardOnly || footprint.excludeFromPosFiles || footprint.excludeFromBom) {
      continue;
    }
    references.add(footprint.reference);
  }
  return references;
}

function allFootprintReferences(facts: OrderBoardFacts): Set<string> {
  return new Set(facts.footprints.map((footprint) => footprint.reference));
}

function isFitted(footprint: {
  dnp: boolean;
  boardOnly: boolean;
  excludeFromPosFiles: boolean;
  excludeFromBom: boolean;
}): boolean {
  return !footprint.dnp && !footprint.boardOnly && !footprint.excludeFromPosFiles && !footprint.excludeFromBom;
}

export function checkMissingGerberFiles(
  facts: OrderBoardFacts,
  gerberFileNames: readonly string[],
  boardBaseName?: string,
): OrderPackageCheckFailure[] {
  const failures: OrderPackageCheckFailure[] = [];
  for (const layer of facts.requiredGerberLayers) {
    const expectedPrefix = boardBaseName ? `${boardBaseName}-${layer.replaceAll(".", "_")}` : layer;
    const found = gerberFileNames.some((name) => name === expectedPrefix || name.startsWith(`${expectedPrefix}.`));
    if (!found) {
      failures.push({
        name: `missing-gerber:${layer}`,
        message: `missing Gerber file for layer ${layer}`,
      });
    }
  }
  return failures;
}

/** Counts drill holes: each coordinate line (X…/Y…) is one hole. */
export function countDrillHoles(text: string): number {
  return text.split("\n").filter((line) => /^[XY]/.test(line)).length;
}

export function checkDrillHoleCounts(
  facts: OrderBoardFacts,
  drillFiles: ReadonlyMap<string, string>,
): OrderPackageCheckFailure[] {
  const failures: OrderPackageCheckFailure[] = [];
  for (const [fileName, text] of drillFiles) {
    const plated = /PTH/i.test(fileName);
    const expected = facts.drillHoles
      .filter((hole) => hole.plated === plated)
      .reduce((sum, hole) => sum + hole.count, 0);
    const actual = countDrillHoles(text);
    if (actual !== expected) {
      failures.push({
        name: `drill-count:${fileName}`,
        message: `drill file ${fileName} has ${actual} hole(s), board stats require ${expected}`,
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
  for (const reference of fittedFootprintReferences(facts)) {
    if (!present.has(reference)) {
      failures.push({
        name: `missing-position:${reference}`,
        message: `fitted part ${reference} is missing from the placement file`,
      });
    }
  }
  for (const reference of positionRefs) {
    if (!allFootprintReferences(facts).has(reference)) {
      failures.push({
        name: `unknown-position:${reference}`,
        message: `placement file lists ${reference}, which is not a footprint on the board`,
      });
    }
  }
  for (const footprint of facts.footprints) {
    if (!isFitted(footprint) && present.has(footprint.reference)) {
      failures.push({
        name: `dnp-in-position:${footprint.reference}`,
        message: `part ${footprint.reference} is not fitted but appears in the placement file`,
      });
    }
  }
  return failures;
}

export function checkBomReferences(
  facts: OrderBoardFacts,
  bomReferences: readonly string[],
): OrderPackageCheckFailure[] {
  const failures: OrderPackageCheckFailure[] = [];
  const boardReferences = allFootprintReferences(facts);
  const fitted = fittedFootprintReferences(facts);
  for (const reference of bomReferences) {
    if (!boardReferences.has(reference)) {
      failures.push({
        name: `bom-unknown:${reference}`,
        message: `BOM lists ${reference}, which is not a footprint on the board`,
      });
    }
  }
  for (const reference of fitted) {
    if (!bomReferences.includes(reference)) {
      failures.push({
        name: `bom-missing:${reference}`,
        message: `fitted part ${reference} has no BOM line`,
      });
    }
  }
  for (const footprint of facts.footprints) {
    if (!isFitted(footprint) && bomReferences.includes(footprint.reference)) {
      failures.push({
        name: `bom-non-fitted:${footprint.reference}`,
        message: `part ${footprint.reference} is not fitted but has a BOM line`,
      });
    }
  }
  return failures;
}
