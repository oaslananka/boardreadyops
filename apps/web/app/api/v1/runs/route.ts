import { createHash, randomUUID } from "node:crypto";
import {
  findingSchema,
  isUnattestedManufacturingArchive,
  releaseRunArtifactSchema,
  releaseRunBoardBomSchema,
  snapshotArtifactSchema,
  triggerKindSchema,
} from "@boardreadyops/contracts";
import { type PcbFootprintSummary, pcbFootprintSummarySchema } from "@boardreadyops/contracts/pcb-footprint-summary";
import { ReviewStore, storeRunPcbFootprintSummary } from "@boardreadyops/db";
import { createSqlBoardBomStore } from "@boardreadyops/db/board-bom-store";
import { z } from "zod";
import { authenticateApiRequest, resolveRepositoryApiContext } from "../../../../lib/api-auth.js";
import { minimizeHostedFinding, minimizeHostedFindingAnchor } from "../../../../lib/hosted-finding-metadata.js";
import { resolveReviewEffectivePolicy } from "../../../../lib/review-readiness.js";
import { decodeRunListingCursor, loadViewerRuns, normalizedRunListingLimit } from "../../../../lib/run-listing.js";
import { viewerAuthorization } from "../../../../lib/viewer-authorization.js";

export const runtime = "nodejs";

/** Validate explicitly disclosed publisher-observed BOMs independently of other Review evidence gates. */
function observedBomValidationIssue(payload: {
  boms?: readonly z.infer<typeof releaseRunBoardBomSchema>[] | undefined;
  bomConsent?: true | undefined;
  bomSha256?: string | undefined;
  commitSha: string;
  evidenceDigest?: string | undefined;
}): string | undefined {
  if (!payload.boms) {
    return payload.bomConsent || payload.bomSha256 ? "Observed BOM data is required" : undefined;
  }
  const observedDigest = createHash("sha256").update(JSON.stringify(payload.boms)).digest("hex");
  if (
    payload.bomConsent !== true ||
    !payload.evidenceDigest ||
    !/^[a-f0-9]{40}$/u.test(payload.commitSha) ||
    payload.bomSha256 !== observedDigest
  ) {
    return "Observed BOM requires explicit consent, exact commit and matching SHA-256 evidence";
  }
  return undefined;
}
// Exported for consumer-driven contract tests covering the CLI->Cloud and Action->Cloud
// boundaries (`src/cli/commands/review.ts` and `src/action/cloud-publish.ts` both POST here):
// see tests/unit/contracts/cli-cloud-forward-compat.test.ts.
export const ingestRunRequestSchema = z
  .object({
    repositoryId: z.string().min(1),
    commitSha: z.string().min(7).max(64),
    ref: z.string().min(1),
    pullRequestNumber: z.number().int().positive().optional(),
    triggerKind: triggerKindSchema.default("manual"),
    decision: z.enum(["pass", "fail", "error"]).optional(),
    notChecked: z
      .array(
        z.object({
          ruleId: z.string().min(1).max(256),
          project: z.string().min(1).max(1024),
          message: z.string().min(1).max(4000),
        }),
      )
      .max(100)
      .optional(),
    title: z.string().max(256).optional(),
    findings: z.array(findingSchema).default([]),
    artifacts: z
      .array(
        releaseRunArtifactSchema.refine(
          (artifact) => !isUnattestedManufacturingArchive(artifact),
          "unattested manufacturing archives cannot be published as approved",
        ),
      )
      .default([]),
    // Review-canvas snapshots (rendered SVG + finding anchors) from `boardreadyops review publish`;
    // see src/kicad/snapshots.ts::generateSnapshots. Content is inline SVG text, so these ride the
    // same JSON payload as findings rather than going through the binary artifact upload protocol.
    // The snapshot columns are PostgreSQL int4. Accept fractional SVG viewBox
    // dimensions at the API edge but reject out-of-range values before any write.
    snapshots: z
      .array(
        snapshotArtifactSchema.extend({
          width: z.number().positive().max(2_147_483_647),
          height: z.number().positive().max(2_147_483_647),
        }),
      )
      .max(64)
      .default([]),
    evidenceDigest: z
      .string()
      .regex(/^[0-9a-f]{64}$/u)
      .optional(),
    baseRunId: z.string().optional(),
    baseCommitSha: z.string().optional(),
    pcbFootprintSummary: pcbFootprintSummarySchema.optional(),
    pcbFootprintSummaryConsent: z.literal(true).optional(),
    // Explicitly disclosed and publisher-observed; not independent source
    // attestation or manufacturing approval. Never enrol supply watch here.
    boms: z.array(releaseRunBoardBomSchema).min(1).max(50).optional(),
    bomConsent: z.literal(true).optional(),
    bomSha256: z
      .string()
      .regex(/^[0-9a-f]{64}$/u)
      .optional(),
  })
  .superRefine((payload, ctx) => {
    const bomIssue = observedBomValidationIssue(payload);
    if (bomIssue) {
      ctx.addIssue({ code: "custom", path: ["boms"], message: bomIssue });
    }
    const summary = payload.pcbFootprintSummary;
    if (!summary) {
      if (payload.pcbFootprintSummaryConsent) {
        ctx.addIssue({ code: "custom", path: ["pcbFootprintSummaryConsent"], message: "Summary is required" });
      }
      return;
    }
    if (
      payload.commitSha !== summary.headCommitSha ||
      payload.baseCommitSha !== summary.baseCommitSha ||
      !payload.evidenceDigest ||
      !payload.pcbFootprintSummaryConsent
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["pcbFootprintSummary"],
        message: "PCB source evidence must bind to this run's exact base/head commits and evidence digest",
      });
    }
  });

type IngestRunRequest = z.infer<typeof ingestRunRequestSchema>;

export async function GET(request: Request): Promise<Response> {
  const viewer = await viewerAuthorization();
  if (!viewer.session) {
    return Response.json({ ok: false, error: "authentication required" }, { status: 401 });
  }

  const searchParams = new URL(request.url).searchParams;
  const cursor = decodeRunListingCursor(searchParams.get("cursor"));
  if (searchParams.get("cursor") && !cursor) {
    return Response.json({ ok: false, error: "invalid cursor" }, { status: 400 });
  }
  const requestedLimit = searchParams.get("limit");
  const limit = normalizedRunListingLimit(requestedLimit ? Number(requestedLimit) : undefined);

  const page = await loadViewerRuns(viewer.session, { ...(cursor ? { cursor } : {}), limit });
  if (page.state === "not-configured") {
    return Response.json({ ok: false, error: "run store is not configured" }, { status: 503 });
  }
  if (page.state === "access-unavailable") {
    return Response.json(
      { ok: false, error: "GitHub repository permissions could not be verified" },
      { status: 503, headers: { "cache-control": "private, no-store" } },
    );
  }

  return Response.json(
    { ok: true, runs: page.runs, next: page.next ?? null },
    { headers: { "cache-control": "private, no-store" } },
  );
}

async function checkIdempotentRun(
  executor: { query: (sql: string, params: unknown[]) => Promise<unknown> },
  repositoryId: string,
  idempotencyKey?: string,
  summary?: PcbFootprintSummary,
  observedBom?: { commitSha: string; boms: readonly { project: string }[] },
): Promise<Response | undefined> {
  if (!idempotencyKey) return undefined;
  const existing = await executor.query(
    `select * from release_runs where repository_id = $1 and idempotency_key = $2 limit 1`,
    [repositoryId, idempotencyKey],
  );
  const rows = ((existing as { rows?: { id: string; status: string }[] }).rows ?? []) as {
    id: string;
    status: string;
  }[];
  if (rows.length > 0 && rows[0]) {
    const previous = rows[0];
    if (summary) {
      const fingerprint = createHash("sha256").update(JSON.stringify(summary)).digest("hex");
      const existing = await executor.query(
        `select summary_sha256 from run_pcb_footprint_summaries
         where run_id = $1 and repository_id = $2 and base_commit_sha = $3 and head_commit_sha = $4`,
        [previous.id, repositoryId, summary.baseCommitSha, summary.headCommitSha],
      );
      const matches = (existing as { rows?: { summary_sha256: string }[] }).rows ?? [];
      if (matches[0]?.summary_sha256 !== fingerprint) {
        return Response.json({ ok: false, error: "Idempotent PCB summary evidence mismatch" }, { status: 409 });
      }
    }
    if (observedBom) {
      const saved = await executor.query(
        [
          "select boards.project_path from board_bom_snapshots as snapshot",
          "join boards on boards.id = snapshot.board_id",
          "where snapshot.run_id = $1 and snapshot.commit_sha = $2 and boards.repository_id = $3",
          "order by boards.project_path",
        ].join(" "),
        [previous.id, observedBom.commitSha, repositoryId],
      );
      const stored = ((saved as { rows?: { project_path: string }[] }).rows ?? [])
        .map((row) => row.project_path)
        .sort((left, right) => left.localeCompare(right));
      const expected = [...new Set(observedBom.boms.map((bom) => bom.project))].sort((left, right) =>
        left.localeCompare(right),
      );
      if (JSON.stringify(stored) !== JSON.stringify(expected)) {
        return Response.json({ ok: false, error: "Idempotent observed BOM evidence mismatch" }, { status: 409 });
      }
    }
    return Response.json(
      {
        ok: true,
        runId: rows[0].id,
        status: rows[0].status,
        deduplicated: true,
        ...(summary ? { acceptedFootprintSummary: true } : {}),
        ...(observedBom ? { acceptedObservedBom: true } : {}),
      },
      { status: 200 },
    );
  }
  return undefined;
}

async function insertRunEntities(
  executor: { query: (sql: string, params: unknown[]) => Promise<unknown> },
  runId: string,
  repositoryId: string,
  idempotencyKey: string | undefined,
  payload: IngestRunRequest,
  now: string,
  decision: string,
): Promise<void> {
  await executor.query(
    `insert into release_runs (
      id, repository_id, idempotency_key, commit_sha, ref, pull_request_number, trigger_kind, status, decision, started_at, completed_at
    ) values ($1, $2, $3, $4, $5, $6, $7, 'completed', $8, $9, $9)`,
    [
      runId,
      repositoryId,
      idempotencyKey ?? null,
      payload.commitSha,
      payload.ref,
      payload.pullRequestNumber ?? null,
      payload.triggerKind,
      decision,
      now,
    ],
  );

  for (const finding of payload.findings) {
    const f = minimizeHostedFinding(finding);
    const findingId = randomUUID();
    await executor.query(
      `insert into findings (
        id, run_id, rule_id, severity, message, path, fingerprint, category
      ) values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [findingId, runId, f.ruleId, f.severity, f.message, f.path ?? null, f.fingerprint ?? null, f.category ?? null],
    );
  }

  for (const a of payload.artifacts) {
    const artifactId = randomUUID();
    await executor.query(
      `insert into artifacts (
        id, run_id, kind, name, storage_path, sha256, bytes, role
      ) values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [artifactId, runId, a.kind, a.name, a.storagePath, a.sha256, a.bytes, a.role],
    );
  }

  if (payload.boms) {
    await createSqlBoardBomStore(executor).recordSnapshots({
      runId,
      repositoryId,
      commitSha: payload.commitSha,
      boms: payload.boms,
      // Publishing a manual Review must not silently enrol supply watch or
      // promote it to runner-signed fabrication evidence.
      watchedBoardLimit: 0,
    });
  }

  if (payload.pcbFootprintSummary) {
    await storeRunPcbFootprintSummary(executor, repositoryId, runId, payload.pcbFootprintSummary);
  }

  for (const s of payload.snapshots) {
    const rowId = randomUUID();
    await executor.query(
      `insert into run_snapshots (
        id, run_id, snapshot_id, name, kind, format, sheet_or_layer, width, height, content, sha256, anchors
      ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb)`,
      [
        rowId,
        runId,
        s.id,
        s.name,
        s.kind,
        s.format,
        s.sheetOrLayer,
        Math.ceil(s.width),
        Math.ceil(s.height),
        s.content ?? "",
        s.sha256,
        JSON.stringify(s.anchors.map(minimizeHostedFindingAnchor)),
      ],
    );
  }
}

async function syncReviewForRun(
  executor: ConstructorParameters<typeof ReviewStore>[0],
  repositoryId: string,
  runId: string,
  payload: IngestRunRequest,
  actorId: string,
): Promise<string | undefined> {
  if (!payload.pullRequestNumber && !payload.evidenceDigest) return undefined;
  const reviewStore = new ReviewStore(executor);
  // Derive tenant from the already-authorized repository within the same run-ingestion transaction.
  const ownerResult = (await executor.query(
    `SELECT installations.account_login AS tenant
     FROM repositories JOIN installations ON installations.id = repositories.installation_id
     WHERE repositories.id = $1 AND repositories.disabled_at IS NULL
       AND installations.suspended_at IS NULL`,
    [repositoryId],
  )) as { rows?: Array<{ tenant: string }> };
  const tenantId = ownerResult.rows?.[0]?.tenant;
  if (!tenantId) throw new Error("Review policy owner is unavailable");
  const resolvedPolicy = await resolveReviewEffectivePolicy({ executor, repositoryId, tenantId });
  const policyAtIngestion = resolvedPolicy
    ? {
        id: resolvedPolicy.id,
        name: resolvedPolicy.name,
        sourceLayer: resolvedPolicy.sourceLayer,
        requiredChecklist: resolvedPolicy.requiredChecklist,
        requiredRoles: resolvedPolicy.requiredRoles,
        ...(resolvedPolicy.severityGate ? { severityGate: resolvedPolicy.severityGate } : {}),
        requireEvidencePack: resolvedPolicy.requireEvidencePack,
        requireExternalReview: resolvedPolicy.requireExternalReview,
        provenance: resolvedPolicy.provenance,
      }
    : null;
  const evidenceDigest = payload.evidenceDigest ?? "0".repeat(64);
  const title = payload.title ?? `Review for PR #${payload.pullRequestNumber ?? payload.commitSha.slice(0, 7)}`;
  const reviewResult = await reviewStore.upsertReviewForRun({
    repositoryId,
    ...(payload.pullRequestNumber !== undefined ? { pullRequestNumber: payload.pullRequestNumber } : {}),
    title,
    headRunId: runId,
    headCommitSha: payload.commitSha,
    ...(payload.baseRunId !== undefined ? { baseRunId: payload.baseRunId } : {}),
    ...(payload.baseCommitSha !== undefined ? { baseCommitSha: payload.baseCommitSha } : {}),
    evidenceDigest,
    policyAtIngestion,
    createdBy: actorId,
  });

  return `/reviews/${reviewResult.review.id}`;
}

export async function POST(request: Request): Promise<Response> {
  const auth = await authenticateApiRequest(request, "runs:write");
  if (!auth.ok) {
    return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = ingestRunRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ ok: false, error: "Invalid run payload", issues: parsed.error.issues }, { status: 400 });
  }

  const payload = parsed.data;
  // A browser bundle's existing consent screen does not disclose BOM rows.
  // Until that UI explicitly covers commercial part identities, only a
  // repository-scoped API token may exercise the separate BOM opt-in.
  if (payload.boms && auth.authType !== "bearer_token") {
    return Response.json(
      { ok: false, error: "Observed BOM upload requires a repository-scoped API token" },
      { status: 403 },
    );
  }
  const ctx = await resolveRepositoryApiContext(auth, request, payload.repositoryId);
  if (ctx instanceof Response) return ctx;
  const { repositoryId, executor } = ctx;

  const idempotencyKey = request.headers.get("idempotency-key")?.trim() ?? undefined;
  try {
    return await executor.withTransaction(async (transaction) => {
      const existingResponse = await checkIdempotentRun(
        transaction,
        repositoryId,
        idempotencyKey,
        payload.pcbFootprintSummary,
        ...(payload.boms ? [{ commitSha: payload.commitSha, boms: payload.boms }] : []),
      );
      if (existingResponse) return existingResponse;

      const runId = randomUUID();
      const now = new Date().toISOString();
      // Review uploads use the same blocking severities as the Review UI: high and error.
      // Never record a passing run for a source revision with unresolved blockers.
      const hasBlockers = payload.findings.some((f) => f.severity === "error" || f.severity === "high");
      let decision = payload.notChecked?.length ? "fail" : (payload.decision ?? "pass");
      if (hasBlockers && decision === "pass") decision = "fail";
      if ((payload.notChecked?.length ?? 0) > 0) decision = "fail";

      await insertRunEntities(transaction, runId, repositoryId, idempotencyKey, payload, now, decision);
      const reviewUrl = await syncReviewForRun(transaction, repositoryId, runId, payload, auth.actorId);

      return Response.json(
        {
          ok: true,
          runId,
          status: "completed",
          decision,
          ...(reviewUrl ? { reviewUrl } : {}),
          ...(payload.pcbFootprintSummary ? { acceptedFootprintSummary: true } : {}),
          ...(payload.boms ? { acceptedObservedBom: true } : {}),
        },
        { status: 201 },
      );
    });
  } finally {
    await executor.close();
  }
}
