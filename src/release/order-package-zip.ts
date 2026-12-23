import { createZipBuffer } from "../util/zip.js";

export interface OrderZipEntry {
  name: string;
  data: Buffer;
}

const FIXED_DATE = "1980-01-01T00:00:00+00:00";

/**
 * Replaces only creation-date values with the fixed date.
 * Every other byte of the file stays the same.
 */
export function normalizeOrderFileData(data: Buffer): Buffer {
  const text = data.toString("utf8");
  let normalized = text.replace(/(%TF\.CreationDate,)[^,]*(\*)/g, `$1${FIXED_DATE}$2`);
  normalized = normalized.replace(/(G04 Created by KiCad \([^)]*\) date )\S+ \S+/g, `$1${FIXED_DATE}`);
  normalized = normalized.replace(/(date )\S+ \S+/g, `$1${FIXED_DATE}`);
  normalized = normalized.replace(/("CreationDate":\s*")[^"]*(")/g, `$1${FIXED_DATE}$2`);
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
