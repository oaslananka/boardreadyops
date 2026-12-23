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

/** A CSV cell is quoted when needed or when it could be read as a formula. */
export function csvCell(value: string): string {
  const trimmed = value.trim();
  const isNumber = /^-?\d+(\.\d+)?$/u.test(trimmed);
  const formulaLike =
    trimmed.startsWith("=") ||
    trimmed.startsWith("+") ||
    trimmed.startsWith("@") ||
    (trimmed.startsWith("-") && !isNumber);
  const needsQuotes = /["\r\n,]/.test(value) || formulaLike;
  if (!needsQuotes) {
    return value;
  }
  return `"${value.replaceAll('"', '""')}"`;
}

export function csvRow(cells: readonly string[]): string {
  return `${cells.map(csvCell).join(",")}\n`;
}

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
      if (row.length > 1 || row[0] !== "") {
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
    rows.push(row);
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

function naturalSorted(values: readonly string[]): string[] {
  return [...new Set(values)].sort(compareNatural);
}

interface BomSourceRow {
  references: string[];
  value: string;
  footprint: string;
  quantity: string;
  partNumber: string;
}

function collectBomSourceRows(bomText: string, partNumbersByReference: ReadonlyMap<string, string>): BomSourceRow[] {
  const { header, rows } = tableFromCsv(bomText);
  const refsIndex = columnIndex(header, "Refs");
  const valueIndex = columnIndex(header, "Value");
  const footprintIndex = columnIndex(header, "Footprint");
  const quantityIndex = columnIndex(header, "Qty");
  const grouped = new Map<string, BomSourceRow>();
  for (const row of rows) {
    const references = refsIndex >= 0 ? splitReferences(cell(row, refsIndex)) : [];
    const value = valueIndex >= 0 ? cell(row, valueIndex) : "";
    const footprint = footprintIndex >= 0 ? cell(row, footprintIndex) : "";
    const quantity = quantityIndex >= 0 ? cell(row, quantityIndex) : "1";
    const key = `${value}\u0000${footprint}\u0000`;
    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, {
        references,
        value,
        footprint,
        quantity,
        partNumber: partNumberFor(references, partNumbersByReference),
      });
    } else {
      existing.references.push(...references);
    }
  }
  return [...grouped.values()].map((row) => ({ ...row, references: naturalSorted(row.references) }));
}

function partNumberFor(references: readonly string[], partNumbersByReference: ReadonlyMap<string, string>): string {
  for (const reference of references) {
    const partNumber = partNumbersByReference.get(reference);
    if (partNumber !== undefined && partNumber !== "") {
      return partNumber;
    }
  }
  return "";
}

/**
 * Rewrites the default KiCad BOM CSV into the vendor heading columns.
 * Rows that share the same value, footprint and part number are grouped.
 */
export function rewriteBomCsv(
  profile: OrderProfile,
  bomText: string,
  partNumbersByReference: ReadonlyMap<string, string>,
): string {
  const sourceRows = collectBomSourceRows(bomText, partNumbersByReference);
  const groups = new Map<string, BomSourceRow[]>();
  for (const row of sourceRows) {
    const key = `${row.value}\u0000${row.footprint}\u0000${row.partNumber}`;
    const existing = groups.get(key);
    if (existing) {
      existing.push(row);
    } else {
      groups.set(key, [row]);
    }
  }
  const groupKeys = [...groups.keys()].sort((left, right) =>
    compareNatural(left.split("\u0000")[0] ?? "", right.split("\u0000")[0] ?? ""),
  );
  const lines: string[] = [csvRow([...profile.bomColumns])];
  for (const key of groupKeys) {
    const rows = groups.get(key) ?? [];
    const designator = naturalSorted(rows.flatMap((row) => row.references)).join(", ");
    const first = rows[0];
    const values: Record<string, string> = {};
    for (const column of profile.bomColumns) {
      switch (column) {
        case "Designator":
          values[column] = designator;
          break;
        case "Comment":
          values[column] = first?.value ?? "";
          break;
        case "Value":
          values[column] = first?.value ?? "";
          break;
        case "Footprint":
        case "Package":
          values[column] = first?.footprint ?? "";
          break;
        case "Qty":
          values[column] = first?.quantity ?? "1";
          break;
        case "Part Number":
        case "JLCPCB Part #":
          values[column] = first?.partNumber ?? "";
          break;
        default:
          values[column] = "";
      }
    }
    lines.push(csvRow(profile.bomColumns.map((column) => values[column] ?? "")));
  }
  return `${lines.join("")}\n`;
}

/** Rewrites the default KiCad position CSV into the vendor heading columns. */
export function rewritePositionCsv(profile: OrderProfile, positionText: string): string {
  const { header, rows } = tableFromCsv(positionText);
  const refIndex = columnIndex(header, "Ref");
  const sideIndex = columnIndex(header, "Side");
  const positionRows = rows
    .map((row) => ({
      designator: cell(row, refIndex),
      x: cell(row, columnIndex(header, "PosX")),
      y: cell(row, columnIndex(header, "PosY")),
      rotation: cell(row, columnIndex(header, "Rot")),
      side: sideIndex >= 0 ? cell(row, sideIndex) : "",
    }))
    .filter((row) => row.designator !== "");
  positionRows.sort((left, right) => compareNatural(left.designator, right.designator));
  const lines: string[] = [csvRow([...profile.positionColumns])];
  for (const row of positionRows) {
    const values: Record<string, string> = {};
    for (const column of profile.positionColumns) {
      values[column] = positionColumnValue(column, row);
    }
    lines.push(csvRow(profile.positionColumns.map((column) => values[column] ?? "")));
  }
  return `${lines.join("")}\n`;
}

function positionColumnValue(
  column: string,
  row: { designator: string; x: string; y: string; rotation: string; side: string },
): string {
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
      if (row.side === "top" || row.side === "Top") {
        return "Top";
      }
      if (row.side === "bottom" || row.side === "Bottom") {
        return "Bottom";
      }
      return row.side;
    case "Side":
      return row.side;
    default:
      return "";
  }
}
