const WINDOW_MS = 10 * 60_000;
const MAX_TRACKED = 10_000;
const starts = new Map<string, number[]>();

/**
 * A few checks for each caller in ten minutes. Kept in memory, so each running instance counts
 * by itself: this slows a script down, and the hosting plan's own quota is the hard stop.
 * Returns the seconds to wait, or nothing when the check may start.
 */
export function takeCheckSlot(key: string, limit = 6, now = Date.now()): number | undefined {
  const recent = (starts.get(key) ?? []).filter((at) => now - at < WINDOW_MS);
  const first = recent[0];
  if (first !== undefined && recent.length >= limit) return Math.max(1, Math.ceil((first + WINDOW_MS - now) / 1000));
  starts.delete(key);
  if (starts.size >= MAX_TRACKED) starts.delete(starts.keys().next().value ?? "");
  starts.set(key, [...recent, now]);
  return undefined;
}

export function resetCheckLimitForTests(): void {
  starts.clear();
}
