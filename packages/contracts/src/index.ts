import { z } from "zod";
import { isUnattestedManufacturingArchive } from "./manufacturing-archive-trust.js";
import { artifactContentTypeSchema, runnerLeaseContextSchema } from "./runner-protocol.js";

export * from "./billing.js";
export * from "./cloud-finding-metadata.js";
export * from "./evidence-ledger.js";
export * from "./external-review.js";
export * from "./manufacturing-archive-trust.js";
export * from "./multicad.js";
export * from "./policy.js";
export * from "./review.js";
export * from "./runner-protocol.js";
export * from "./snapshots.js";
export * from "./storage.js";
export * from "./verified-object-position-diff.js";

export const releaseRunStatusSchema = z.enum(["queued", "running", "completed", "timed_out", "failed"]);
export const releaseDecisionSchema = z.enum(["pass", "fail", "error"]);
export const releaseRunConclusionSchema = z.enum(["success", "failure", "neutral", "timed_out"]);
export const triggerKindSchema = z.enum(["push", "pr", "manual", "workflow_dispatch"]);
export const findingSeveritySchema = z.enum(["error", "high", "medium", "low", "info"]);

/**
 * A finding's stable identity, matching the local `Finding.fingerprint` format
 * (`crypto.createHash("sha256").digest("hex")` in `src/core/findings.ts`).
 *
 * Optional on the wire: an older CLI/Action sends findings without it, and cloud must
 * accept those. Present, it lets a finding be tracked across two runs of the same
 * review instead of only appearing in aggregate before/after counts.
 */
export const findingFingerprintSchema = z.string().regex(/^[0-9a-f]{64}$/u);

export const createReleaseRunRequestSchema = z.object({
  repositoryId: z.string().min(1),
  commitSha: z.string().min(7).max(64),
  ref: z.string().min(1),
  pullRequestNumber: z.number().int().positive().optional(),
  triggerKind: triggerKindSchema,
});

// Mirrors RuleCategory in src/core/rule-registry.ts, duplicated here (structurally, not by
// import) rather than imported: src/core must never depend on this package's consumer-side
// direction, and this package must never depend on src/core -- see
// docs/architecture/contract-versioning.md's isolation boundary.
export const findingCategorySchema = z.enum([
  "electrical",
  "manufacturability",
  "assembly",
  "testability",
  "sourcing",
  "release",
  "unclassified",
]);
export type FindingCategory = z.infer<typeof findingCategorySchema>;

export const findingSchema = z.object({
  ruleId: z.string().min(1).max(256),
  severity: findingSeveritySchema,
  message: z.string().min(1).max(4000),
  path: z.string().min(1).max(1024).optional(),
  project: z.string().trim().min(1).max(1024).optional(),
  fingerprint: findingFingerprintSchema.optional(),
  // The rule's registered domain (src/core/rule-registry.ts's RuleCategory), so the run/review
  // UI can group findings by domain without needing the CLI's rule registry itself. Optional --
  // older CLI/Action versions never sent it.
  category: findingCategorySchema.optional(),
  // Flat, not the CLI's nested Finding.location.region shape: this is the wire format, and
  // CloudFinding (src/core/cloud-findings.ts) is already flat too. Optional -- not every rule
  // can point at a specific line, and older CLI/Action versions never sent these at all.
  startLine: z.number().int().positive().optional(),
  endLine: z.number().int().positive().optional(),
  startColumn: z.number().int().positive().optional(),
  endColumn: z.number().int().positive().optional(),
});

const artifactStoragePathSchema = z
  .string()
  .min(1)
  .max(1024)
  .refine(
    (value) =>
      !value.includes("\0") &&
      !value.startsWith("/") &&
      !value.startsWith("\\") &&
      !/^[A-Za-z]:[\\/]/u.test(value) &&
      !value.split(/[\\/]/u).includes(".."),
    "artifact storagePath must be a relative path within the configured artifact root",
  );

export const releaseRunArtifactSchema = z.object({
  kind: z.string().trim().min(1).max(128),
  name: z.string().trim().min(1).max(256),
  storagePath: artifactStoragePathSchema,
  sha256: z.string().regex(/^[0-9a-f]{64}$/u),
  bytes: z.number().int().nonnegative().max(2_147_483_647),
  role: z.string().trim().min(1).max(128),
  contentType: artifactContentTypeSchema.optional(),
});

export const releaseRunBomComponentSchema = z
  .object({
    reference: z.string().trim().min(1).max(64),
    mpn: z.string().trim().min(1).max(128).optional(),
    manufacturer: z.string().trim().min(1).max(128).optional(),
    value: z.string().trim().min(1).max(256).optional(),
    footprint: z.string().trim().min(1).max(256).optional(),
    quantity: z.number().int().positive().max(1_000_000).optional(),
    dnp: z.boolean().optional(),
    lifecycle: z.string().trim().min(1).max(64).optional(),
    identityKey: z
      .string()
      .regex(/^[0-9a-f]{16}$/u)
      .optional(),
  })
  .strict();

export const releaseRunBoardBomSchema = z
  .object({
    project: z.string().trim().min(1).max(1024),
    releaseMode: z.enum(["prototype", "pilot", "production"]).optional(),
    components: z.array(releaseRunBomComponentSchema).max(5000),
  })
  .strict();

/**
 * One firmware dependency as the run reports it.
 *
 * `searchable` says whether a "no advisories found" answer about this dependency would mean
 * anything, and an identifier may only appear alongside it -- the refine below enforces that,
 * because the whole value of the distinction is that the two are never confusable. Most
 * dependencies today are unsearchable, which is the honest state rather than a gap to paper over.
 * See #785.
 */
export const releaseRunFirmwareDependencySchema = z
  .object({
    name: z.string().trim().min(1).max(256),
    manifestPath: z.string().trim().min(1).max(1024),
    origin: z.enum(["registry", "git", "local", "framework"]),
    versionSpec: z.string().trim().min(1).max(256).optional(),
    pinned: z.boolean(),
    purl: z.string().trim().startsWith("pkg:").max(512).optional(),
    cpe: z.string().trim().startsWith("cpe:2.3:").max(512).optional(),
    searchable: z.boolean(),
    identitySource: z.string().trim().min(1).max(512).optional(),
  })
  .strict()
  .refine(
    (value) => (value.searchable ? value.purl !== undefined || value.cpe !== undefined : true),
    "a searchable dependency must carry a purl or a cpe",
  )
  .refine(
    (value) => (value.searchable ? true : value.purl === undefined && value.cpe === undefined),
    "an unsearchable dependency must carry no identifier",
  );

/**
 * Firmware dependencies are scoped to the repository at this commit, not to a board.
 *
 * The run reports manifest paths and no project association, so there is no board fact to send.
 * See the decision on #798.
 */
export const releaseRunFirmwareSchema = z
  .object({
    dependencies: z.array(releaseRunFirmwareDependencySchema).max(2000),
    warnings: z.array(z.string().trim().min(1).max(1024)).max(200),
  })
  .strict();

export const releaseRunReportLinkSchema = z.object({
  label: z.string().trim().min(1).max(160),
  url: z
    .string()
    .url()
    .max(2048)
    .refine((value) => new URL(value).protocol === "https:", "report link must use HTTPS"),
});

export const releaseRunMetricsSchema = z
  .record(z.string().trim().min(1).max(128), z.number().finite())
  .refine((value) => Object.keys(value).length <= 100, "metrics must contain at most 100 entries");

export const releaseRunReadinessSchema = z
  .object({
    score: z.number().int().min(0).max(100),
    status: z.enum(["ready", "at-risk", "blocked"]),
    blocking: z.number().int().nonnegative().max(10_000),
    nonBlocking: z.number().int().nonnegative().max(10_000),
    missingRequired: z.array(z.string().trim().min(1).max(256)).max(100).default([]),
    missingRecommended: z.array(z.string().trim().min(1).max(256)).max(100).default([]),
    warnings: z.array(z.string().trim().min(1).max(1000)).max(100).default([]),
  })
  .strict();

export const releaseRunWaiverSchema = z
  .object({
    rule: z.string().trim().min(1).max(256),
    owner: z.string().trim().min(1).max(256),
    reason: z.string().trim().min(1).max(2000),
    expires: z.iso.date().optional(),
    approvedBy: z.string().trim().min(1).max(256).optional(),
    evidence: z.string().trim().min(1).max(2048).optional(),
    stale: z.boolean(),
    expired: z.boolean(),
    matched: z.number().int().nonnegative().max(10_000),
  })
  .strict();

export const releaseRunWaiversSchema = z
  .object({
    active: z.array(releaseRunWaiverSchema).max(100).default([]),
    expired: z.array(releaseRunWaiverSchema).max(100).default([]),
  })
  .strict();

export const hardwareImpactDomainSchema = z.enum(["readiness", "findings", "bom", "manufacturing"]);
export const hardwareImpactRiskDirectionSchema = z.enum(["increased", "decreased", "unchanged", "unknown"]);
export const hardwareImpactBaselineReasonSchema = z.enum([
  "not-found",
  "invalid-artifact",
  "unsupported-result",
  "candidate-mismatch",
]);
const hardwareImpactShaSchema = z.string().regex(/^[0-9a-f]{40}$/u);
const hardwareImpactCountSchema = z.number().int().nonnegative().max(10_000);
const hardwareImpactReadinessStatusSchema = z.enum(["ready", "at-risk", "blocked"]);
const hardwareImpactEvidenceSeveritySchema = z.enum(["critical", "error", "high", "medium", "low", "info"]);

const hardwareImpactAvailableBaselineSchema = z
  .object({ status: z.literal("available"), sha: hardwareImpactShaSchema })
  .strict();
const hardwareImpactUnavailableBaselineSchema = z
  .object({
    status: z.literal("unavailable"),
    sha: hardwareImpactShaSchema,
    reason: hardwareImpactBaselineReasonSchema,
  })
  .strict();

export const hardwareImpactEvidenceRefSchema = z
  .object({
    domain: hardwareImpactDomainSchema,
    kind: z.enum(["finding", "bom-row", "output", "readiness"]),
    label: z.string().trim().min(1).max(256),
    path: z.string().trim().min(1).max(256).optional(),
    ruleId: z.string().trim().min(1).max(256).optional(),
    severity: hardwareImpactEvidenceSeveritySchema.optional(),
    fingerprint: findingFingerprintSchema.optional(),
  })
  .strict();

export const hardwareImpactV1Schema = z
  .object({
    version: z.literal(1),
    baseline: z.discriminatedUnion("status", [
      hardwareImpactAvailableBaselineSchema,
      hardwareImpactUnavailableBaselineSchema,
    ]),
    candidate: z.object({ sha: hardwareImpactShaSchema }).strict(),
    facts: z
      .object({
        readiness: z
          .object({
            previousScore: z.number().int().min(0).max(100).nullable(),
            currentScore: z.number().int().min(0).max(100).nullable(),
            scoreDelta: z.number().int().min(-100).max(100).nullable(),
            previousStatus: hardwareImpactReadinessStatusSchema.nullable(),
            currentStatus: hardwareImpactReadinessStatusSchema.nullable(),
            statusChanged: z.boolean(),
            // Optional without a default so parsing legacy signed results preserves their digest.
            conclusion: z
              .object({
                previous: z.enum(["passed", "failed"]).nullable(),
                current: z.enum(["passed", "failed"]).nullable(),
                changed: z.boolean(),
              })
              .strict()
              .optional(),
          })
          .strict(),
        findings: z
          .object({
            added: hardwareImpactCountSchema,
            resolved: hardwareImpactCountSchema,
            addedBlocking: hardwareImpactCountSchema,
            resolvedBlocking: hardwareImpactCountSchema,
            // Optional without a default: legacy signed results must retain their original digest.
            worsened: hardwareImpactCountSchema.optional(),
            improved: hardwareImpactCountSchema.optional(),
          })
          .strict(),
        bom: z
          .object({
            added: hardwareImpactCountSchema,
            removed: hardwareImpactCountSchema,
            changed: hardwareImpactCountSchema,
            truncated: z.boolean(),
          })
          .strict(),
        manufacturing: z
          .object({
            outputsAdded: hardwareImpactCountSchema,
            outputsRemoved: hardwareImpactCountSchema,
            outputsChanged: hardwareImpactCountSchema,
          })
          .strict(),
      })
      .strict(),
    assessment: z
      .object({
        materialChange: z.boolean(),
        riskDirection: hardwareImpactRiskDirectionSchema,
        affectedDomains: z
          .array(hardwareImpactDomainSchema)
          .max(4)
          .refine((domains) => new Set(domains).size === domains.length, "affected domains must be unique"),
      })
      .strict(),
    evidence: z.array(hardwareImpactEvidenceRefSchema).max(12),
  })
  .strict();

function inferredConclusion(input: {
  status: z.infer<typeof releaseRunStatusSchema>;
  decision: z.infer<typeof releaseDecisionSchema> | null;
}): z.infer<typeof releaseRunConclusionSchema> {
  if (input.status === "timed_out") {
    return "timed_out";
  }
  if (input.status === "completed" && input.decision === "pass") {
    return "success";
  }
  if (input.status === "failed" || input.decision === "fail" || input.decision === "error") {
    return "failure";
  }
  return "neutral";
}

const releaseRunResultBaseSchema = z
  .object({
    version: z.literal(1).default(1),
    executionAttemptId: z.string().uuid().optional(),
    status: releaseRunStatusSchema,
    conclusion: releaseRunConclusionSchema.optional(),
    decision: releaseDecisionSchema.nullable(),
    findings: z.array(findingSchema).max(500).default([]),
    artifacts: z
      .array(
        releaseRunArtifactSchema.refine(
          (artifact) => !isUnattestedManufacturingArchive(artifact),
          "runner cannot declare an approved manufacturing archive without an independent attestation",
        ),
      )
      .max(100)
      .default([]),
    metrics: releaseRunMetricsSchema.default({}),
    // Optional producer-observed versions; older v1 results have no such metadata.
    toolVersions: z
      .object({
        kicad: z
          .string()
          .regex(/^[0-9][0-9A-Za-z.+_-]{0,63}$/u)
          .optional(),
        boardReadyOps: z
          .string()
          .regex(/^[0-9][0-9A-Za-z.+_-]{0,63}$/u)
          .optional(),
      })
      .strict()
      .refine((value) => Object.keys(value).length > 0, "tool versions cannot be empty")
      .optional(),
    reportLinks: z.array(releaseRunReportLinkSchema).max(20).default([]),
    ruleProfile: z
      .object({
        id: z.enum(["standard", "first-run"]),
        name: z.string().trim().min(1).max(128),
      })
      .strict()
      .optional(),
    readiness: releaseRunReadinessSchema.optional(),
    waivers: releaseRunWaiversSchema.optional(),
    hardwareImpact: hardwareImpactV1Schema.optional(),
    // Optional with no default: a default would materialise the key on every legacy
    // payload and change its terminal-result digest, breaking replay detection.
    boms: z.array(releaseRunBoardBomSchema).max(50).optional(),
    // Optional with no default, for the same reason as `boms` above.
    firmware: releaseRunFirmwareSchema.optional(),
    // Optional with no default: rules that could not run make the run non-pass.
    notChecked: z
      .array(
        z
          .object({
            ruleId: z.string().min(1).max(256),
            project: z.string().min(1).max(1024),
            message: z.string().min(1).max(4000),
          })
          .strict(),
      )
      .max(100)
      .optional(),
  })
  .strict();

export const releaseRunResultSchema = releaseRunResultBaseSchema
  .superRefine((value, context) => {
    const expected = inferredConclusion(value);
    if (value.conclusion !== undefined && value.conclusion !== expected) {
      context.addIssue({
        code: "custom",
        path: ["conclusion"],
        message: `conclusion must be ${expected} for the supplied status and decision`,
      });
    }
  })
  .transform((value) => ({
    ...value,
    conclusion: value.conclusion ?? inferredConclusion(value),
  }));

export const runnerTerminalResultRequestSchema = runnerLeaseContextSchema
  .extend({
    result: releaseRunResultSchema,
  })
  .strict()
  .superRefine((value, context) => {
    if (value.result.executionAttemptId !== value.executionAttemptId) {
      context.addIssue({
        code: "custom",
        path: ["result", "executionAttemptId"],
        message: "terminal result must be bound to the leased execution attempt",
      });
    }
  });

export type CreateReleaseRunRequest = z.infer<typeof createReleaseRunRequestSchema>;
export type ReleaseRunFinding = z.infer<typeof findingSchema>;
export type ReleaseRunBomComponent = z.infer<typeof releaseRunBomComponentSchema>;
export type ReleaseRunBoardBom = z.infer<typeof releaseRunBoardBomSchema>;
export type ReleaseRunResult = z.infer<typeof releaseRunResultSchema>;
export type RunnerTerminalResultRequest = z.infer<typeof runnerTerminalResultRequestSchema>;
