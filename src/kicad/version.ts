export interface KicadParsedVersion {
  major: number;
  minor: number;
  patch: number;
}

export type KicadCliVersionDecision =
  | { supported: true; fullVersion: string; parsed: KicadParsedVersion }
  | { supported: false; reason: "unreadable" | "unsupported"; message: string };

export const SUPPORTED_KICAD_CLI_VERSIONS = "10.0.x or 11.x";

const KICAD_VERSION = /^v?(\d+)\.(\d+)\.(\d+)(?:[-+][0-9A-Za-z.]+)?$/u;

export function parseKicadMajor(version: string): number | undefined {
  const match = /\b(\d+)\./.exec(version);
  return match ? Number(match[1]) : undefined;
}

export function parseKicadVersion(version: string): KicadParsedVersion | undefined {
  const match = KICAD_VERSION.exec(version.trim());
  if (!match) return undefined;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (![major, minor, patch].every(Number.isSafeInteger)) return undefined;
  return { major, minor, patch };
}

function isSupportedKicadVersion(parsed: KicadParsedVersion): boolean {
  return (parsed.major === 10 && parsed.minor === 0) || parsed.major === 11;
}

export function kicadCliVersionDecision(version: string | undefined): KicadCliVersionDecision {
  const fullVersion = version?.trim() ?? "";
  const parsed = parseKicadVersion(fullVersion);
  if (!parsed) {
    return {
      supported: false,
      reason: "unreadable",
      message: `KiCad CLI version ${SUPPORTED_KICAD_CLI_VERSIONS} is required; installed version was not found or could not be read.`,
    };
  }
  if (!isSupportedKicadVersion(parsed)) {
    return {
      supported: false,
      reason: "unsupported",
      message: `KiCad CLI version ${SUPPORTED_KICAD_CLI_VERSIONS} is required; installed version is ${fullVersion}.`,
    };
  }
  return { supported: true, fullVersion, parsed };
}
