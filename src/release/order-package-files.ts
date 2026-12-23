import { parseDelimitedRows } from "../util/delimited.js";
import type { OrderColumn, OrderProfile } from "./order-package-profiles.js";

const natural = new Intl.Collator("en", { numeric: true });

const OFF_BOARD_LABEL = "Off board";
// KiCad's own text variable, written with an escape because it is not a template.
const OFF_BOARD_FIELD = "\u0024{EXCLUDE_FROM_BOARD}";

function partNumberLabel(index: number): string {
  return `Part number ${index + 1}`;
}

/** kicad-cli arguments that list every part on its own row, with the part number fields of the vendor. */
export function bomExportOptions(partNumberFields: readonly string[]): string[] {
  const labels = partNumberFields.map((_, index) => partNumberLabel(index));
  return [
    "--fields",
    ["Reference", "Value", "Footprint", OFF_BOARD_FIELD, ...partNumberFields].join(","),
    "--labels",
    ["Refs", "Value", "Footprint", OFF_BOARD_LABEL, ...labels].join(","),
    "--group-by",
    "",
    "--ref-range-delimiter",
    "",
    "--exclude-dnp",
  ];
}

/** Rows of a CSV file KiCad wrote, keyed by the headings in its first line. */
function readTable(text: string): Record<string, string>[] {
  const [headings = [], ...rows] = parseDelimitedRows(text, ",");
  return rows.map((row) =>
    Object.fromEntries(headings.map((heading, index) => [heading.trim(), row[index]?.trim() ?? ""])),
  );
}

export interface OrderBomPart {
  reference: string;
  value: string;
  footprint: string;
  partNumber: string;
  /** False for a part that is bought but not placed on the board, such as a cable. */
  onBoard: boolean;
}

export function readBomParts(text: string): OrderBomPart[] {
  return readTable(text).flatMap((row) => {
    const numbers = Object.entries(row)
      .filter(([label, value]) => label.startsWith("Part number ") && value !== "")
      .map(([, value]) => value);
    return (row.Refs ?? "")
      .split(",")
      .map((reference) => reference.trim())
      .filter(Boolean)
      .map((reference) => ({
        reference,
        value: row.Value ?? "",
        footprint: row.Footprint ?? "",
        partNumber: numbers[0] ?? "",
        onBoard: (row[OFF_BOARD_LABEL] ?? "") === "",
      }));
  });
}

/** Rows of KiCad's placement file, keyed by its own headings. */
export function readPlacementRows(text: string): Record<string, string>[] {
  return readTable(text).filter((row) => row.Ref);
}

// "+5V", "-12.5" and "+3V3" are values; "+A1*2" would run as a formula in a spreadsheet.
const SIGNED_VALUE = /^[+-](?:\d[\p{L}\d.%]*)?$/u;

function startsFormula(value: string): boolean {
  return /^\s*[=@]/u.test(value) || (/^\s*[+-]/u.test(value) && !SIGNED_VALUE.test(value.trim()));
}

export function csvCell(value: string): string {
  if (startsFormula(value)) {
    return `"'${value.replaceAll('"', '""')}"`;
  }
  return /["\r\n,]/u.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function writeTable(columns: readonly OrderColumn[], rows: readonly Record<string, string>[]): string {
  const lines = [
    columns.map(([heading]) => heading),
    ...rows.map((row) => columns.map(([, source]) => row[source] ?? "")),
  ];
  return lines.map((cells) => `${cells.map(csvCell).join(",")}\n`).join("");
}

/** Groups parts with the same value, footprint and part number; parts with different numbers stay apart. */
export function writeVendorBom(profile: OrderProfile, parts: readonly OrderBomPart[]): string {
  const groups = Map.groupBy(parts, (part) => JSON.stringify([part.value, part.footprint, part.partNumber]));
  const rows = [...groups.values()].map((group) => {
    const references = [...new Set(group.map((part) => part.reference))].sort(natural.compare);
    const { value = "", footprint = "", partNumber = "" } = group[0] ?? {};
    return {
      Refs: references.join(","),
      Value: value,
      Footprint: footprint,
      Qty: String(references.length),
      "Part Number": partNumber,
    };
  });
  rows.sort((left, right) => natural.compare(left.Refs, right.Refs));
  return writeTable(profile.bom, rows);
}

export function writeVendorPlacement(profile: OrderProfile, rows: readonly Record<string, string>[]): string {
  const sorted = rows
    .map((row) => ({ ...row, Layer: row.Side === "top" ? "Top" : "Bottom" }) as Record<string, string>)
    .sort((left, right) => natural.compare(left.Ref ?? "", right.Ref ?? ""));
  return writeTable(profile.placement, sorted);
}
