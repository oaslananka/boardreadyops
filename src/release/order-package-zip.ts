import { createZipBuffer } from "../util/zip.js";

export interface OrderZipEntry {
  name: string;
  data: Buffer;
}

const FIXED_DATE = "1980-01-01T00:00:00+00:00";

// Exact date shapes only; the trailing "*" / "*%" and line ends are kept so
// Gerber files stay valid across runs and time zones.
const TF_CREATION_DATE = /(%TF\.CreationDate,)(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2})(\*%)/g;
const KICAD_DATE_COMMENT = /(G04 Created by KiCad \([^)]*\) date )(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})(\*)/g;
const DRILL_HEADER_DATE = /(; DRILL file[^\n]*date )(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})([+-]\d{2}:\d{2})?/g;
const DRILL_TF_DATE = /(; #@! TF\.CreationDate,)(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2})/g;
const JOB_CREATION_DATE = /("CreationDate":\s*)"(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2})(")/g;

/**
 * Replaces only creation-date values with the fixed date.
 * Every other byte of the file stays the same.
 */
export function normalizeOrderFileData(data: Buffer): Buffer {
  let normalized = data.toString("utf8");
  normalized = normalized.replace(TF_CREATION_DATE, `$1${FIXED_DATE}$3`);
  normalized = normalized.replace(KICAD_DATE_COMMENT, `$1${FIXED_DATE}$3`);
  normalized = normalized.replace(DRILL_HEADER_DATE, `$1${FIXED_DATE}`);
  normalized = normalized.replace(DRILL_TF_DATE, `$1${FIXED_DATE}`);
  normalized = normalized.replace(JOB_CREATION_DATE, `$1"${FIXED_DATE}"$3`);
  return Buffer.from(normalized, "utf8");
}

export function collectOrderZipEntries(files: readonly OrderZipEntry[], orderText: string): OrderZipEntry[] {
  const entries: OrderZipEntry[] = [...files];
  entries.push({ name: "ORDER.txt", data: Buffer.from(orderText, "utf8") });
  entries.sort((left, right) => compareEntryNames(left.name, right.name));
  return entries;
}

function compareEntryNames(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/** Builds the ZIP buffer for the order package entries. */
export function buildOrderZipBuffer(entries: readonly OrderZipEntry[]): Buffer {
  const zipEntries = entries.map((entry) => ({ name: entry.name, data: entry.data, store: true }));
  return createZipBuffer(zipEntries, new Date(1980, 0, 1));
}
