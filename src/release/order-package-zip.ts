import { createZipBuffer } from "../util/zip.js";

export interface OrderFile {
  name: string;
  data: Buffer;
}

const FIXED_DATE = "1980-01-01T00:00:00+00:00";

// Each pattern matches one exact date shape KiCad writes, so nothing else of a line can change.
const CREATION_DATES = [
  /(TF\.CreationDate,)\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[+-]\d\d:\d\d)/gu,
  /(G04 Created by KiCad \([^)\n]*\) date )\d{4}-\d\d-\d\d \d\d:\d\d:\d\d/gu,
  /(; DRILL file [^\n]* date )\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[+-]\d\d:\d\d)?/gu,
  /("CreationDate":\s*")\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[+-]\d\d:\d\d)/gu,
];

/** Replaces creation dates by a fixed one, so the same board always gives the same bytes. */
export function withFixedDates(file: OrderFile): OrderFile {
  // latin1 maps every byte to one character and back, so all other bytes survive unchanged.
  const text = CREATION_DATES.reduce(
    (current, pattern) => current.replace(pattern, `$1${FIXED_DATE}`),
    file.data.toString("latin1"),
  );
  return { name: file.name, data: Buffer.from(text, "latin1") };
}

export function buildOrderZip(files: readonly OrderFile[]): Buffer {
  return createZipBuffer([...files], new Date(1980, 0, 1));
}
