import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { planLimits, planTierOf } from "@boardreadyops/cloud-core/entitlements";
import { findingsToCheckRunAnnotations } from "@boardreadyops/cloud-core/lifecycle-executor";
import { currentWorkflowVersion, isOutdatedWorkflowVersion } from "@boardreadyops/cloud-core/repository-setup";
import { emitTelemetryEvent, type TelemetryEvent } from "@boardreadyops/cloud-core/telemetry";
import { cloudFindingEvidenceMetadata, type ReleaseRunResult, releaseRunResultSchema } from "@boardreadyops/contracts";
import { createSqlBoardBomStore } from "@boardreadyops/db/board-bom-store";
import { createSqlFirmwareSnapshotStore } from "@boardreadyops/db/firmware-snapshot-store";
import type { SqlQueryExecutor } from "@boardreadyops/db/lifecycle-store";
import { createPgQueryExecutor } from "@boardreadyops/db/pg-executor";
import { RequestBodyTooLargeError, readBoundedRequestBody } from "../../../../../lib/bounded-request-body.js";
import { verifyGitHubActionsOidcToken } from "../../../../../lib/github-actions-oidc.js";
import {
  createGitHubAppCheckRunClient,
  detailsUrl as githubDetailsUrl,
} from "../../../../../lib/github-app-check-run-client.js";
import { minimizeHostedFinding } from "../../../../../lib/hosted-finding-metadata.js";
import { buildReadinessCheckOutput, buildReadinessPrComment } from "../../../../../lib/readiness-result-format.js";
import { runOutcomeEvent } from "../../../../../lib/run-notifications.js";
import { configuredSecretValue } from "../../../../../lib/secret-value.js";

export const runtime = "nodejs";

type QueryRow = Record<string, unknown>;
type NumberLikeCell = number | string | undefined;
type CheckConclusion = "failure" | "neutral" | "success" | "timed_out";
type ResultQueryExecutor = SqlQueryExecutor;
type GitHubAppCheckRunClient = NonNullable<ReturnType<typeof createGitHubAppCheckRunClient>>;

export type ResultRouteDependencies = {
  queryExecutor: () => ResultQueryExecutor | undefined;
  checkRunClient: () => GitHubAppCheckRunClient | undefined;
  detailsUrl: (runId: string) => string | undefined;
  now: () => Date;
  verifyOidcToken: (token: string, runId: string, executionAttemptId: string | undefined) => Promise<boolean>;
  authenticationVerified?: boolean;
  verifiedLeaseId?: string;
  artifactStorageDriver?: () => string;
  emitTelemetry?: (event: TelemetryEvent) => void;
};

const resultKeyEnvName = "BOARDREADYOPS" + "_RUNNER_RESULT_KEY";
const resultKeyFileEnvName = `${resultKeyEnvName}_FILE`;
const resultKeyHeaderName = "x-boardreadyops-runner-key";
const resultSignatureHeaderName = "x-boardreadyops-runner-signature";
const resultTimestampHeaderName = "x-boardreadyops-runner-timestamp";
const signatureToleranceSeconds = 10 * 60;
const maximumResultBodyBytes = 1024 * 1024;
const lowercaseUuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

function rows(result: unknown): QueryRow[] {
  if (typeof result !== "object" || result === null || !("rows" in result)) {
    return [];
  }

  const value = (result as { rows?: unknown }).rows;
  return Array.isArray(value) ? (value as QueryRow[]) : [];
}

function stringCell(row: QueryRow, key: string): string | undefined {
  const value = row[key];
  return typeof value === "string" ? value : undefined;
}

function numberCell(row: QueryRow, key: string): number | undefined {
  const value = row[key];
  return typeof value === "number" ? value : undefined;
}

type PublicationTrustMode = "safe" | "standard";
type PublicationSafeModeReason = "draft-pull-request" | "fork-pull-request" | "private-repository";
type PublicationTrustSnapshot = {
  trustMode: PublicationTrustMode;
  safeModeReasons: PublicationSafeModeReason[];
};

const publicationSafeModeReasonOrder = ["draft-pull-request", "fork-pull-request", "private-repository"] as const;
const publicationSafeModeReasonSet = new Set<string>(publicationSafeModeReasonOrder);

function publicationTrustSnapshot(row: QueryRow): PublicationTrustSnapshot | undefined {
  const rawMode = row.trust_mode;
  const rawReasons = row.safe_mode_reasons;
  if (rawMode === undefined && rawReasons === undefined) {
    return { trustMode: "standard", safeModeReasons: [] };
  }
  if ((rawMode !== "safe" && rawMode !== "standard") || !Array.isArray(rawReasons)) return undefined;
  if (rawReasons.some((reason) => typeof reason !== "string" || !publicationSafeModeReasonSet.has(reason))) {
    return undefined;
  }
  const uniqueReasons = new Set(rawReasons);
  const safeModeReasons = publicationSafeModeReasonOrder.filter((reason) => uniqueReasons.has(reason));
  if (
    uniqueReasons.size !== rawReasons.length ||
    safeModeReasons.length !== rawReasons.length ||
    safeModeReasons.some((reason, index) => reason !== rawReasons[index]) ||
    (rawMode === "standard" && safeModeReasons.length !== 0) ||
    (rawMode === "safe" && safeModeReasons.length === 0)
  ) {
    return undefined;
  }
  return { trustMode: rawMode, safeModeReasons };
}

function numberLikeCell(row: QueryRow, key: string): NumberLikeCell {
  const value = row[key];
  return typeof value === "number" || typeof value === "string" ? value : undefined;
}

function createDefaultQueryExecutor() {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    return undefined;
  }

  return createPgQueryExecutor({
    connectionString,
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
  });
}

function terminalStatus(status: string): boolean {
  return status === "completed" || status === "failed" || status === "timed_out";
}

function artifactStorageDriver(dependencies: ResultRouteDependencies): string {
  const value = (dependencies.artifactStorageDriver?.() ?? process.env.ARTIFACT_STORAGE_DRIVER ?? "local").trim();
  return value === "local" ? "local" : "unsupported";
}

function checkConclusion(result: {
  status: string;
  decision: string | null;
  readiness?: { status: string; warnings: readonly string[] } | undefined;
  waivers?: { active: readonly unknown[]; expired: readonly unknown[] } | undefined;
  findings?: readonly { severity: string }[] | undefined;
  notChecked?: readonly unknown[] | undefined;
}): CheckConclusion {
  if (result.status === "timed_out") {
    return "timed_out";
  }

  if (
    result.status === "failed" ||
    result.decision === "fail" ||
    result.decision === "error" ||
    result.readiness?.status === "blocked" ||
    (result.notChecked?.length ?? 0) > 0
  ) {
    return "failure";
  }

  if (result.status === "completed" && result.decision === "pass") {
    const hasWarnings =
      result.readiness?.status === "at-risk" ||
      (result.readiness?.warnings.length ?? 0) > 0 ||
      (result.waivers?.active.length ?? 0) > 0 ||
      (result.waivers?.expired.length ?? 0) > 0 ||
      (result.findings?.some((finding) => ["medium", "low", "info"].includes(finding.severity)) ?? false);
    return hasWarnings ? "neutral" : "success";
  }

  return "neutral";
}

function expectedSignature(
  key: string,
  timestamp: string,
  runId: string,
  executionAttemptId: string | undefined,
  body: string,
): string {
  const signedPayload = executionAttemptId
    ? `${timestamp}.${runId}.${executionAttemptId}.${body}`
    : `${timestamp}.${runId}.${body}`;
  return `sha256=${createHmac("sha256", key).update(signedPayload).digest("hex")}`;
}

function signatureIsFresh(timestamp: string): boolean {
  const value = Number(timestamp);
  if (!Number.isInteger(value)) {
    return false;
  }

  const now = Math.floor(Date.now() / 1000);
  return Math.abs(now - value) <= signatureToleranceSeconds;
}

function secureCompare(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

async function verifyRunnerAuthentication(
  request: Request,
  input: { key: string | undefined; runId: string; executionAttemptId: string | undefined; body: string },
  verifyOidcToken: ResultRouteDependencies["verifyOidcToken"],
): Promise<boolean> {
  const authorization = request.headers.get("authorization");

  if (authorization !== null) {
    const bearer = /^Bearer ([A-Za-z0-9._~-]+)$/u.exec(authorization);
    const token = bearer?.[1];
    return token !== undefined && (await verifyOidcToken(token, input.runId, input.executionAttemptId));
  }

  if (process.env.BOARDREADYOPS_REQUIRE_GITHUB_OIDC === "1") {
    return false;
  }

  if (!input.key) {
    return false;
  }

  const suppliedSignature = request.headers.get(resultSignatureHeaderName);
  const suppliedTimestamp = request.headers.get(resultTimestampHeaderName);

  if (suppliedSignature && suppliedTimestamp) {
    if (!signatureIsFresh(suppliedTimestamp)) {
      return false;
    }

    return secureCompare(
      suppliedSignature,
      expectedSignature(input.key, suppliedTimestamp, input.runId, input.executionAttemptId, input.body),
    );
  }

  if (process.env.BOARDREADYOPS_REQUIRE_RUNNER_SIGNATURE === "1") {
    return false;
  }

  return request.headers.get(resultKeyHeaderName) === input.key;
}

function parseJson(input: string): unknown {
  try {
    return JSON.parse(input);
  } catch {
    return undefined;
  }
}

function byCanonicalJson<T>(left: T, right: T): number {
  const leftKey = JSON.stringify(left);
  const rightKey = JSON.stringify(right);
  if (leftKey < rightKey) return -1;
  if (leftKey > rightKey) return 1;
  return 0;
}

function normalizedResultForDigest(result: ReleaseRunResult): Record<string, unknown> {
  const normalized: Record<string, unknown> = {
    executionAttemptId: result.executionAttemptId ?? null,
    status: result.status,
    decision: result.decision,
    findings: result.findings
      .map((finding) => ({
        ruleId: finding.ruleId,
        severity: finding.severity,
        message: finding.message,
        path: finding.path ?? null,
      }))
      .sort(byCanonicalJson),
  };

  if (result.artifacts.length > 0) normalized.artifacts = [...result.artifacts].sort(byCanonicalJson);
  if (Object.keys(result.metrics).length > 0) {
    normalized.metrics = Object.fromEntries(Object.entries(result.metrics).sort(([a], [b]) => a.localeCompare(b)));
  }
  if (result.reportLinks.length > 0) normalized.reportLinks = [...result.reportLinks].sort(byCanonicalJson);
  if (result.toolVersions) normalized.toolVersions = result.toolVersions;
  if (result.hardwareImpact) normalized.hardwareImpact = result.hardwareImpact;

  return normalized;
}

function resultDigest(result: ReleaseRunResult): string {
  return createHash("sha256")
    .update(JSON.stringify(normalizedResultForDigest(result)))
    .digest("hex");
}

function releaseDecisionAuditMetadata(result: ReleaseRunResult, githubCheckConclusion: CheckConclusion) {
  const activeWaivers = result.waivers?.active ?? [];
  const expiredWaivers = result.waivers?.expired ?? [];
  const readiness = result.readiness;

  return {
    decisionSummaryVersion: 1,
    decision: result.decision ?? "not_available",
    githubCheckConclusion,
    readinessReported: readiness !== undefined,
    waiversReported: result.waivers !== undefined,
    hardwareImpactReported: result.hardwareImpact !== undefined,
    ...(result.hardwareImpact
      ? {
          hardwareImpactBaselineStatus: result.hardwareImpact.baseline.status,
          hardwareImpactRiskDirection: result.hardwareImpact.assessment.riskDirection,
        }
      : {}),
    activeWaiverCount: activeWaivers.length,
    expiredWaiverCount: expiredWaivers.length,
    staleWaiverCount: [...activeWaivers, ...expiredWaivers].filter((waiver) => waiver.stale).length,
    ...(readiness
      ? {
          readinessStatus: readiness.status,
          readinessScore: readiness.score,
          blockingCount: readiness.blocking,
          nonBlockingCount: readiness.nonBlocking,
          missingRequiredCount: readiness.missingRequired.length,
          missingRecommendedCount: readiness.missingRecommended.length,
          warningCount: readiness.warnings.length,
        }
      : {}),
  };
}

/**
 * Stable, privacy-free event key per persisted installation/repository pair.
 * An exact runner replay or concurrent successful Check Run can insert it only once.
 */
function firstUsefulFindingAuditId(installationId: string, repositoryId: string): string {
  const bytes = createHash("sha256")
    .update("boardreadyops:first-useful-finding")
    .update("\0")
    .update(installationId)
    .update("\0")
    .update(repositoryId)
    .digest()
    .subarray(0, 16);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x80;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function validGitHubNumericId(value: NumberLikeCell): number | undefined {
  const number = typeof value === "string" ? Number(value) : value;
  return Number.isSafeInteger(number) && number !== undefined && number > 0 ? number : undefined;
}

const FIRST_USEFUL_FINDING_AUDIT_SQL = `with authorized_run as materialized (
         select run.id, run.commit_sha, run.github_check_run_id,
                repo.id as repository_id, repo.installation_id
           from release_runs as run
           join repositories as repo on repo.id = run.repository_id
           join installations as install on install.id = repo.installation_id
           join release_run_results as result on result.run_id = run.id
          where run.id = $1
            and run.commit_sha = $2
            and install.github_installation_id = $3::bigint
            and repo.github_repo_id = $4::bigint
            and result.github_check_published_at is not null
            and run.github_check_run_id is not null
       ),
       qualified as (
         select run.id, run.repository_id, run.installation_id,
                finding.severity, finding.rule_category,
                greatest(installed.created_at, coalesce(selected.created_at, installed.created_at)) as started_at
           from authorized_run as run
           cross join lateral (
             select lower(severity) as severity,
                    split_part(rule_id, '.', 1) as rule_category
               from findings
              where findings.run_id = run.id
                and findings.waived_at is null
                and lower(severity) in ('critical', 'error', 'high', 'medium')
                and split_part(rule_id, '.', 1) ~ '^[a-z][a-z0-9_-]{0,31}$'
              order by case lower(severity)
                         when 'critical' then 0 when 'error' then 1
                         when 'high' then 2 else 3 end, rule_id
              limit 1
           ) as finding
           join lateral (
             select min(created_at) as created_at
               from audit_events
              where installation_id = run.installation_id
                and event_type = 'github_app.installation.enabled'
           ) as installed on installed.created_at is not null
           left join lateral (
             select min(created_at) as created_at
               from audit_events
              where installation_id = run.installation_id
                and repository_id = run.repository_id
                and event_type = 'github_app.repository.enabled'
           ) as selected on true
       ),
       recorded as (
         insert into audit_events (
           id, installation_id, event_type, actor_type, subject_type,
           subject_id, repository_id, release_run_id, metadata, created_at
         )
         select $5, installation_id, 'onboarding.first_useful_finding.published',
                'system', 'release_run', id, repository_id, id,
                jsonb_build_object(
                  'ruleCategory', rule_category,
                  'severity', severity,
                  'timeToFindingSeconds',
                  floor(extract(epoch from (statement_timestamp() - started_at)))::integer
                ),
                statement_timestamp()
           from qualified
          where started_at <= statement_timestamp()
         on conflict (id) do nothing
         returning metadata
       )
       select metadata->>'ruleCategory' as rule_category,
              metadata->>'severity' as severity,
              (metadata->>'timeToFindingSeconds')::integer as time_to_finding_seconds
         from recorded`;

/** The result and Check Run publication have already committed. Failure to record a
 * measurement must never reclassify successful GitHub publication as a failure. */
async function recordFirstUsefulFinding(
  executor: ResultQueryExecutor,
  dependencies: ResultRouteDependencies,
  input: ParsedResultRequest,
  row: QueryRow,
): Promise<void> {
  if (!input.result.findings.some((finding) => ["critical", "error", "high", "medium"].includes(finding.severity))) {
    return;
  }
  const installationId = stringCell(row, "installation_id");
  const repositoryId = stringCell(row, "repository_id");
  const commitSha = stringCell(row, "commit_sha");
  const githubInstallationId = validGitHubNumericId(numberLikeCell(row, "github_installation_id"));
  const githubRepositoryId = validGitHubNumericId(numberLikeCell(row, "github_repository_id"));
  if (!installationId || !repositoryId || !commitSha || !githubInstallationId || !githubRepositoryId) return;

  try {
    const recorded = await executor.query(FIRST_USEFUL_FINDING_AUDIT_SQL, [
      input.runId,
      commitSha,
      githubInstallationId,
      githubRepositoryId,
      firstUsefulFindingAuditId(installationId, repositoryId),
    ]);
    const recordedEvent = rows(recorded)[0];
    const ruleCategory = stringCell(recordedEvent ?? {}, "rule_category");
    const severity = stringCell(recordedEvent ?? {}, "severity");
    const seconds = numberCell(recordedEvent ?? {}, "time_to_finding_seconds");
    if (!ruleCategory || !severity || seconds === undefined || !Number.isSafeInteger(seconds) || seconds < 0) return;
    try {
      (dependencies.emitTelemetry ?? emitTelemetryEvent)({
        event: "first_useful_finding_produced",
        installationId: githubInstallationId,
        repositoryId: githubRepositoryId,
        ruleCategory,
        severity,
        timeToFindingSeconds: seconds,
      });
    } catch {
      // Never turn a published Check Run into a callback failure because of telemetry.
    }
  } catch {
    // Existing durable Check Run publication stays authoritative on metric outages.
  }
}

function publicationErrorMessage(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).slice(0, 2000);
}

async function recordPublicationState(
  executor: ResultQueryExecutor,
  input: {
    runId: string;
    completedAt: string;
    checkRunUpdated: boolean;
    pullRequestCommentCreated: boolean;
    errors: readonly string[];
  },
): Promise<void> {
  const publicationError = input.errors.length > 0 ? input.errors.join("; ").slice(0, 4000) : null;
  await executor.query(
    `with target as (
       select release_runs.id,
              release_runs.repository_id,
              repositories.installation_id
       from release_runs
       join repositories on repositories.id = release_runs.repository_id
       where release_runs.id = $1
     ),
     updated_result as (
       update release_run_results
       set last_publication_attempt_at = $2::timestamptz,
           github_check_published_at = case
             when $3 then coalesce(github_check_published_at, $2::timestamptz)
             else github_check_published_at
           end,
           github_comment_published_at = case
             when $4 then coalesce(github_comment_published_at, $2::timestamptz)
             else github_comment_published_at
           end,
           last_publication_error = $5
       from target
       where release_run_results.run_id = target.id
       returning release_run_results.run_id
     )
     insert into audit_events (
       installation_id,
       event_type,
       actor_type,
       subject_type,
       subject_id,
       repository_id,
       release_run_id,
       metadata
     )
     select target.installation_id,
            $6,
            'system',
            'release_run',
            target.id,
            target.repository_id,
            target.id,
            jsonb_build_object(
              'checkRunUpdated', $3,
              'pullRequestCommentCreated', $4,
              'error', $5
            )
     from target
     join updated_result on updated_result.run_id = target.id`,
    [
      input.runId,
      input.completedAt,
      input.checkRunUpdated,
      input.pullRequestCommentCreated,
      publicationError,
      publicationError === null ? "runner.result.publication_succeeded" : "runner.result.publication_failed",
    ],
  );
}

export const defaultResultRouteDependencies: ResultRouteDependencies = {
  queryExecutor: createDefaultQueryExecutor,
  checkRunClient: createGitHubAppCheckRunClient,
  detailsUrl: githubDetailsUrl,
  now: () => new Date(),
  verifyOidcToken: (token, runId, executionAttemptId) =>
    verifyGitHubActionsOidcToken(token, executionAttemptId === undefined ? { runId } : { runId, executionAttemptId }),
};

type ParsedResultRequest = {
  runId: string;
  executionAttemptId: string | undefined;
  result: ReleaseRunResult;
};

type ResultRequestRead = { value: ParsedResultRequest } | { response: Response };

type PersistedRunnerResult = {
  row: QueryRow | undefined;
  completedAt: string;
};

type ResultPublicationState = {
  checkRunUpdated: boolean;
  pullRequestCommentCreated: boolean;
  publicationWarnings: string[];
  response?: Response;
};

async function readResultRequest(request: Request, dependencies: ResultRouteDependencies): Promise<ResultRequestRead> {
  const searchParams = new URL(request.url).searchParams;
  const runId = searchParams.get("run_id");
  const executionAttemptId = searchParams.get("attempt_id") ?? undefined;
  if (!runId) {
    return { response: Response.json({ ok: false, error: "run_id query parameter is required" }, { status: 400 }) };
  }
  if (executionAttemptId !== undefined && !lowercaseUuidPattern.test(executionAttemptId)) {
    return {
      response: Response.json({ ok: false, error: "attempt_id query parameter must be a valid UUID" }, { status: 400 }),
    };
  }

  const declaredSize = request.headers.get("content-length");
  if (declaredSize !== null && Number.isFinite(Number(declaredSize)) && Number(declaredSize) > maximumResultBodyBytes) {
    return {
      response: Response.json(
        { ok: false, error: "runner result payload is too large" },
        {
          status: 413,
          headers: { "cache-control": "private, no-store" },
        },
      ),
    };
  }
  let bodyText: string;
  try {
    bodyText = (await readBoundedRequestBody(request, maximumResultBodyBytes)).toString("utf8");
  } catch (error) {
    if (!(error instanceof RequestBodyTooLargeError)) throw error;
    return {
      response: Response.json(
        { ok: false, error: "runner result payload is too large" },
        { status: 413, headers: { "cache-control": "private, no-store" } },
      ),
    };
  }
  const configuredKey = configuredSecretValue({ valueName: resultKeyEnvName, fileName: resultKeyFileEnvName });
  const authenticated =
    dependencies.authenticationVerified ||
    (await verifyRunnerAuthentication(
      request,
      { key: configuredKey, runId, executionAttemptId, body: bodyText },
      dependencies.verifyOidcToken,
    ));
  if (!authenticated) {
    return { response: Response.json({ ok: false, error: "invalid runner result authentication" }, { status: 401 }) };
  }

  const body = parseJson(bodyText);
  if (body === undefined) {
    return { response: Response.json({ ok: false, error: "invalid runner result JSON" }, { status: 400 }) };
  }
  const parsed = releaseRunResultSchema.safeParse(body);
  if (!parsed.success) {
    return { response: Response.json({ ok: false, error: "invalid runner result" }, { status: 400 }) };
  }
  if (parsed.data.executionAttemptId !== executionAttemptId) {
    return {
      response: Response.json({ ok: false, error: "execution attempt does not match callback URL" }, { status: 400 }),
    };
  }
  return { value: { runId, executionAttemptId, result: parsed.data } };
}

/**
 * Records one BOM snapshot per reported board, after the terminal result is accepted.
 *
 * Snapshots are unique per (board, run), so a replayed result is a no-op and this is safe
 * to call for both accepted and replayed outcomes. A snapshot failure must never turn an
 * accepted result into a failure: the runner has already done its work and cannot usefully
 * retry, so the error is surfaced as a warning the same way optional comment publication is.
 */
async function recordBoardBomSnapshots(
  executor: ResultQueryExecutor,
  dependencies: ResultRouteDependencies,
  input: ParsedResultRequest,
  row: QueryRow,
): Promise<string | undefined> {
  const boms = input.result.boms;
  if (!boms || boms.length === 0) return undefined;

  const repositoryId = stringCell(row, "repository_id");
  const commitSha = stringCell(row, "commit_sha");
  if (!repositoryId || !commitSha) return "Board BOM snapshot skipped: run repository or commit is unavailable.";

  // Plan policy lives in cloud-core; only the resolved number crosses into the db layer, so
  // packages/db never learns what a plan is. An unreadable tier degrades to free.
  const watchedBoardLimit = planLimits(planTierOf(stringCell(row, "plan_tier"))).watchedBoards;

  try {
    await createSqlBoardBomStore(executor, { now: dependencies.now }).recordSnapshots({
      runId: input.runId,
      repositoryId,
      commitSha,
      boms,
      watchedBoardLimit,
    });
    // Evidence is recorded for every board regardless; only the ongoing watch is metered, so
    // a board past the plan limit is a silent no-op here rather than a failed result.
    return undefined;
  } catch {
    return "Board BOM snapshot could not be recorded for this run.";
  }
}

/**
 * Records the run's firmware dependency snapshot, scoped to the repository at this commit.
 *
 * Not per board: the snapshot carries manifest paths and no project association, so there is no
 * board fact to record and guessing one from directory layout would put an invented board list
 * into a CRA report. See the decision on #798.
 *
 * Unique per (repository, run), so a replayed result is a no-op. Like the BOM snapshot, a failure
 * here is a warning rather than a rejection: the runner has already done its work and cannot
 * usefully retry.
 */
async function recordFirmwareSnapshot(
  executor: ResultQueryExecutor,
  dependencies: ResultRouteDependencies,
  input: ParsedResultRequest,
  row: QueryRow,
): Promise<string | undefined> {
  const firmware = input.result.firmware;
  if (!firmware || firmware.dependencies.length === 0) return undefined;

  const repositoryId = stringCell(row, "repository_id");
  const commitSha = stringCell(row, "commit_sha");
  if (!repositoryId || !commitSha) {
    return "Firmware dependency snapshot skipped: run repository or commit is unavailable.";
  }

  try {
    await createSqlFirmwareSnapshotStore(executor, { now: dependencies.now }).recordSnapshot({
      runId: input.runId,
      repositoryId,
      commitSha,
      dependencies: firmware.dependencies,
    });
    return undefined;
  } catch {
    return "Firmware dependency snapshot could not be recorded for this run.";
  }
}

async function persistRunnerResult(
  executor: ResultQueryExecutor,
  dependencies: ResultRouteDependencies,
  input: ParsedResultRequest,
  digest: string,
): Promise<PersistedRunnerResult> {
  const { runId, executionAttemptId, result } = input;
  const completedAt = dependencies.now().toISOString();
  const terminalDigest = terminalStatus(result.status) ? digest : null;
  const findingsJson = JSON.stringify(
    result.findings.map((finding) => ({
      rule_id: finding.ruleId,
      severity: finding.severity,
      message: finding.message,
      path: finding.path ?? null,
      fingerprint: finding.fingerprint ?? null,
    })),
  );
  const artifactsJson = JSON.stringify(
    result.artifacts.map((artifact) => ({
      kind: artifact.kind,
      name: artifact.name,
      storage_path: artifact.storagePath,
      sha256: artifact.sha256,
      bytes: artifact.bytes,
      role: artifact.role,
      content_type: artifact.contentType ?? "application/octet-stream",
    })),
  );
  const metricsJson = JSON.stringify(result.metrics);
  const reportLinksJson = JSON.stringify(result.reportLinks);
  const payloadJson = JSON.stringify(result);
  const githubCheckConclusion = checkConclusion(result);
  const decisionAuditMetadataJson = JSON.stringify(releaseDecisionAuditMetadata(result, githubCheckConclusion));
  const updateResult = await executor.query(
    `with existing as materialized (
       select id,
              status,
              version,
              github_check_run_id,
              repository_id,
              pull_request_number,
              execution_attempt_id,
              terminal_result_digest,
              completed_at,
              trust_mode,
              safe_mode_reasons,
              (select release_run_attempts.status
               from release_run_attempts
               where release_run_attempts.id = release_runs.execution_attempt_id) as attempt_status,
              (select release_run_attempts.version
               from release_run_attempts
               where release_run_attempts.id = release_runs.execution_attempt_id) as attempt_version,
              (select release_run_results.result_digest
               from release_run_results
               where release_run_results.run_id = release_runs.id) as persisted_result_digest
       from release_runs
       where id = $1
       for update
     ),
     runner_artifact_integrity as materialized (
       select existing.id,
              case
                when $15::text is null then true
                else
                  (select count(*)
                     from runner_artifact_upload_capabilities as capability
                    where capability.run_id = existing.id
                      and capability.execution_attempt_id = $2
                      and capability.lease_id = $15) = jsonb_array_length($14::jsonb)
                  and not exists (
                    select 1
                    from runner_artifact_upload_capabilities as capability
                    left join artifacts as uploaded_artifact
                      on uploaded_artifact.id = capability.artifact_id
                     and uploaded_artifact.run_id = capability.run_id
                    where capability.run_id = existing.id
                      and capability.execution_attempt_id = $2
                      and capability.lease_id = $15
                      and (
                        capability.status <> 'uploaded'
                        or uploaded_artifact.id is null
                        or uploaded_artifact.kind <> capability.kind
                        or uploaded_artifact.name <> capability.name
                        or uploaded_artifact.storage_path <> capability.storage_path
                        or uploaded_artifact.bytes <> capability.declared_bytes
                        or uploaded_artifact.role <> capability.role
                        or uploaded_artifact.content_type <> capability.content_type
                        or not exists (
                          select 1
                          from jsonb_to_recordset($14::jsonb) as reported_artifact(
                            kind text,
                            name text,
                            storage_path text,
                            sha256 text,
                            bytes integer,
                            role text,
                            content_type text
                          )
                          where reported_artifact.kind = capability.kind
                            and reported_artifact.name = capability.name
                            and reported_artifact.storage_path = capability.storage_path
                            and reported_artifact.sha256 = uploaded_artifact.sha256
                            and reported_artifact.bytes = uploaded_artifact.bytes
                            and reported_artifact.role = capability.role
                            and reported_artifact.content_type = capability.content_type
                        )
                      )
                  )
              end as matches_verified_uploads
       from existing
     ),
     classified as (
       select existing.*,
              case
                when existing.status = 'superseded' then 'superseded'
                when existing.execution_attempt_id is distinct from $2 then 'stale_attempt'
                when existing.attempt_status in ('cancelled', 'timed_out', 'stale', 'superseded') then 'stale_attempt'
                when not runner_artifact_integrity.matches_verified_uploads then 'artifact_integrity_mismatch'
                when existing.status in ('completed', 'failed', 'timed_out') then
                  case
                    when $3 in ('completed', 'failed', 'timed_out')
                      and existing.terminal_result_digest = $7
                    then 'replayed'
                    -- No digest means the run was failed by inference, not by a reported
                    -- result: reconciliation saw the GitHub workflow fail and had to guess.
                    -- A signed result for the still-current attempt outranks that guess, so
                    -- it corrects the verdict instead of being rejected while the pull
                    -- request keeps a blocking check for a board that passed.
                    when existing.terminal_result_digest is null
                      and $3 in ('completed', 'failed', 'timed_out')
                    then 'accepted'
                    else 'conflicting_terminal_result'
                  end
                when existing.persisted_result_digest = $13 then 'replayed'
                else 'accepted'
              end as persistence_outcome
       from existing
       join runner_artifact_integrity on runner_artifact_integrity.id = existing.id
     ),
     transitioned as materialized (
       select classified.*,
              transition.transition_outcome,
              transition.run_changed,
              transition.attempt_changed
       from classified
       left join lateral boardreadyops_apply_runner_result_with_versions(
         classified.id,
         classified.persistence_outcome = 'accepted',
         classified.status,
         classified.version,
         classified.execution_attempt_id,
         classified.attempt_status,
         classified.attempt_version,
         $3,
         $4,
         $5::timestamptz,
         $7,
         $13,
         $19,
         $20
       ) as transition
         on true
     ),
     effective as (
       select transitioned.*,
              case
                when transitioned.persistence_outcome <> 'accepted'
                  then transitioned.persistence_outcome
                when transitioned.transition_outcome = 'applied'
                  then 'accepted'
                when transitioned.transition_outcome in ('stale', 'not_found')
                  then 'stale_attempt'
                else 'invalid_transition'
              end as effective_outcome
       from transitioned
     ),
     updated as (
       select effective.id,
              effective.github_check_run_id,
              effective.repository_id,
              effective.pull_request_number,
              release_runs.completed_at
       from effective
       join release_runs on release_runs.id = effective.id
       where effective.effective_outcome = 'accepted'
     ),
     updated_attempt as (
       select effective.execution_attempt_id as id
       from effective
       where effective.effective_outcome = 'accepted'
         and effective.execution_attempt_id is not null
     ),
     completed_lease as (
     update runner_job_leases
     set status = 'completed',
         stage = 'reporting',
         heartbeat_at = greatest(runner_job_leases.heartbeat_at, $5::timestamptz),
         closed_at = coalesce(runner_job_leases.closed_at, $5::timestamptz),
         close_reason = coalesce(runner_job_leases.close_reason, 'Terminal result accepted.')
     from updated
     where $15::text is not null
       and $3 in ('completed', 'failed', 'timed_out')
       and runner_job_leases.id = $15
       and runner_job_leases.run_id = updated.id
       and runner_job_leases.execution_attempt_id = $2
       and runner_job_leases.status = 'active'
     returning runner_job_leases.id
   ),
     deleted_findings as (
       delete from findings
       using updated
       where findings.run_id = updated.id
       returning findings.run_id
     ),
     captured_artifacts as materialized (
       select artifact.id,
              artifact.run_id,
              artifact.kind,
              artifact.sha256,
              artifact.bytes,
              artifact.role,
              artifact.storage_path,
              updated.repository_id,
              repository.installation_id
       from artifacts as artifact
       join updated on updated.id = artifact.run_id
       join repositories as repository on repository.id = updated.repository_id
       where (
          $15::text is null
          or not exists (
            select 1
            from runner_artifact_upload_capabilities as verified_capability
            where verified_capability.artifact_id = artifact.id
              and verified_capability.run_id = artifact.run_id
              and verified_capability.execution_attempt_id = $2
              and verified_capability.lease_id = $15
              and verified_capability.status = 'uploaded'
          )
        )
        -- Signed manufacturing archives have independent verification and immutable audit references.
        -- They are never replaceable runner-reported artifacts.
        and not exists (
          select 1
          from signed_manufacturing_export_evidence as attested
          where attested.artifact_id = artifact.id
        )
     ),
     queued_artifact_deletions as (
       insert into artifact_deletion_jobs (
         artifact_id, installation_id, repository_id, release_run_id,
         storage_driver, storage_path, deletion_reason, artifact_kind,
         artifact_role, artifact_sha256, artifact_bytes, available_at, created_at
       )
       select captured_artifacts.id,
              captured_artifacts.installation_id,
              captured_artifacts.repository_id,
              captured_artifacts.run_id,
              $18,
              captured_artifacts.storage_path,
              'result_replaced',
              captured_artifacts.kind,
              captured_artifacts.role,
              captured_artifacts.sha256,
              captured_artifacts.bytes,
              $5::timestamptz,
              $5::timestamptz
       from captured_artifacts
       where not exists (
         select 1
         from jsonb_to_recordset($14::jsonb) as replacement(storage_path text)
         where replacement.storage_path = captured_artifacts.storage_path
       )
         and not exists (
           select 1
           from artifacts as retained_artifact
           where retained_artifact.storage_path = captured_artifacts.storage_path
             and retained_artifact.run_id <> captured_artifacts.run_id
         )
       returning artifact_id
     ),
     skipped_artifact_deletion_audit as (
       insert into audit_events (
         installation_id,
         event_type,
         actor_type,
         actor_id,
         subject_type,
         subject_id,
         repository_id,
         release_run_id,
         metadata
       )
       select captured_artifacts.installation_id,
              'artifact.object.deletion_skipped',
              'runner',
              $2,
              'artifact',
              captured_artifacts.id,
              captured_artifacts.repository_id,
              captured_artifacts.run_id,
              jsonb_build_object(
                'reason', 'storage_path_still_referenced',
                'resultDigest', $13,
                'executionAttemptId', $2,
                'bytes', captured_artifacts.bytes,
                'sha256', captured_artifacts.sha256,
                'itemType', captured_artifacts.kind,
                'scope', captured_artifacts.role
              )
       from captured_artifacts
       left join queued_artifact_deletions
         on queued_artifact_deletions.artifact_id = captured_artifacts.id
       where queued_artifact_deletions.artifact_id is null
       returning id
     ),
     deleted_artifacts as (
       delete from artifacts
       using captured_artifacts
       where artifacts.id = captured_artifacts.id
       returning artifacts.id
     ),
     artifact_deletion_audit as (
       insert into audit_events (
         installation_id,
         event_type,
         actor_type,
         actor_id,
         subject_type,
         subject_id,
         repository_id,
         release_run_id,
         metadata
       )
       select captured_artifacts.installation_id,
              'artifact.record.deleted',
              'runner',
              $2,
              'artifact',
              captured_artifacts.id,
              captured_artifacts.repository_id,
              captured_artifacts.run_id,
              jsonb_build_object(
                'reason', 'result_replaced',
                'resultDigest', $13,
                'executionAttemptId', $2,
                'bytes', captured_artifacts.bytes,
                'sha256', captured_artifacts.sha256,
                'itemType', captured_artifacts.kind,
                'scope', captured_artifacts.role
              )
       from captured_artifacts
       join deleted_artifacts on deleted_artifacts.id = captured_artifacts.id
       returning id
     ),
     cleared_children as (
       select (select count(*) from deleted_findings) as deleted_finding_count,
              (select count(*) from deleted_artifacts) as deleted_artifact_count,
              (select count(*) from queued_artifact_deletions) as queued_artifact_deletion_count,
              (select count(*) from skipped_artifact_deletion_audit) as skipped_artifact_deletion_count,
              (select count(*) from artifact_deletion_audit) as artifact_deletion_audit_count
     ),
     inserted_findings as (
       insert into findings (run_id, rule_id, severity, message, path, fingerprint)
       select updated.id,
              finding.rule_id,
              finding.severity,
              finding.message,
              finding.path,
              finding.fingerprint
       from updated
       cross join cleared_children
       cross join jsonb_to_recordset($6::jsonb) as finding(
         rule_id text,
         severity text,
         message text,
         path text,
         fingerprint text
       )
       returning id
     ),
     inserted_artifacts as (
       insert into artifacts (run_id, execution_attempt_id, content_type, kind, name, storage_path, sha256, bytes, role)
       select updated.id,
              $2,
              artifact.content_type,
              artifact.kind,
              artifact.name,
              artifact.storage_path,
              artifact.sha256,
              artifact.bytes,
              artifact.role
       from updated
       cross join cleared_children
       cross join jsonb_to_recordset($14::jsonb) as artifact(
         kind text,
         name text,
         storage_path text,
         sha256 text,
         bytes integer,
         role text,
         content_type text
       )
       where $15::text is null
       returning id
     ),
     upserted_result as (
       insert into release_run_results (
         run_id,
         execution_attempt_id,
         contract_version,
         status,
         conclusion,
         github_check_conclusion,
         decision,
         metrics,
         report_links,
         payload,
         result_digest,
         received_at
       )
       select updated.id,
              $2,
              $8,
              $3,
              $9,
              $16,
              $4,
              $10::jsonb,
              $11::jsonb,
              $12::jsonb,
              $13,
              $5::timestamptz
       from updated
       cross join cleared_children
       on conflict (run_id) do update
       set execution_attempt_id = excluded.execution_attempt_id,
           contract_version = excluded.contract_version,
           status = excluded.status,
           conclusion = excluded.conclusion,
           github_check_conclusion = excluded.github_check_conclusion,
           decision = excluded.decision,
           metrics = excluded.metrics,
           report_links = excluded.report_links,
           payload = excluded.payload,
           result_digest = excluded.result_digest,
           received_at = excluded.received_at,
           last_publication_attempt_at = null,
           github_check_published_at = null,
           github_comment_published_at = null,
           last_publication_error = null
       returning run_id
     ),
     persisted_audit as (
       insert into audit_events (
         installation_id,
         event_type,
         actor_type,
         actor_id,
         subject_type,
         subject_id,
         repository_id,
         release_run_id,
         metadata
       )
       select repositories.installation_id,
              'runner.result.persisted',
              'runner',
              $2,
              'release_run',
              updated.id,
              updated.repository_id,
              updated.id,
              jsonb_build_object(
                'contractVersion', $8,
                'status', $3,
                'conclusion', $9,
                'resultDigest', $13,
                'executionAttemptId', $2,
                'attemptUpdated', exists(select 1 from updated_attempt),
                'leaseCompleted', exists(select 1 from completed_lease),
                 'findingCount', (select count(*) from inserted_findings),
                'artifactCount', jsonb_array_length($14::jsonb),
                'artifactDeletionJobCount', (select count(*) from queued_artifact_deletions),
                'artifactDeletionSkippedCount', (select count(*) from skipped_artifact_deletion_audit),
                'metricCount', (select count(*) from jsonb_object_keys($10::jsonb)),
                'reportLinkCount', jsonb_array_length($11::jsonb)
              ) || $17::jsonb
       from updated
       join repositories on repositories.id = updated.repository_id
       join upserted_result on upserted_result.run_id = updated.id
       returning id
     )
     select effective.effective_outcome as persistence_outcome,
            effective.id,
            effective.github_check_run_id,
            effective.pull_request_number,
            effective.repository_id,
            (select release_runs.commit_sha from release_runs where release_runs.id = effective.id) as commit_sha,
            repositories.owner,
            repositories.name,
            repositories.installation_id,
            installations.github_installation_id,
            repositories.github_repo_id as github_repository_id,
            installations.plan_tier,
            effective.trust_mode,
            effective.safe_mode_reasons,
            coalesce(updated.completed_at, effective.completed_at) as completed_at,
            (select count(*) from inserted_findings) as inserted_finding_count,
            (select count(*) from inserted_artifacts) as inserted_artifact_count,
            (select count(*) from updated_attempt) as updated_attempt_count,
            (select count(*) from persisted_audit) as persisted_audit_count
     from effective
     left join updated on updated.id = effective.id
     join repositories on repositories.id = effective.repository_id
     join installations on installations.id = repositories.installation_id`,
    [
      runId,
      executionAttemptId ?? null,
      result.status,
      result.decision,
      completedAt,
      findingsJson,
      terminalDigest,
      result.version,
      result.conclusion,
      metricsJson,
      reportLinksJson,
      payloadJson,
      digest,
      artifactsJson,
      dependencies.verifiedLeaseId ?? null,
      githubCheckConclusion,
      decisionAuditMetadataJson,
      artifactStorageDriver(dependencies),
      result.toolVersions?.kicad ?? null,
      result.toolVersions?.boardReadyOps ?? null,
    ],
  );
  const row = rows(updateResult)[0];
  return { row, completedAt };
}

function persistenceOutcomeResponse(
  persistenceOutcome: string,
  runId: string,
  executionAttemptId: string | undefined,
): Response | undefined {
  switch (persistenceOutcome) {
    case "superseded":
      return Response.json(
        { ok: false, error: "release run was superseded by a newer commit", runId },
        { status: 409 },
      );
    case "stale_attempt":
      return Response.json(
        { ok: false, error: "execution attempt is no longer current", runId, executionAttemptId },
        { status: 409 },
      );
    case "artifact_integrity_mismatch":
      return Response.json(
        {
          ok: false,
          error: "runner artifact metadata does not match verified uploads",
          runId,
          executionAttemptId,
        },
        { status: 409 },
      );
    case "conflicting_terminal_result":
      return Response.json(
        { ok: false, error: "terminal result conflicts with the persisted result", runId, executionAttemptId },
        { status: 409 },
      );
    case "invalid_transition":
      return Response.json(
        { ok: false, error: "runner result is not valid for the current lifecycle state", runId, executionAttemptId },
        { status: 409 },
      );
    default:
      return undefined;
  }
}

type CheckRunPublicationResult = {
  updated: boolean;
  error?: string;
  configurationError: boolean;
};

async function completeResultCheckRun(input: {
  client: GitHubAppCheckRunClient | undefined;
  installationId: NumberLikeCell;
  repositoryOwner: string | undefined;
  repositoryName: string | undefined;
  githubCheckRunId: NumberLikeCell;
  trustSnapshot: PublicationTrustSnapshot | undefined;
  checkOutput: ReturnType<typeof buildReadinessCheckOutput> | undefined;
  result: ReleaseRunResult;
  runId: string;
  completedAt: string;
}): Promise<CheckRunPublicationResult> {
  if (!input.githubCheckRunId || !input.trustSnapshot || !input.checkOutput) {
    return { updated: false, configurationError: false };
  }
  if (!input.client?.completeCheckRun || !input.installationId || !input.repositoryOwner || !input.repositoryName) {
    return { updated: false, error: "GitHub check-run completion is not configured", configurationError: true };
  }
  try {
    await input.client.completeCheckRun({
      installationId: input.installationId,
      repositoryOwner: input.repositoryOwner,
      repositoryName: input.repositoryName,
      checkRunId: input.githubCheckRunId,
      runId: input.runId,
      conclusion: checkConclusion(input.result),
      title: input.checkOutput.title,
      summary: input.checkOutput.summary,
      completedAt: input.completedAt,
      annotations: findingsToCheckRunAnnotations(input.result.findings),
    });
    return { updated: true, configurationError: false };
  } catch (error) {
    return {
      updated: false,
      error: `GitHub check run: ${publicationErrorMessage(error)}`,
      configurationError: false,
    };
  }
}

async function createResultPullRequestComment(input: {
  client: GitHubAppCheckRunClient | undefined;
  installationId: number | string | undefined;
  repositoryOwner: string | undefined;
  repositoryName: string | undefined;
  pullRequestNumber: number | undefined;
  trustSnapshot: PublicationTrustSnapshot | undefined;
  publicationInput: (ReleaseRunResult & PublicationTrustSnapshot & { detailsUrl: string | undefined }) | undefined;
}): Promise<{ created: boolean; warning?: string }> {
  if (!input.pullRequestNumber || !input.trustSnapshot || !input.publicationInput) return { created: false };
  if (
    !input.client?.createPullRequestComment ||
    !input.installationId ||
    !input.repositoryOwner ||
    !input.repositoryName
  ) {
    return { created: false, warning: "GitHub pull-request comment publication is not configured" };
  }
  try {
    await input.client.createPullRequestComment({
      installationId: input.installationId,
      repositoryOwner: input.repositoryOwner,
      repositoryName: input.repositoryName,
      pullRequestNumber: input.pullRequestNumber,
      body: buildReadinessPrComment(input.publicationInput),
    });
    return { created: true };
  } catch (error) {
    return { created: false, warning: `GitHub pull request comment: ${publicationErrorMessage(error)}` };
  }
}

function workflowUpdateNotice(ran: string | undefined, detailsUrl: string | undefined, fullName: string | undefined) {
  if (!ran || !detailsUrl || !fullName || !isOutdatedWorkflowVersion(ran)) return undefined;
  const url = new URL("/setup", detailsUrl);
  url.searchParams.set("repository", fullName);
  url.searchParams.set("update", "workflow");
  return { ran, current: currentWorkflowVersion, url: url.toString() };
}

async function publishTerminalResult(
  executor: ResultQueryExecutor,
  dependencies: ResultRouteDependencies,
  input: ParsedResultRequest,
  row: QueryRow,
  completedAt: string,
): Promise<ResultPublicationState> {
  if (!terminalStatus(input.result.status)) {
    return { checkRunUpdated: false, pullRequestCommentCreated: false, publicationWarnings: [] };
  }

  const publicationCompletedAt = stringCell(row, "completed_at") ?? completedAt;
  const githubCheckRunId = numberLikeCell(row, "github_check_run_id");
  const checkRunClient = dependencies.checkRunClient();
  const installationId = numberLikeCell(row, "github_installation_id");
  const repositoryOwner = stringCell(row, "owner");
  const repositoryName = stringCell(row, "name");
  const trustSnapshot = publicationTrustSnapshot(row);
  const detailsUrl = dependencies.detailsUrl(input.runId);
  const workflowUpdate = workflowUpdateNotice(
    input.result.toolVersions?.boardReadyOps,
    detailsUrl,
    repositoryOwner && repositoryName ? `${repositoryOwner}/${repositoryName}` : undefined,
  );
  const publicationInput = trustSnapshot
    ? { ...input.result, ...trustSnapshot, detailsUrl, workflowUpdate }
    : undefined;
  const checkOutput = publicationInput ? buildReadinessCheckOutput(publicationInput) : undefined;
  const blockingPublicationErrors: string[] = [];
  const publicationWarnings: string[] = [];
  let publicationConfigurationError = false;
  if (!trustSnapshot) {
    blockingPublicationErrors.push("Release-run trust snapshot is invalid");
    publicationConfigurationError = true;
  }

  const checkRun = await completeResultCheckRun({
    client: checkRunClient,
    installationId,
    repositoryOwner,
    repositoryName,
    githubCheckRunId,
    trustSnapshot,
    checkOutput,
    result: input.result,
    runId: input.runId,
    completedAt: publicationCompletedAt,
  });
  if (checkRun.error) blockingPublicationErrors.push(checkRun.error);
  publicationConfigurationError ||= checkRun.configurationError;

  const comment = await createResultPullRequestComment({
    client: checkRunClient,
    installationId,
    repositoryOwner,
    repositoryName,
    pullRequestNumber: numberCell(row, "pull_request_number"),
    trustSnapshot,
    publicationInput,
  });
  if (comment.warning) publicationWarnings.push(comment.warning);

  await recordPublicationState(executor, {
    runId: input.runId,
    completedAt: publicationCompletedAt,
    checkRunUpdated: checkRun.updated,
    pullRequestCommentCreated: comment.created,
    errors: [...blockingPublicationErrors, ...publicationWarnings],
  });
  // Count first value only after GitHub acknowledges the completed native Check Run
  // and the publication state has been persisted, not when a runner merely uploads.
  if (checkRun.updated) {
    await recordFirstUsefulFinding(executor, dependencies, input, row);
  }
  if (blockingPublicationErrors.length > 0) {
    return {
      checkRunUpdated: checkRun.updated,
      pullRequestCommentCreated: comment.created,
      publicationWarnings,
      response: Response.json(
        {
          ok: false,
          persisted: true,
          error: "runner result was persisted but GitHub publication is incomplete",
          publicationErrors: blockingPublicationErrors,
          publicationWarnings,
          runId: input.runId,
          executionAttemptId: input.executionAttemptId,
          checkRunUpdated: checkRun.updated,
          pullRequestCommentCreated: comment.created,
        },
        { status: publicationConfigurationError ? 503 : 502 },
      ),
    };
  }
  return {
    checkRunUpdated: checkRun.updated,
    pullRequestCommentCreated: comment.created,
    publicationWarnings,
  };
}

/**
 * Tells the installation's notification channels what this run decided.
 *
 * Never allowed to fail the request: the run is persisted and the Check Run is authoritative, so
 * a notification that could not be queued is a missed message rather than a lost result.
 */
async function announceRunOutcome(
  executor: ResultQueryExecutor,
  dependencies: ResultRouteDependencies,
  value: ParsedResultRequest,
  row: QueryRow,
  persistenceOutcome: string,
): Promise<void> {
  // A replay is the same news a second time; the dedupe key would absorb it, but not asking is
  // cheaper than asking and being refused.
  if (persistenceOutcome === "replayed") return;

  const installationId = stringCell(row, "installation_id");
  const owner = stringCell(row, "owner");
  const name = stringCell(row, "name");
  if (!installationId || !owner || !name) return;

  const pullRequestNumber = numberCell(row, "pull_request_number");
  // The same link the Check Run's "Details" button points at, so a notification and the check
  // never disagree about where the answer lives.
  const runUrl = dependencies.detailsUrl(value.runId);
  const event = runOutcomeEvent({
    runId: value.runId,
    installationId,
    repositoryFullName: `${owner}/${name}`,
    ...(pullRequestNumber === undefined ? {} : { pullRequestNumber }),
    ...(stringCell(row, "commit_sha") ? { commitSha: stringCell(row, "commit_sha") } : {}),
    decision: value.result.decision ?? undefined,
    status: value.result.status,
    findings: value.result.findings,
    ...(runUrl ? { runUrl } : {}),
    occurredAt: dependencies.now().toISOString(),
  });
  if (!event) return;

  try {
    const { createSqlNotificationStore } = await import("@boardreadyops/db/notification-store");
    await createSqlNotificationStore(executor).enqueueEvent(event);
  } catch {
    // Intentionally silent: see the doc comment. The run itself already succeeded.
  }
}

export async function handleResultRequest(
  request: Request,
  dependencies: ResultRouteDependencies = defaultResultRouteDependencies,
): Promise<Response> {
  const requestRead = await readResultRequest(request, dependencies);
  if ("response" in requestRead) return requestRead.response;

  const executor = dependencies.queryExecutor();
  if (!executor) return Response.json({ ok: false, error: "database is not configured" }, { status: 503 });

  // Authentication and replay identity bind to the original validated request.
  // Only the retained/published metadata is projected; never re-hash the projection.
  const digest = resultDigest(requestRead.value.result);
  const hostedInput = {
    ...requestRead.value,
    result: {
      ...requestRead.value.result,
      findings: requestRead.value.result.findings.map(minimizeHostedFinding),
      ...(requestRead.value.result.hardwareImpact
        ? {
            hardwareImpact: {
              ...requestRead.value.result.hardwareImpact,
              evidence: requestRead.value.result.hardwareImpact.evidence.map(cloudFindingEvidenceMetadata),
            },
          }
        : {}),
    },
  };
  const persisted = await persistRunnerResult(executor, dependencies, hostedInput, digest);
  if (!persisted.row) return Response.json({ ok: false, error: "release run not found" }, { status: 404 });

  const persistenceOutcome = stringCell(persisted.row, "persistence_outcome") ?? "accepted";
  const rejection = persistenceOutcomeResponse(
    persistenceOutcome,
    requestRead.value.runId,
    requestRead.value.executionAttemptId,
  );
  if (rejection) return rejection;

  // Enqueued on the same executor that just persisted the run: one cheap INSERT, and the
  // delivery itself is drained asynchronously by the worker, so a rate-limited Slack workspace
  // can never slow down or fail a runner's result submission.
  await announceRunOutcome(executor, dependencies, hostedInput, persisted.row, persistenceOutcome);

  const snapshotWarning = await recordBoardBomSnapshots(executor, dependencies, requestRead.value, persisted.row);
  const firmwareWarning = await recordFirmwareSnapshot(executor, dependencies, requestRead.value, persisted.row);

  const publication = await publishTerminalResult(
    executor,
    dependencies,
    hostedInput,
    persisted.row,
    persisted.completedAt,
  );
  if (publication.response) return publication.response;

  if (snapshotWarning) publication.publicationWarnings.push(snapshotWarning);
  if (firmwareWarning) publication.publicationWarnings.push(firmwareWarning);

  const responseStatus = persistenceOutcome === "replayed" ? "replayed" : "accepted";
  return Response.json(
    {
      ok: true,
      status: responseStatus,
      runId: requestRead.value.runId,
      executionAttemptId: requestRead.value.executionAttemptId,
      checkRunUpdated: publication.checkRunUpdated,
      pullRequestCommentCreated: publication.pullRequestCommentCreated,
      ...(publication.publicationWarnings.length === 0 ? {} : { publicationWarnings: publication.publicationWarnings }),
      result: requestRead.value.result,
    },
    { status: responseStatus === "replayed" ? 200 : 202 },
  );
}

export async function POST(request: Request): Promise<Response> {
  return await handleResultRequest(request);
}
