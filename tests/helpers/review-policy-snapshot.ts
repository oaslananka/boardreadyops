const ISO_UTC_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u;

/** Canonical UTC millisecond instant, as produced by Date.prototype.toISOString. */
export function isCanonicalUtcInstant(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_UTC_INSTANT.test(value)) return false;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && new Date(parsed).toISOString() === value;
}
