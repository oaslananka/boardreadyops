import { displayedRunnerDecisionSql } from "@boardreadyops/db/runner-result-trust";
import { resolveLiveInstallationRepositoryIds } from "./live-installation-repositories.js";
import { notCancelledSubscription } from "./tenant-scope.js";
import type { UserSession } from "./user-session.js";

/**
 * The repositories a signed-in viewer can see, and the state of each.
 *
 * Until this existed a customer had nowhere to go after installing: runs were reachable only
 * when GitHub handed them the link from a Check Run, and nothing listed what BoardReadyOps was
 * watching. This is the entry point that makes the product browsable.
 *
 * Every query is scoped by the session's installation ids rather than by anything in the
 * request, so a repository the viewer cannot administer is not merely hidden from the page —
 * it is never selected.
 */

export type RepositorySummary = {
  id: string;
  /** Internal installation id; what every control-plane store and route is keyed by. */
  installationId: string;
  /** GitHub's installation id; what an installation access token and its grants are minted from. */
  githubInstallationId: number;
  accountLogin: string;
  owner: string;
  name: string;
  private: boolean;
  latestRunId: string | undefined;
  latestRunStatus: string | undefined;
  latestRunDecision: string | undefined;
  latestRunAt: string | undefined;
  /** Findings on the newest run only; older runs describe commits nobody is shipping. */
  openFindings: number;
  watchedBoards: number;
  openSupplyFindings: number;
  /** Latest persisted repository setup revision, if onboarding has started. */
  setupRevision?: number;
  setupPreset?: string;
  setupWorkflowStatus?: string;
  setupConfigStatus?: string;
  setupObservedSha?: string;
  setupProbeId?: string;
  setupProbeStatus?: string;
  setupProbeWorkflowRunId?: string;
  setupProbeExpiresAt?: string;
};

export type RepositoryGroup = {
  accountLogin: string;
  repositories: RepositorySummary[];
};

export type DashboardRepositorySummary = {
  repositories: number;
  repositoriesWithOpenFindings: number;
  supplyAlerts: number;
  repositoriesWithoutRuns: number;
  watchedBoards: number;
};

export function summarizeViewerRepositories(groups: readonly RepositoryGroup[]): DashboardRepositorySummary {
  const repositories = groups.flatMap((group) => group.repositories);
  return {
    repositories: repositories.length,
    repositoriesWithOpenFindings: repositories.filter((repository) => repository.openFindings > 0).length,
    supplyAlerts: repositories.reduce((sum, repository) => sum + repository.openSupplyFindings, 0),
    repositoriesWithoutRuns: repositories.filter((repository) => !repository.latestRunId).length,
    watchedBoards: repositories.reduce((sum, repository) => sum + repository.watchedBoards, 0),
  };
}

export type ViewerDesignEvidence = {
  runId: string;
  repositoryId: string;
  repository: string;
  hasPcb: boolean;
  hasSchematic: boolean;
  /** Native source-backed views only; legacy summary diagrams remain text-only. */
  hasNativePcb?: boolean;
  hasNativeSchematic?: boolean;
};

/**
 * Select actual published design evidence from a run the session could already
 * see on Dashboard. Fetch ONLY booleans (including native artwork availability), never SVG content or finding anchors:
 * those belong on the separately authorized run-design route.
 */
export async function loadViewerDesignEvidence(
  session: UserSession | undefined,
  groups: readonly RepositoryGroup[],
  environment: Readonly<Record<string, string | undefined>> = process.env,
): Promise<ViewerDesignEvidence | undefined> {
  if (!session?.installationIds?.length || !environment.DATABASE_URL) return undefined;
  const candidates = groups
    .flatMap((group) => group.repositories)
    .filter((repository) => Boolean(repository.latestRunId));
  if (!candidates.length) return undefined;
  const { createPgQueryExecutor } = await import("@boardreadyops/db/pg-executor");
  const executor = createPgQueryExecutor({ connectionString: environment.DATABASE_URL, max: 1 });
  try {
    // Zip exact (run, repo) pairs; do not permit a run ID from one repo to be
    // combined with a different repository ID in a multi-installation viewer.
    const result = await executor.query(
      `select release_runs.id as run_id,
              release_runs.repository_id,
              bool_or(s.kind = 'pcb_layer') as has_pcb,
              bool_or(s.kind = 'schematic') as has_schematic,
              bool_or(s.kind = 'pcb_layer' and left(s.name, 13) = 'kicad_native_' and s.format = 'svg') as has_native_pcb,
              bool_or(s.kind = 'schematic' and left(s.name, 13) = 'kicad_native_' and s.format = 'svg') as has_native_schematic
         from unnest($1::text[], $2::text[]) as candidate(run_id, repository_id)
         join release_runs on release_runs.id = candidate.run_id
                          and release_runs.repository_id = candidate.repository_id
         join repositories on repositories.id = release_runs.repository_id
         join installations on installations.id = repositories.installation_id
         join run_snapshots as s on s.run_id = release_runs.id
        where installations.github_installation_id = any($3::bigint[])
          and installations.suspended_at is null
          and repositories.disabled_at is null
          and ${notCancelledSubscription}
          and s.kind in ('pcb_layer', 'schematic')
          and left(s.name, 13) = 'kicad_native_'
        group by release_runs.id, release_runs.repository_id
        order by max(release_runs.started_at) desc, release_runs.id desc
        limit 1`,
      [candidates.map((item) => item.latestRunId), candidates.map((item) => item.id), session.installationIds],
    );
    const row = ((result as { rows?: readonly Record<string, unknown>[] }).rows ?? [])[0];
    if (!row) return undefined;
    const runId = text(row, "run_id");
    const repositoryId = text(row, "repository_id");
    const matching = candidates.find((candidate) => candidate.id === repositoryId && candidate.latestRunId === runId);
    if (!matching || !runId || !repositoryId) return undefined;
    if (row.has_pcb !== true && row.has_schematic !== true) return undefined;
    return {
      runId,
      repositoryId,
      repository: `${matching.owner}/${matching.name}`,
      hasPcb: row.has_pcb === true,
      hasSchematic: row.has_schematic === true,
      ...(row.has_native_pcb === true ? { hasNativePcb: true } : {}),
      ...(row.has_native_schematic === true ? { hasNativeSchematic: true } : {}),
    };
  } finally {
    await executor.close();
  }
}

function text(row: Record<string, unknown>, name: string): string | undefined {
  const value = row[name];
  if (typeof value === "string") return value;
  if (value instanceof Date) return value.toISOString();
  return undefined;
}

function count(row: Record<string, unknown>, name: string): number {
  const value = row[name];
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function integer(row: Record<string, unknown>, name: string): number | undefined {
  const value = row[name];
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : undefined;
}

const repositorySummaryQuery = `
  with visible as (
    select repositories.id,
           repositories.github_repo_id,
           repositories.owner,
           repositories.name,
           repositories.private,
           repositories.installation_id,
           installations.account_login,
           installations.github_installation_id,
           setup.revision as setup_revision,
           setup.preset as setup_preset,
           setup.workflow_status as setup_workflow_status,
           setup.config_status as setup_config_status,
           setup.observed_sha as setup_observed_sha,
           setup_probe.id as setup_probe_id,
           setup_probe.status as setup_probe_status,
           setup_probe.workflow_run_id as setup_probe_workflow_run_id,
           setup_probe.expires_at as setup_probe_expires_at
      from repositories
      join installations on installations.id = repositories.installation_id
      left join repository_setup_revisions as setup
        on setup.id = repositories.current_setup_revision_id
      left join lateral (
        select probe.id,
               probe.status,
               probe.workflow_run_id,
               probe.expires_at
          from repository_setup_probes as probe
         where probe.installation_id = repositories.installation_id
           and probe.repository_id = repositories.id
           and (
             probe.setup_revision_id = repositories.current_setup_revision_id
             or (
               probe.status = 'completed'
               and probe.result_revision_id = repositories.current_setup_revision_id
             )
           )
         order by probe.created_at desc, probe.id desc
         limit 1
      ) as setup_probe on true
     where installations.github_installation_id = any($1::bigint[])
       and repositories.github_repo_id = any($2::bigint[])
       and repositories.disabled_at is null
       and installations.suspended_at is null
       and ${notCancelledSubscription}
  ),
  latest as (
    select distinct on (release_runs.repository_id)
           release_runs.repository_id,
           release_runs.id as run_id,
           release_runs.status,
           ${displayedRunnerDecisionSql("release_runs")} as decision,
           release_runs.started_at
      from release_runs
      join visible on visible.id = release_runs.repository_id
     order by release_runs.repository_id, release_runs.started_at desc, release_runs.id desc
  )
  select visible.id,
         visible.github_repo_id,
         visible.owner,
         visible.name,
         visible.private,
         visible.installation_id,
         visible.github_installation_id,
         coalesce(nullif(visible.account_login, ''), visible.owner) as account_login,
         latest.run_id,
         latest.status,
         latest.decision,
         latest.started_at,
         visible.setup_revision,
         visible.setup_preset,
         visible.setup_workflow_status,
         visible.setup_config_status,
         visible.setup_observed_sha,
         visible.setup_probe_id,
         visible.setup_probe_status,
         visible.setup_probe_workflow_run_id,
         visible.setup_probe_expires_at,
         -- Waived findings are a decision someone already made; counting them would keep
         -- showing work that is closed.
         (select count(*) from findings
           where findings.run_id = latest.run_id and findings.waived_at is null)::int as open_findings,
         (select count(*) from boards
            join board_supply_watch on board_supply_watch.board_id = boards.id
           where boards.repository_id = visible.id and boards.archived_at is null)::int as watched_boards,
         (select count(*) from board_supply_findings
            join boards on boards.id = board_supply_findings.board_id
           where boards.repository_id = visible.id
             and board_supply_findings.resolved_at is null)::int as open_supply_findings
    from visible
    left join latest on latest.repository_id = visible.id
   order by account_login, visible.owner, visible.name`;

/**
 * Groups the viewer's repositories by the account that owns them.
 *
 * Grouped rather than nested behind an installation picker: most customers have one
 * installation and should not click through a list of one, while somebody with a personal and
 * an organisation account still sees which is which.
 */
export async function loadViewerRepositoryResult(
  session: UserSession | undefined,
  environment: Readonly<Record<string, string | undefined>> = process.env,
): Promise<{ state: "ok" | "access-unavailable"; groups: RepositoryGroup[] }> {
  if (!session || session.installationIds.length === 0) return { state: "ok", groups: [] };
  const connectionString = environment.DATABASE_URL;
  if (!connectionString) return { state: "ok", groups: [] };

  const verifiedRepoIds = await resolveLiveInstallationRepositoryIds(session.installationIds, environment);
  if (verifiedRepoIds === null) return { state: "access-unavailable", groups: [] };
  if (verifiedRepoIds.length === 0) return { state: "ok", groups: [] };
  const allowed = new Set(verifiedRepoIds);

  const { createPgQueryExecutor } = await import("@boardreadyops/db/pg-executor");
  const executor = createPgQueryExecutor({ connectionString, max: 1 });
  try {
    const result = await executor.query(repositorySummaryQuery, [session.installationIds, verifiedRepoIds]);
    const rows = (result as { rows?: readonly Record<string, unknown>[] }).rows ?? [];

    const groups = new Map<string, RepositoryGroup>();
    for (const row of rows) {
      const id = text(row, "id");
      const owner = text(row, "owner");
      const name = text(row, "name");
      const installationId = text(row, "installation_id");
      const githubRepoId = integer(row, "github_repo_id");
      if (!id || !owner || !name || !installationId || githubRepoId === undefined || !allowed.has(githubRepoId))
        continue;
      const accountLogin = text(row, "account_login") ?? owner;
      const setupRevision = integer(row, "setup_revision");
      const setupPreset = text(row, "setup_preset");
      const setupWorkflowStatus = text(row, "setup_workflow_status");
      const setupConfigStatus = text(row, "setup_config_status");
      const setupObservedSha = text(row, "setup_observed_sha");
      const setupProbeId = text(row, "setup_probe_id");
      const setupProbeStatus = text(row, "setup_probe_status");
      const setupProbeWorkflowRunId = text(row, "setup_probe_workflow_run_id");
      const setupProbeExpiresAt = text(row, "setup_probe_expires_at");

      const summary: RepositorySummary = {
        id,
        installationId,
        // node-postgres decodes bigint as a string to avoid precision loss.
        githubInstallationId: count(row, "github_installation_id"),
        accountLogin,
        owner,
        name,
        private: row.private === true,
        latestRunId: text(row, "run_id"),
        latestRunStatus: text(row, "status"),
        latestRunDecision: text(row, "decision"),
        latestRunAt: text(row, "started_at"),
        openFindings: count(row, "open_findings"),
        watchedBoards: count(row, "watched_boards"),
        openSupplyFindings: count(row, "open_supply_findings"),
        ...(setupRevision === undefined ? {} : { setupRevision }),
        ...(setupPreset ? { setupPreset } : {}),
        ...(setupWorkflowStatus ? { setupWorkflowStatus } : {}),
        ...(setupConfigStatus ? { setupConfigStatus } : {}),
        ...(setupObservedSha ? { setupObservedSha } : {}),
        ...(setupProbeId ? { setupProbeId } : {}),
        ...(setupProbeStatus ? { setupProbeStatus } : {}),
        ...(setupProbeWorkflowRunId ? { setupProbeWorkflowRunId } : {}),
        ...(setupProbeExpiresAt ? { setupProbeExpiresAt } : {}),
      };

      const group = groups.get(accountLogin) ?? { accountLogin, repositories: [] };
      group.repositories.push(summary);
      groups.set(accountLogin, group);
    }

    return { state: "ok", groups: [...groups.values()] };
  } finally {
    await executor.close();
  }
}

/** Compatibility adapter for callers that only render authorized repository rows. */
export async function loadViewerRepositories(
  session: UserSession | undefined,
  environment: Readonly<Record<string, string | undefined>> = process.env,
): Promise<RepositoryGroup[]> {
  return (await loadViewerRepositoryResult(session, environment)).groups;
}

type RepositoryRun = {
  id: string;
  status: string;
  decision: string | undefined;
  commitSha: string;
  ref: string;
  pullRequestNumber: number | undefined;
  startedAt: string | undefined;
  findingCount: number;
};

type RecordedBoardEvidence = {
  id: string;
  projectPath: string;
  displayName: string;
  archived: boolean;
  /** Latest persisted BOM snapshot for this board, not evidence of release approval. */
  latestBom?: {
    commitSha: string;
    /** Independently recorded source SHA of the Run that owns this snapshot. */
    runCommitSha: string;
    runId: string;
    componentCount: number;
    capturedAt: string;
  };
};

export type RepositoryDetail = {
  repository: RepositorySummary;
  runs: RepositoryRun[];
  boards: RecordedBoardEvidence[];
  supplyFindings: {
    id: string;
    boardPath: string;
    mpn: string;
    manufacturer: string | undefined;
    reference: string | undefined;
    status: string;
    severity: string;
    source: string | undefined;
    detectedAt: string | undefined;
    acknowledgedAt: string | undefined;
    acknowledgedBy: string | undefined;
    suppressionReason: string | undefined;
    suppressedBy: string | undefined;
    suppressedUntil: string | undefined;
  }[];
};

const runHistoryLimit = 20;

/**
 * One repository's recent runs and open supply findings.
 *
 * Returns undefined when the repository is not among the viewer's, which is the same answer a
 * caller gets for a repository that does not exist. A viewer cannot tell the two apart, so the
 * page cannot be used to probe for repositories.
 */
export async function loadRepositoryDetail(
  repositoryId: string,
  session: UserSession | undefined,
  environment: Readonly<Record<string, string | undefined>> = process.env,
): Promise<RepositoryDetail | undefined> {
  if (!session || session.installationIds.length === 0) return undefined;
  const connectionString = environment.DATABASE_URL;
  if (!connectionString) return undefined;

  const groups = await loadViewerRepositories(session, environment);
  const repository = groups.flatMap((group) => group.repositories).find((entry) => entry.id === repositoryId);
  if (!repository) return undefined;

  const { createPgQueryExecutor } = await import("@boardreadyops/db/pg-executor");
  const executor = createPgQueryExecutor({ connectionString, max: 1 });
  try {
    const runsResult = await executor.query(
      `select release_runs.id,
              release_runs.status,
              ${displayedRunnerDecisionSql("release_runs")} as decision,
              release_runs.commit_sha,
              release_runs.ref,
              release_runs.pull_request_number,
              release_runs.started_at,
              (select count(*) from findings
                where findings.run_id = release_runs.id and findings.waived_at is null)::int as finding_count
         from release_runs
        where release_runs.repository_id = $1
        order by release_runs.started_at desc, release_runs.id desc
        limit $2`,
      [repositoryId, runHistoryLimit],
    );

    const supplyResult = await executor.query(
      `select board_supply_findings.id,
              boards.project_path,
              board_supply_findings.mpn,
              board_supply_findings.manufacturer,
              board_supply_findings.reference,
              board_supply_findings.status,
              board_supply_findings.severity,
              board_supply_findings.observation_source,
              board_supply_findings.detected_at,
              board_supply_findings.acknowledged_at,
              board_supply_findings.acknowledged_by,
              suppression.reason as suppression_reason,
              suppression.created_by as suppressed_by,
              suppression.expires_at as suppressed_until
         from board_supply_findings
         join boards on boards.id = board_supply_findings.board_id
         left join lateral (
           select current.reason, current.created_by, current.expires_at
             from supply_finding_suppressions as current
            where current.finding_id = board_supply_findings.id
              and current.cleared_at is null
              and current.expires_at > now()
            order by current.created_at desc, current.id desc
            limit 1
         ) as suppression on true
        where boards.repository_id = $1 and board_supply_findings.resolved_at is null
        order by board_supply_findings.detected_at desc
        limit 100`,
      [repositoryId],
    );

    // A board is identified by (repository_id, project_path), not by repository name.
    // The latest BOM evidence is selected only if its run belongs to this same repository.
    // The repository itself was authorized through loadViewerRepositories before these queries.
    const boardsResult = await executor.query(
      `select boards.id as board_id,
              boards.project_path,
              boards.display_name,
              boards.archived_at,
              latest.commit_sha as snapshot_commit_sha,
              latest.run_commit_sha as snapshot_run_commit_sha,
              latest.run_id as snapshot_run_id,
              latest.component_count as snapshot_component_count,
              latest.captured_at as snapshot_captured_at
         from boards
         left join lateral (
           select snapshot.commit_sha, release_runs.commit_sha as run_commit_sha,
                  snapshot.run_id, snapshot.component_count, snapshot.captured_at
             from board_bom_snapshots as snapshot
             join release_runs on release_runs.id = snapshot.run_id
                              and release_runs.repository_id = boards.repository_id
            where snapshot.board_id = boards.id
            order by snapshot.captured_at desc, snapshot.id desc
            limit 1
         ) as latest on true
        where boards.repository_id = $1
        order by boards.last_seen_at desc, boards.id desc
        limit 50`,
      [repositoryId],
    );

    const boardRows = (boardsResult as { rows?: readonly Record<string, unknown>[] }).rows ?? [];
    const runRows = (runsResult as { rows?: readonly Record<string, unknown>[] }).rows ?? [];
    const supplyRows = (supplyResult as { rows?: readonly Record<string, unknown>[] }).rows ?? [];

    return {
      repository,
      runs: runRows.flatMap((row): RepositoryRun[] => {
        const id = text(row, "id");
        if (!id) return [];
        const pullRequestNumber = row.pull_request_number;
        return [
          {
            id,
            status: text(row, "status") ?? "unknown",
            decision: text(row, "decision"),
            commitSha: text(row, "commit_sha") ?? "",
            ref: text(row, "ref") ?? "",
            pullRequestNumber: typeof pullRequestNumber === "number" ? pullRequestNumber : undefined,
            startedAt: text(row, "started_at"),
            findingCount: count(row, "finding_count"),
          },
        ];
      }),
      boards: boardRows.flatMap((row): RecordedBoardEvidence[] => {
        const id = text(row, "board_id");
        const projectPath = text(row, "project_path");
        if (!id || !projectPath) return [];
        const commitSha = text(row, "snapshot_commit_sha");
        const runId = text(row, "snapshot_run_id");
        const capturedAt = text(row, "snapshot_captured_at");
        const componentCount = row.snapshot_component_count;
        return [
          {
            id,
            projectPath,
            displayName: text(row, "display_name") ?? projectPath,
            archived: row.archived_at != null,
            ...(commitSha && runId && capturedAt && Number.isSafeInteger(componentCount) && Number(componentCount) >= 0
              ? {
                  latestBom: {
                    commitSha,
                    runCommitSha: text(row, "snapshot_run_commit_sha") ?? "",
                    runId,
                    capturedAt,
                    componentCount: Number(componentCount),
                  },
                }
              : {}),
          },
        ];
      }),
      supplyFindings: supplyRows.flatMap((row) => {
        const id = text(row, "id");
        const mpn = text(row, "mpn");
        if (!id || !mpn) return [];
        return [
          {
            id,
            boardPath: text(row, "project_path") ?? "",
            mpn,
            manufacturer: text(row, "manufacturer"),
            reference: text(row, "reference"),
            status: text(row, "status") ?? "unknown",
            severity: text(row, "severity") ?? "medium",
            source: text(row, "observation_source"),
            detectedAt: text(row, "detected_at"),
            acknowledgedAt: text(row, "acknowledged_at"),
            acknowledgedBy: text(row, "acknowledged_by"),
            suppressionReason: text(row, "suppression_reason"),
            suppressedBy: text(row, "suppressed_by"),
            suppressedUntil: text(row, "suppressed_until"),
          },
        ];
      }),
    };
  } finally {
    await executor.close();
  }
}

/** A bounded, strictly repository-scoped history of recorded BOM captures for one board. */
export type BoardBomCapture = {
  id: string;
  runId: string;
  snapshotCommitSha: string;
  runCommitSha: string;
  componentCount: number;
  capturedAt: string;
  runStatus: string;
  runDecision: string | undefined;
};

type RepositoryBoardHistory = {
  repository: RepositorySummary;
  board: { id: string; displayName: string; projectPath: string; archived: boolean };
  captures: readonly BoardBomCapture[];
  hasOlderCaptures: boolean;
};

const boardCapturePageSize = 20;

/**
 * A board id is a locator, not permission. Check session installation membership
 * against the repository before looking up board rows. A missing board or a board
 * in another tenant yields the same undefined result.
 */
export async function loadRepositoryBoardHistory(
  repositoryId: string,
  boardId: string,
  session: UserSession | undefined,
  environment: Readonly<Record<string, string | undefined>> = process.env,
): Promise<RepositoryBoardHistory | undefined> {
  const connectionString = environment.DATABASE_URL;
  if (!connectionString || !session?.installationIds.length) return undefined;

  const groups = await loadViewerRepositories(session, environment);
  const repository = groups.flatMap((group) => group.repositories).find((entry) => entry.id === repositoryId);
  if (!repository) return undefined;

  const { createPgQueryExecutor } = await import("@boardreadyops/db/pg-executor");
  const executor = createPgQueryExecutor({ connectionString, max: 1 });
  try {
    const result = await executor.query(
      `select boards.id as board_id, boards.display_name, boards.project_path, boards.archived_at,
              history.id as snapshot_id, history.run_id, history.snapshot_commit_sha, history.run_commit_sha,
              history.component_count, history.captured_at, history.run_status, history.run_decision
         from boards
         left join lateral (
           select snapshot.id, snapshot.run_id, snapshot.commit_sha as snapshot_commit_sha,
                  release_runs.commit_sha as run_commit_sha, snapshot.component_count,
                  snapshot.captured_at, release_runs.status as run_status, ${displayedRunnerDecisionSql("release_runs")} as run_decision
             from board_bom_snapshots as snapshot
             join release_runs on release_runs.id = snapshot.run_id
                              and release_runs.repository_id = boards.repository_id
            where snapshot.board_id = boards.id
            order by snapshot.captured_at desc, snapshot.id desc
            limit $3
         ) as history on true
        where boards.repository_id = $1 and boards.id = $2
        order by history.captured_at desc nulls last, history.id desc`,
      [repositoryId, boardId, boardCapturePageSize + 1],
    );
    const rows = (result as { rows?: readonly Record<string, unknown>[] }).rows ?? [];
    const first = rows[0];
    const persistedId = first ? text(first, "board_id") : undefined;
    const projectPath = first ? text(first, "project_path") : undefined;
    if (!first || !persistedId || !projectPath) return undefined;
    const captures = rows.flatMap((row): BoardBomCapture[] => {
      const id = text(row, "snapshot_id");
      const runId = text(row, "run_id");
      const snapshotCommitSha = text(row, "snapshot_commit_sha");
      const runCommitSha = text(row, "run_commit_sha");
      const capturedAt = text(row, "captured_at");
      const componentCount = row.component_count;
      if (
        !id ||
        !runId ||
        !snapshotCommitSha ||
        !runCommitSha ||
        !capturedAt ||
        !Number.isSafeInteger(componentCount) ||
        Number(componentCount) < 0
      )
        return [];
      return [
        {
          id,
          runId,
          snapshotCommitSha,
          runCommitSha,
          componentCount: Number(componentCount),
          capturedAt,
          runStatus: text(row, "run_status") ?? "unknown",
          runDecision: text(row, "run_decision"),
        },
      ];
    });
    return {
      repository,
      board: {
        id: persistedId,
        displayName: text(first, "display_name") ?? projectPath,
        projectPath,
        archived: first.archived_at != null,
      },
      captures: captures.slice(0, boardCapturePageSize),
      hasOlderCaptures: captures.length > boardCapturePageSize,
    };
  } finally {
    await executor.close();
  }
}
