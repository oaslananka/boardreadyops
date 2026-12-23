import type { OrderProfile } from "./order-package-profiles.js";

/** Natural sort: digit runs compare numerically, other text by code points. */
export function compareNatural(left: string, right: string): number {
  const leftDigits = left.match(/\d+/gu) ?? [];
  const rightDigits = right.match(/\d+/gu) ?? [];
  if (leftDigits.length !== rightDigits.length) {
    return leftDigits.length - rightDigits.length;
  }
  for (let index = 0; index < leftDigits.length; index += 1) {
    const leftNumber = Number(leftDigits[index]);
    const rightNumber = Number(rightDigits[index]);
    if (leftNumber !== rightNumber) {
      return leftNumber - rightNumber;
    }
  }
  return left < right ? -1 : left > right ? 1 : 0;
}

/** A CSV cell is quoted when needed; formula-like cells get a leading apostrophe. */
export function csvCell(value: string): string {
  let out = value;
  const trimmed = value.trim();
  const isNumber = /^-?\d+(\.\d+)?$/u.test(trimmed);
  // A signed value followed by a unit (e.g. "+5V", "-5V") is a plain value, not a formula.
  const isPlainSigned = /^[+-]\d*[A-Za-z]/.test(trimmed);
  const formulaLike =
    trimmed.startsWith("=") ||
    trimmed.startsWith("@") ||
    ((trimmed.startsWith("+") || trimmed.startsWith("-")) && !isNumber && !isPlainSigned);
  if (formulaLike) {
    out = `'${value}`;
  }
  const needsQuotes = /["\r\n,]/.test(out) || formulaLike;
  if (!needsQuotes) {
    return out;
  }
  return `"${out.replaceAll('"', '""')}"`;
}

export function csvRow(cells: readonly string[]): string {
  return `${cells.map(csvCell).join(",")}\n`;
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
      if (row.length > 1 || (row.length === 1 && row[0] !== "")) {
        rows.push(row);
      }
      row = [];
      cell = "";
    } else if (char !== "\r") {
      cell += char;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.length > 1 || (row.length === 1 && row[0] !== "")) {
      rows.push(row);
    }
  }
  return rows;
}

function tableFromCsv(text: string): { header: string[]; rows: string[][] } {
  const rows = parseCsv(text);
  return { header: rows[0] ?? [], rows: rows.slice(1) };
}

function columnIndex(header: string[], name: string): number {
  return header.indexOf(name);
}

function cell(row: string[], index: number): string {
  return row[index] ?? "";
}

/** Keeps each reference whole: ranges are not split, so "J-1" is one reference. */
export function splitRefs(value: string): string[] {
  const references = new Set<string>();
  for (const part of value.split(",")) {
    const reference = part.trim();
    if (reference.length > 0) {
      references.add(reference);
    }
  }
  return [...references];
}

function naturalSorted(values: readonly string[]): string[] {
  return [...new Set(values)].sort(compareNatural);
}

interface BomSourceRow {
  references: string[];
  value: string;
  footprint: string;
  partNumber: string;
}

/** One entry per reference: the part number is looked up per reference first. */
function collectBomSourceRows(bomText: string, partNumbersByReference: ReadonlyMap<string, string>): BomSourceRow[] {
  const { header, rows } = tableFromCsv(bomText);
  const refsIndex = columnIndex(header, "Refs");
  const valueIndex = columnIndex(header, "Value");
  const footprintIndex = columnIndex(header, "Footprint");
  const sourceRows: BomSourceRow[] = [];
  for (const row of rows) {
    const references = refsIndex >= 0 ? splitRefs(cell(row, refsIndex)) : [];
    const value = valueIndex >= 0 ? cell(row, valueIndex) : "";
    const footprint = footprintIndex >= 0 ? cell(row, footprintIndex) : "";
    for (const reference of references) {
      sourceRows.push({
        references: [reference],
        value,
        footprint,
        partNumber: partNumbersByReference.get(reference) ?? "",
      });
    }
  }
  return sourceRows;
}

interface BomGroup {
  references: string[];
  value: string;
  footprint: string;
  partNumber: string;
}

/** Groups source rows by value, footprint and part number; quantity is the reference count. */
function groupBomRows(sourceRows: BomSourceRow[]): BomGroup[] {
  const groups = new Map<string, BomGroup>();
  for (const row of sourceRows) {
    const key = `${row.value}\u0000${row.footprint}\u0000${row.partNumber}`;
    const existing = groups.get(key);
    if (existing) {
      existing.references.push(...row.references);
    } else {
      groups.set(key, { ...row, references: [...row.references] });
    }
  }
  return [...groups.values()];
}

/** Looks up the source field that feeds one output column from the profile's [heading, field] table. */
function sourceFieldFor(table: readonly [string, string][], heading: string): string {
  const entry = table.find((pair) => pair[0] === heading);
  return entry === undefined ? "" : entry[1];
}

function sideToLayer(side: string): string {
  const normalized = side.trim().toLowerCase();
  if (normalized === "top") {
    return "Top";
  }
  if (normalized === "bottom") {
    return "Bottom";
  }
  return side;
}

/**
 * Rewrites the default KiCad BOM CSV into the vendor heading columns.
 * Rows that share the same value, footprint and part number are grouped;
 * quantity is the number of references in the group.
 */
export function rewriteBomCsv(
  profile: OrderProfile,
  bomText: string,
  partNumbersByReference: ReadonlyMap<string, string>,
): string {
  const sourceRows = collectBomSourceRows(bomText, partNumbersByReference);
  const groups = groupBomRows(sourceRows);
  groups.sort((left, right) => compareNatural(left.value, right.value));
  const lines: string[] = [csvRow([...profile.bomColumns])];
  for (const group of groups) {
    const designator = naturalSorted(group.references).join(", ");
    const values = new Map<string, string>();
    values.set("Refs", designator);
    values.set("Value", group.value);
    values.set("Footprint", group.footprint);
    values.set("Qty", String(group.references.length));
    values.set("Part Number", group.partNumber);
    lines.push(
      csvRow(profile.bomColumns.map((column) => values.get(sourceFieldFor(profile.bomColumnSource, column)) ?? "")),
    );
  }
  return `${lines.join("")}\n`;
}

interface PositionSourceRow {
  designator: string;
  x: string;
  y: string;
  rotation: string;
  side: string;
}

function collectPositionRows(positionText: string): PositionSourceRow[] {
  const { header, rows } = tableFromCsv(positionText);
  const refIndex = columnIndex(header, "Ref");
  const posXIndex = columnIndex(header, "PosX");
  const posYIndex = columnIndex(header, "PosY");
  const rotIndex = columnIndex(header, "Rot");
  const sideIndex = columnIndex(header, "Side");
  const positionRows: PositionSourceRow[] = [];
  for (const row of rows) {
    const designator = cell(row, refIndex);
    if (designator === "") {
      continue;
    }
    positionRows.push({
      designator,
      x: cell(row, posXIndex),
      y: cell(row, posYIndex),
      rotation: cell(row, rotIndex),
      side: sideIndex >= 0 ? cell(row, sideIndex) : "",
    });
  }
  positionRows.sort((left, right) => compareNatural(left.designator, right.designator));
  return positionRows;
}

function baseValueForSource(sourceField: string, row: PositionSourceRow): string {
  switch (sourceField) {
    case "Ref":
      return row.designator;
    case "PosX":
      return row.x;
    case "PosY":
      return row.y;
    case "Rot":
      return row.rotation;
    case "Side":
      return row.side;
    default:
      return "";
  }
}

/** Rewrites the default KiCad position CSV into the vendor heading columns. */
export function rewritePositionCsv(profile: OrderProfile, positionText: string): string {
  const positionRows = collectPositionRows(positionText);
  const lines: string[] = [csvRow([...profile.positionColumns])];
  for (const row of positionRows) {
    lines.push(
      csvRow(
        profile.positionColumns.map((column) => {
          const sourceField = sourceFieldFor(profile.positionColumnSource, column);
          if (sourceField === "") {
            return positionValueFor(column, row);
          }
          let value = baseValueForSource(sourceField, row);
          if (column === "Layer" && sourceField === "Side") {
            value = sideToLayer(value);
          }
          return value;
        }),
      ),
    );
  }
  return `${lines.join("")}\n`;
}

function positionValueFor(column: string, row: PositionSourceRow): string {
  switch (column) {
    case "Designator":
      return row.designator;
    case "Mid X":
    case "X":
      return row.x;
    case "Mid Y":
    case "Y":
      return row.y;
    case "Rotation":
      return row.rotation;
    case "Layer":
      return sideToLayer(row.side);
    case "Side":
      return row.side;
    default:
      return "";
  }
}
