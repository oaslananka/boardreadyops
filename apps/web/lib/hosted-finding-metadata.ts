import { createHash } from "node:crypto";
import { type CanvasAnchor, cloudFindingMetadata, legacyLibraryFindingIdentityPayload } from "@boardreadyops/contracts";

type WireFinding = {
  ruleId: string;
  severity: string;
  message: string;
  path?: string | undefined;
  project?: string | undefined;
  fingerprint?: string | undefined;
};

/** Apply the producer's targeted minimization to authenticated legacy inputs too. */
export function minimizeHostedFinding<T extends WireFinding>(finding: T): T {
  if (finding.ruleId !== "erc.lib_symbol_issues") return finding;
  const metadata = cloudFindingMetadata(finding.ruleId, finding.message, finding.path, finding.project);
  const identity = legacyLibraryFindingIdentityPayload(finding.ruleId, finding.severity, finding.message, finding.path);
  const fingerprint =
    finding.fingerprint ?? (identity ? createHash("sha256").update(identity).digest("hex") : undefined);
  return { ...finding, ...metadata, fingerprint };
}

export function minimizeHostedFindingAnchor(anchor: CanvasAnchor): CanvasAnchor {
  if (anchor.kind !== "finding" || anchor.metadata?.ruleId !== "erc.lib_symbol_issues") return anchor;
  return {
    ...anchor,
    metadata: {
      ...anchor.metadata,
      message: cloudFindingMetadata("erc.lib_symbol_issues", "").message,
    },
  };
}
