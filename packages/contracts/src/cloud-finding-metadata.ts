/**
 * Minimize the known KiCad ERC symbol-library diagnostic at the hosted boundary.
 * The free-form message can contain an absolute path to a personal library.
 * Keep the original finding and its fingerprint intact for local evidence.
 * This targeted projection is not a general-purpose sensitive-data sanitizer.
 */
export function cloudFindingMetadata(
  ruleId: string,
  message: string,
  path?: string,
  project?: string,
): { message: string; path: string | undefined; project: string | undefined } {
  if (ruleId !== "erc.lib_symbol_issues") return { message, path, project };
  return {
    message: "KiCad reported a symbol library issue. Review the local ERC report for library details.",
    path: relativeMetadataPath(path),
    project: relativeMetadataPath(project),
  };
}

function relativeMetadataPath(value: string | undefined): string | undefined {
  if (!value || value.length > 1024 || value !== value.trim() || value.includes(":") || value.includes("\\")) {
    return undefined;
  }
  if (
    Array.from(value).some(
      (character) => (character.codePointAt(0) ?? 0) < 32 || character === String.fromCodePoint(127),
    )
  )
    return undefined;
  if (value.split("/").some((segment) => !segment || segment === "." || segment === "..")) return undefined;
  return value;
}

/**
 * Preserve the existing Review API comparison identity for a library finding
 * whose legacy wire representation has no valid fingerprint. Do not change
 * actual local fingerprints or remap persisted legacy row IDs/decisions.
 * The historical Review API projection does not include project.
 */
export function legacyLibraryFindingIdentityPayload(
  ruleId: string,
  severity: string,
  message: string,
  path: string | undefined,
): string | undefined {
  if (ruleId !== "erc.lib_symbol_issues") return undefined;
  return JSON.stringify({ ruleId, path: path ?? "", project: "", message, severity });
}

/** Keep the structured revision evidence, not the library diagnostic in its label. */
export function cloudFindingEvidenceMetadata<
  T extends {
    ruleId?: string | undefined;
    label: string;
    path?: string | undefined;
  },
>(evidence: T): T {
  if (evidence.ruleId !== "erc.lib_symbol_issues") return evidence;
  const metadata = cloudFindingMetadata(evidence.ruleId, evidence.label, evidence.path);
  const prefix =
    /^(Added finding|Resolved finding|(?:Worsened|Improved) finding \((?:critical|error|high|medium|low|info) → (?:critical|error|high|medium|low|info)\)): /u.exec(
      evidence.label,
    )?.[1];
  return { ...evidence, label: prefix ? `${prefix}: ${metadata.message}` : metadata.message, path: metadata.path };
}
