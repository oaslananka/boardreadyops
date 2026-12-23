/**
 * Raised by a hand-written parser (kicad/bom) when raw input exceeds a hostile-input safety
 * limit -- e.g. an oversized design file, an absurd sheet-hierarchy fan-out, or an absurd row
 * count. Lives in util/ (not core/errors.ts) because the bom/kicad layers are not permitted to
 * depend on core (see scripts/verify-structure.mjs).
 */
export class HostileInputError extends Error {
  override readonly name: string = "HostileInputError";
}

/**
 * Raised when repository-controlled configuration contains an unsafe pattern that must be
 * refused before execution (for example, a repeated extglob). Configuration refusals remain
 * fatal pipeline errors.
 */
export class UnsafeConfigPatternError extends Error {
  override readonly name: string = "UnsafeConfigPatternError";
}

/** The words of an error, whatever was thrown. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
