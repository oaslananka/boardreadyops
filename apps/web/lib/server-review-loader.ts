import {
  effectivePolicyProvenanceSchema,
  policySeverityGateSchema,
  policySourceLayerSchema,
  type SnapshotArtifact,
} from "@boardreadyops/contracts";
import { loadRunPcbFootprintSummary } from "@boardreadyops/db";
import type { PgQueryExecutor } from "@boardreadyops/db/pg-executor";
import { createPgQueryExecutor } from "@boardreadyops/db/pg-executor";
import { z } from "zod";
import { type CloudPersistenceConfiguration, resolveCloudPersistenceConfiguration } from "./cloud-runtime-config.js";
import {
  type DemoApproval,
  type DemoChecklistItem,
  type DemoComment,
  type DemoEvidenceItem,
  type DemoFinding,
  type DemoReview,
  getDemoReview,
} from "./demo-data.js";
import { buildDemoSnapshots } from "./demo-snapshots.js";
import { resolvedReviewTitle } from "./review-generated-title.js";
import { reviewFixturesEnabled } from "./review-listing.js";
import { resolveReviewEffectivePolicy } from "./review-readiness.js";
import { cancelledSubscriptionProbe } from "./tenant-scope.js";
import { sessionAllowsInstallation, type UserSession } from "./user-session.js";

/** Private cloud presentation schema: not a CLI/Action contract or local execution attestation. */
const reviewPolicyRecordSchema = z.object({
  recordedAt: z.string().datetime(),
  policy: z
    .object({
      id: z.string().uuid(),
      name: z.string().min(1).max(128),
      sourceLayer: policySourceLayerSchema,
      requiredChecklist: z.array(z.string().min(1).max(128)).max(20),
      requiredRoles: z.array(z.string().min(1).max(64)).max(10),
      severityGate: policySeverityGateSchema.optional(),
      requireEvidencePack: z.boolean(),
      requireExternalReview: z.boolean(),
      provenance: effectivePolicyProvenanceSchema,
    })
    .nullable(),
});

function mapCanonicalSeverity(raw: string): DemoFinding["severity"] {
  const lower = raw.toLowerCase();
  if (lower === "critical") return "critical";
  if (lower === "error" || lower === "high") return "error";
  if (lower === "warning" || lower === "medium") return "warning";
  return "info";
}

function mapEvidenceType(kindOrRole: string): DemoEvidenceItem["type"] {
  const lower = kindOrRole.toLowerCase();
  if (lower.includes("bom")) return "bom";
  if (lower.includes("sch")) return "schematic";
  if (lower.includes("pcb") || lower.includes("gerber") || lower.includes("step") || lower.includes("ipc")) {
    return "pcb";
  }
  if (lower.includes("drc") || lower.includes("report")) return "drc";
  if (lower.includes("net")) return "netlist";
  return "manifest";
}

interface StoredDbReviewRow {
  id: string;
  repository_id: string;
  pull_request_number: number | null;
  title: string;
  status: "draft" | "active" | "awaiting_decision" | "completed" | "superseded";
  decision: "pending" | "approved" | "changes_requested";
  base_run_id: string | null;
  head_run_id: string;
  current_revision_id: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  owner: string;
  name: string;
  private: boolean;
  disabled_at: string | null;
  suspended_at: string | null;
  github_installation_id: number | string;
  account_login: string;
}

interface StoredDbRevisionRow {
  id: string;
  sequence: number;
  base_run_id: string | null;
  head_run_id: string;
  base_commit_sha: string | null;
  head_commit_sha: string;
  evidence_digest: string;
  policy_snapshot?: unknown;
}

interface StoredDbFindingRow {
  id: string;
  rule_id: string;
  severity: string;
  message: string;
  path: string;
  kind: string;
  fingerprint: string | null;
}

interface StoredDbDecisionRow {
  finding_fingerprint: string;
  disposition: "fixed" | "open" | "accepted_risk" | "false_positive" | "not_applicable";
  reason: string | null;
  owner: string | null;
  expires_at: string | null;
}

interface StoredDbAssignmentRow {
  finding_fingerprint: string;
  assignee: string;
}

interface StoredDbApprovalRow {
  id: string;
  approver_id: string;
  status: "approved" | "changes_requested" | "invalidated" | "dismissed";
  reason: string | null;
  is_break_glass: boolean;
  evidence_digest: string;
  created_at: string;
}

interface StoredDbChecklistRow {
  id: string;
  title: string;
  completed: boolean;
  completed_by: string | null;
  completed_at: string | null;
}

interface StoredDbCommentRow {
  id: string;
  parent_id: string | null;
  author_id: string;
  author_type: "internal" | "guest";
  content: string;
  status: "open" | "resolved" | "stale";
  finding_fingerprint: string | null;
  evidence_anchor: string | null;
  created_at: string;
}

interface StoredDbArtifactRow {
  id: string;
  kind: string;
  name: string;
  role: string | null;
  bytes: number | string;
  sha256: string | null;
}

interface StoredDbSnapshotRow {
  snapshot_id: string;
  name: string;
  kind: string;
  format: string;
  sheet_or_layer: string;
  width: number;
  height: number;
  content: string;
  sha256: string;
  anchors: unknown;
}

function safeInstallationId(value: unknown): number | undefined {
  let parsed = Number.NaN;
  if (typeof value === "number") parsed = value;
  else if (typeof value === "string") parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
}

async function resolveViewerAccess(
  executor: PgQueryExecutor,
  row: StoredDbReviewRow,
  session?: UserSession | null,
): Promise<{ viewerCanEdit: boolean } | null> {
  if (row.disabled_at !== null || row.suspended_at !== null) {
    return null;
  }

  const githubInstallationId = safeInstallationId(row.github_installation_id);
  if (githubInstallationId === undefined) {
    return null;
  }

  const subResult = await executor.query(cancelledSubscriptionProbe, [githubInstallationId, row.account_login]);
  const subRows = (subResult as { rows?: unknown[] }).rows ?? [];
  if (subRows.length > 0) {
    return null;
  }

  // Public Review access does not grant access to installation-scoped governance settings.
  const viewerCanEdit = session ? sessionAllowsInstallation(session, githubInstallationId) : false;
  if (row.private === true && !viewerCanEdit) return null;
  return { viewerCanEdit };
}

async function loadReconstructedFindings(
  executor: PgQueryExecutor,
  reviewId: string,
  headRunId: string,
): Promise<DemoFinding[]> {
  const findingResult = await executor.query(
    `SELECT id, rule_id, severity, message, path, kind, fingerprint
     FROM findings
     WHERE run_id = $1
     ORDER BY id ASC`,
    [headRunId],
  );
  const findingRows = (findingResult as { rows?: StoredDbFindingRow[] }).rows ?? [];

  const decResult = await executor.query(
    `SELECT finding_fingerprint, disposition, reason, owner, expires_at
     FROM finding_decisions
     WHERE review_id = $1
     ORDER BY created_at DESC`,
    [reviewId],
  );
  const decRows = (decResult as { rows?: StoredDbDecisionRow[] }).rows ?? [];
  const decisionsMap = new Map<string, StoredDbDecisionRow>();
  for (const d of decRows) {
    if (!decisionsMap.has(d.finding_fingerprint)) {
      decisionsMap.set(d.finding_fingerprint, d);
    }
  }

  const asnResult = await executor.query(
    `SELECT finding_fingerprint, assignee
     FROM finding_assignments
     WHERE review_id = $1
     ORDER BY created_at ASC`,
    [reviewId],
  );
  const asnRows = (asnResult as { rows?: StoredDbAssignmentRow[] }).rows ?? [];
  const assignmentsMap = new Map<string, string[]>();
  for (const a of asnRows) {
    const list = assignmentsMap.get(a.finding_fingerprint) ?? [];
    if (!list.includes(a.assignee)) {
      list.push(a.assignee);
    }
    assignmentsMap.set(a.finding_fingerprint, list);
  }

  return findingRows.map((f) => {
    const fp = f.fingerprint ?? f.id;
    const dec = decisionsMap.get(fp);
    const assignees = assignmentsMap.get(fp) ?? [];
    return {
      fingerprint: fp,
      ruleId: f.rule_id,
      severity: mapCanonicalSeverity(f.severity),
      message: f.message,
      path: f.path,
      diffState: "new",
      disposition: dec?.disposition ?? "open",
      ...(dec?.reason ? { decisionReason: dec.reason } : {}),
      ...(dec?.owner ? { decisionOwner: dec.owner } : {}),
      ...(dec?.expires_at ? { decisionExpiresAt: dec.expires_at } : {}),
      assignees,
    };
  });
}

async function loadEvidenceArtifacts(executor: PgQueryExecutor, headRunId: string): Promise<DemoEvidenceItem[]> {
  const artResult = await executor.query(
    `SELECT id, kind, name, role, bytes, sha256
     FROM artifacts
     WHERE run_id = $1
     ORDER BY uploaded_at ASC`,
    [headRunId],
  );
  const artRows = (artResult as { rows?: StoredDbArtifactRow[] }).rows ?? [];

  return artRows.map((a) => ({
    id: a.id,
    name: a.name,
    type: mapEvidenceType(a.kind || a.role || "manifest"),
    path: `artifacts/${a.name}`,
    sha256: a.sha256 || "0".repeat(64),
    sizeBytes: Number(a.bytes) || 0,
    verified: true,
  }));
}

function parseSnapshotAnchors(value: unknown): SnapshotArtifact["anchors"] {
  if (Array.isArray(value)) {
    return value as SnapshotArtifact["anchors"];
  }
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? (parsed as SnapshotArtifact["anchors"]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Review-canvas snapshots (rendered schematic/PCB SVG + finding anchors) published for this run
 * by `boardreadyops review publish` (src/kicad/snapshots.ts::generateSnapshots). Absent for runs
 * published before this capability existed, or for CLI runs that never called `review publish`.
 */
async function loadHeadSnapshots(executor: PgQueryExecutor, headRunId: string): Promise<SnapshotArtifact[]> {
  const result = await executor.query(
    `SELECT snapshot_id, name, kind, format, sheet_or_layer, width, height, content, sha256, anchors
     FROM run_snapshots
     WHERE run_id = $1 AND left(name, 13) = 'kicad_native_'
     ORDER BY created_at ASC, snapshot_id ASC`,
    [headRunId],
  );
  const rows = (result as { rows?: StoredDbSnapshotRow[] }).rows ?? [];

  return rows.map((r) => ({
    id: r.snapshot_id,
    name: r.name,
    kind: r.kind as SnapshotArtifact["kind"],
    format: r.format as SnapshotArtifact["format"],
    sheetOrLayer: r.sheet_or_layer,
    width: r.width,
    height: r.height,
    content: r.content,
    sha256: r.sha256,
    anchors: parseSnapshotAnchors(r.anchors),
  }));
}

/**
 * Snapshots for the authorized revision's exact base commit. Prefer the Review's
 * explicitly pinned base run when present; legacy unpinned revisions select only
 * from runs that actually published images. A more recent snapshotless rerun
 * must never hide earlier real source evidence. A mismatched pinned run fails
 * closed instead of silently substituting a different provenance.
 */
async function loadBaseSnapshots(
  executor: PgQueryExecutor,
  repositoryId: string,
  baseCommitSha: string | null,
  baseRunId: string | null,
  headRunId: string,
): Promise<{ runId?: string; snapshots: SnapshotArtifact[] }> {
  if (!baseCommitSha) return { snapshots: [] };

  const runResult = await executor.query(
    `SELECT base.id FROM release_runs AS base
     WHERE base.repository_id = $1 AND base.commit_sha = $2
       AND ($3::text IS NULL OR base.id = $3)
       AND base.id <> $4
       AND EXISTS (SELECT 1 FROM run_snapshots AS s
                   WHERE s.run_id = base.id AND left(s.name, 13) = 'kicad_native_')
     ORDER BY base.completed_at DESC NULLS LAST, base.started_at DESC, base.id DESC
     LIMIT 1`,
    [repositoryId, baseCommitSha, baseRunId, headRunId],
  );
  const runRows = (runResult as { rows?: { id: string }[] }).rows ?? [];
  const selectedBaseRunId = runRows[0]?.id;
  if (!selectedBaseRunId) return { snapshots: [] };

  const snapshots = await loadHeadSnapshots(executor, selectedBaseRunId);
  return snapshots.length > 0 ? { runId: selectedBaseRunId, snapshots } : { snapshots: [] };
}

async function loadOtherRunsForHeadCommit(
  executor: PgQueryExecutor,
  repositoryId: string,
  headCommitSha: string,
  headRunId: string,
): Promise<NonNullable<DemoReview["otherRunsForHeadCommit"]>> {
  const result = await executor.query(
    `SELECT matching.id, matching.status
     FROM release_runs AS matching
     WHERE matching.repository_id = $1
       AND matching.commit_sha = $2
       AND matching.id <> $3
     ORDER BY matching.completed_at DESC NULLS LAST, matching.started_at DESC, matching.id DESC
     LIMIT 3`,
    [repositoryId, headCommitSha, headRunId],
  );
  const rows = (result as { rows?: Array<{ id?: unknown; status?: unknown }> }).rows ?? [];

  return rows.flatMap((run) => {
    if (typeof run.id !== "string" || typeof run.status !== "string") return [];
    return [{ id: run.id, status: run.status }];
  });
}

async function loadReviewGovernanceData(
  executor: PgQueryExecutor,
  reviewId: string,
  repositoryId: string,
): Promise<{
  approvals: DemoApproval[];
  checklist: DemoChecklistItem[];
  comments: DemoComment[];
}> {
  const [appResult, chkResult, cmtResult] = await Promise.all([
    executor.query(
      `SELECT id, approver_id, status, reason, is_break_glass, evidence_digest, created_at
       FROM review_approvals
       WHERE review_id = $1 AND repository_id = $2
       ORDER BY created_at DESC`,
      [reviewId, repositoryId],
    ),
    executor.query(
      `SELECT id, title, completed, completed_by, completed_at
       FROM review_checklist_items
       WHERE review_id = $1
       ORDER BY created_at ASC`,
      [reviewId],
    ),
    executor.query(
      `SELECT id, parent_id, author_id, author_type, content, status, finding_fingerprint, evidence_anchor, created_at
       FROM review_comments
       WHERE review_id = $1
       ORDER BY created_at ASC`,
      [reviewId],
    ),
  ]);

  const appRows = (appResult as { rows?: StoredDbApprovalRow[] }).rows ?? [];
  const chkRows = (chkResult as { rows?: StoredDbChecklistRow[] }).rows ?? [];
  const cmtRows = (cmtResult as { rows?: StoredDbCommentRow[] }).rows ?? [];

  return {
    approvals: appRows.map((a) => ({
      id: a.id,
      approverId: a.approver_id,
      status: a.status,
      ...(a.reason ? { reason: a.reason } : {}),
      ...(a.is_break_glass ? { isBreakGlass: a.is_break_glass } : {}),
      evidenceDigest: a.evidence_digest,
      createdAt: a.created_at,
    })),
    checklist: chkRows.map((c) => ({
      id: c.id,
      title: c.title,
      completed: c.completed,
      ...(c.completed_by ? { completedBy: c.completed_by } : {}),
      ...(c.completed_at ? { completedAt: c.completed_at } : {}),
    })),
    comments: cmtRows.map((m) => ({
      id: m.id,
      ...(m.parent_id ? { parentId: m.parent_id } : {}),
      authorId: m.author_id,
      authorType: m.author_type,
      content: m.content,
      status: m.status === "stale" ? "outdated" : (m.status ?? "open"),
      ...(m.finding_fingerprint ? { findingFingerprint: m.finding_fingerprint } : {}),
      ...(m.evidence_anchor ? { evidenceAnchor: m.evidence_anchor } : {}),
      createdAt: m.created_at,
    })),
  };
}

/**
 * Loads an authoritative review from PostgreSQL, enforcing repository authorization,
 * exact current_revision_id alignment, active Marketplace checks, finding collaboration state,
 * and canonical non-inflated severity mapping.
 *
 * Fails closed (returns null) for unauthorized viewers on private repositories, disabled repos,
 * suspended installations, or canceled subscriptions.
 */
export async function loadServerReview(reviewId: string, session?: UserSession | null): Promise<DemoReview | null> {
  // One predicate for both the listing and the detail page. Previously `rev_gateway_*` fell back
  // to a fixture unconditionally while every other fixture id only did so outside Postgres, so a
  // Postgres deployment listed reviews that 404'd when opened (2026-09-01 audit, P0-03).
  if (reviewFixturesEnabled()) {
    const fixture = getDemoReview(reviewId);
    if (fixture) {
      return {
        ...fixture,
        headSnapshots: buildDemoSnapshots(fixture.changedFiles ?? [], fixture.findings),
      };
    }
    return null;
  }

  const config: CloudPersistenceConfiguration = resolveCloudPersistenceConfiguration();
  if (config.mode !== "postgres") return null;

  const executor = createPgQueryExecutor({ connectionString: config.databaseUrl });
  try {
    const reviewResult = await executor.query(
      `SELECT
        reviews.id,
        reviews.repository_id,
        reviews.pull_request_number,
        reviews.title,
        reviews.status,
        reviews.decision,
        reviews.base_run_id,
        reviews.head_run_id,
        reviews.current_revision_id,
        reviews.created_by,
        reviews.created_at,
        reviews.updated_at,
        reviews.completed_at,
        repositories.owner,
        repositories.name,
        repositories.private,
        repositories.disabled_at,
        installations.suspended_at,
        installations.github_installation_id,
        installations.account_login
      FROM reviews
      JOIN repositories ON repositories.id = reviews.repository_id
      JOIN installations ON installations.id = repositories.installation_id
      WHERE reviews.id = $1
      LIMIT 1`,
      [reviewId],
    );

    const reviewRows = (reviewResult as { rows?: StoredDbReviewRow[] }).rows ?? [];
    const row = reviewRows[0];
    if (!row?.current_revision_id) {
      return null;
    }

    const access = await resolveViewerAccess(executor, row, session);
    if (!access) {
      return null;
    }
    const { viewerCanEdit } = access;

    const revResult = await executor.query(
      `SELECT id, sequence, base_run_id, head_run_id, base_commit_sha, head_commit_sha, evidence_digest, policy_snapshot
       FROM review_revisions
       WHERE id = $1 AND review_id = $2
       LIMIT 1`,
      [row.current_revision_id, reviewId],
    );
    const revRows = (revResult as { rows?: StoredDbRevisionRow[] }).rows ?? [];
    const revision = revRows[0];
    if (!revision) {
      return null;
    }

    const savedPolicyResult = reviewPolicyRecordSchema.safeParse(viewerCanEdit ? revision.policy_snapshot : null);
    const recordedPolicy = savedPolicyResult.success ? savedPolicyResult.data : null;
    // Historical revisions lacking a snapshot must not be silently relabelled as recorded evidence.
    const [
      findings,
      evidenceItems,
      governance,
      headSnapshots,
      baseEvidence,
      effectivePolicy,
      pcbFootprintSummary,
      otherRunsForHeadCommit,
    ] = await Promise.all([
      loadReconstructedFindings(executor, reviewId, revision.head_run_id),
      loadEvidenceArtifacts(executor, revision.head_run_id),
      loadReviewGovernanceData(executor, reviewId, row.repository_id),
      loadHeadSnapshots(executor, revision.head_run_id),
      loadBaseSnapshots(
        executor,
        row.repository_id,
        revision.base_commit_sha,
        revision.base_run_id,
        revision.head_run_id,
      ),
      viewerCanEdit && !recordedPolicy
        ? resolveReviewEffectivePolicy({ executor, repositoryId: row.repository_id, tenantId: row.account_login })
        : Promise.resolve(null),
      loadRunPcbFootprintSummary(
        executor,
        row.repository_id,
        revision.head_run_id,
        revision.base_commit_sha,
        revision.head_commit_sha,
      ),
      loadOtherRunsForHeadCommit(executor, row.repository_id, revision.head_commit_sha, revision.head_run_id),
    ]);

    const baseCommit = revision.base_commit_sha ?? "0000000000000000000000000000000000000000";
    const currentPolicy = effectivePolicy
      ? {
          id: effectivePolicy.id,
          name: effectivePolicy.name,
          sourceLayer: effectivePolicy.sourceLayer,
          requiredChecklist: effectivePolicy.requiredChecklist,
          requiredRoles: effectivePolicy.requiredRoles,
          severityGate: effectivePolicy.severityGate,
          requireEvidencePack: effectivePolicy.requireEvidencePack,
          requireExternalReview: effectivePolicy.requireExternalReview,
          provenance: effectivePolicy.provenance,
        }
      : undefined;

    return {
      id: row.id,
      repositoryId: row.repository_id,
      repositoryName: `${row.owner}/${row.name}`,
      viewerCanEdit,
      pullRequestNumber: row.pull_request_number ?? 0,
      title: resolvedReviewTitle(row.title, revision.head_commit_sha),
      status: row.status,
      decision: row.decision,
      currentRevisionId: revision.id,
      currentRevisionSequence: revision.sequence,
      headRunId: revision.head_run_id,
      ...(otherRunsForHeadCommit.length > 0 ? { otherRunsForHeadCommit } : {}),
      ...((revision.base_run_id ?? baseEvidence.runId)
        ? { baseRunId: revision.base_run_id ?? baseEvidence.runId }
        : {}),
      baseCommitSha: baseCommit,
      headCommitSha: revision.head_commit_sha,
      evidenceDigest: revision.evidence_digest,
      evidenceState: "current",
      createdBy: row.created_by,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      evidenceItems,
      bomChanges: undefined,
      changedFiles: undefined,
      findings,
      approvals: governance.approvals,
      checklist: governance.checklist,
      comments: governance.comments,
      ...(pcbFootprintSummary ? { pcbFootprintSummary } : {}),
      headSnapshots: headSnapshots.length > 0 ? headSnapshots : undefined,
      baseSnapshots: baseEvidence.snapshots.length > 0 ? baseEvidence.snapshots : undefined,
      ...(recordedPolicy ? { policyRecordedAt: recordedPolicy.recordedAt } : {}),
      effectivePolicy: recordedPolicy ? (recordedPolicy.policy ?? undefined) : currentPolicy,
    };
  } finally {
    await executor.close();
  }
}
