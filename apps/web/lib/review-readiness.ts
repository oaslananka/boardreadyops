import {
  evaluateReviewReadiness,
  type ReviewReadinessEvaluation,
  resolveEffectivePolicy,
} from "@boardreadyops/cloud-core";
import type { EffectivePolicyProvenance, PolicySourceLayer, ReviewPolicy } from "@boardreadyops/contracts";
import {
  FindingDecisionStore,
  ReviewApprovalStore,
  type ReviewPolicyRecord,
  ReviewPolicyStore,
  ReviewStore,
} from "@boardreadyops/db";
import type { SqlQueryExecutor } from "@boardreadyops/db/lifecycle-store";
import type { PgQueryExecutor } from "@boardreadyops/db/pg-executor";
import { notCancelledSubscription } from "./tenant-scope.js";

function toContractPolicy(record: ReviewPolicyRecord): ReviewPolicy {
  return {
    ...record,
    description: record.description ?? undefined,
    severityGate: record.severityGate ?? undefined,
  };
}

export type ResolvedReviewEffectivePolicy = ReviewPolicy & {
  sourceLayer: PolicySourceLayer;
  provenance: EffectivePolicyProvenance;
};

export async function resolveReviewEffectivePolicy(input: {
  executor: SqlQueryExecutor;
  repositoryId: string;
  tenantId: string;
}): Promise<ResolvedReviewEffectivePolicy | null> {
  const policyStore = new ReviewPolicyStore(input.executor);
  const [organizationPolicy, repositoryPolicy] = await Promise.all([
    policyStore.getPolicy(input.tenantId, "organization", null),
    policyStore.getPolicy(input.tenantId, "repository", input.repositoryId),
  ]);
  const { effective, sourceLayer, provenance } = resolveEffectivePolicy({
    organization: organizationPolicy ? toContractPolicy(organizationPolicy) : null,
    team: null,
    repository: repositoryPolicy ? toContractPolicy(repositoryPolicy) : null,
    exception: null,
  });

  return effective && sourceLayer && provenance ? { ...effective, sourceLayer, provenance } : null;
}

/**
 * Single source of truth for review readiness: both the /readiness GET route
 * (what the UI renders) and the approval POST route (what actually gates an
 * approval) must call this, not reimplement blocker logic separately -- that
 * divergence is what let policy-configured blockers pass approval silently.
 */
export async function computeReviewReadiness(input: {
  executor: PgQueryExecutor;
  repositoryId: string;
  reviewId: string;
  headRunId: string;
  headEvidenceDigest: string;
}): Promise<{
  readiness: ReviewReadinessEvaluation;
  effectivePolicy: ResolvedReviewEffectivePolicy | null;
}> {
  // The authenticated actor is not the policy tenant: repository tokens and
  // organization members must evaluate the installation owner's policy.
  const ownerResult = (await input.executor.query(
    `SELECT installations.account_login AS tenant
       FROM repositories JOIN installations ON installations.id = repositories.installation_id
      WHERE repositories.id = $1 AND repositories.disabled_at IS NULL
        AND installations.suspended_at IS NULL
        AND ${notCancelledSubscription}
      LIMIT 1`,
    [input.repositoryId],
  )) as { rows?: Array<{ tenant: string }> };
  const tenantId = ownerResult.rows?.[0]?.tenant;
  if (typeof tenantId !== "string" || !tenantId.trim()) throw new Error("Review policy owner is unavailable");

  const [findingRows, decisions, approvals, checklist] = await Promise.all([
    new ReviewStore(input.executor).getFindingsForRun(input.repositoryId, input.headRunId),
    new FindingDecisionStore(input.executor).getLatestDecisionsByReviewId(input.reviewId),
    new ReviewApprovalStore(input.executor).listApprovalsForReview(input.reviewId),
    new ReviewApprovalStore(input.executor).listChecklistItems(input.reviewId),
  ]);

  const effectivePolicy = await resolveReviewEffectivePolicy({
    executor: input.executor,
    repositoryId: input.repositoryId,
    tenantId,
  });

  const findings = findingRows
    .filter((row): row is typeof row & { fingerprint: string } => row.fingerprint !== null)
    .map((row) => ({
      fingerprint: row.fingerprint,
      severity: row.severity,
      ruleId: row.rule_id,
      path: row.path ?? "unknown",
    }));

  const readiness = evaluateReviewReadiness({
    findings,
    decisions,
    approvals,
    checklist,
    headEvidenceDigest: input.headEvidenceDigest,
    policy: effectivePolicy
      ? {
          requiredChecklist: effectivePolicy.requiredChecklist,
          requiredRoles: effectivePolicy.requiredRoles,
          severityGate: effectivePolicy.severityGate ?? null,
        }
      : null,
  });

  return {
    readiness,
    effectivePolicy,
  };
}
