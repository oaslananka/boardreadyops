import type { SqlQueryExecutor } from "./lifecycle-store.js";

/**
 * Reads and writes behind the operator's admin page. Every read here crosses tenants, so callers
 * must have established that the viewer operates this deployment before using anything but
 * `recordSignIn` and `isBlocked`.
 */

export type PlatformUser = {
  githubUserId: number;
  login: string;
  installations: number;
  signInCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  blockedAt?: string;
  blockedReason?: string;
};

export type PlatformAccount = {
  login: string;
  type: string;
  repositories: number;
  runs: number;
  installedAt: string;
  lastRunAt?: string;
  suspended: boolean;
};

export type PlatformRun = {
  id: string;
  repository: string;
  status: string;
  decision?: string;
  /** A signed result was accepted; without one a stored decision proves nothing. */
  resultRecorded?: boolean;
  startedAt: string;
};

export type PlatformUserTotals = {
  users: number;
  usersActive30Days: number;
  blockedUsers: number;
};

export type PlatformTotals = {
  accounts: number;
  repositories: number;
  runs: number;
  runs30Days: number;
};

type Row = Record<string, unknown>;

/** A text column as the driver returns it; anything else reads as empty. */
function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export class PlatformAdminStore {
  constructor(private readonly db: SqlQueryExecutor) {}

  async recordSignIn(user: { githubUserId: number; login: string; installationIds: readonly number[] }): Promise<void> {
    await this.db.query(
      `insert into platform_users (github_user_id, login, installation_ids, sign_in_count)
       values ($1, $2, $3, 1)
       on conflict (github_user_id) do update
         set login = excluded.login,
             installation_ids = excluded.installation_ids,
             last_seen_at = now(),
             sign_in_count = platform_users.sign_in_count + 1`,
      [user.githubUserId, user.login, user.installationIds],
    );
  }

  async isBlocked(githubUserId: number): Promise<boolean> {
    const rows = await this.rows(`select blocked_at from platform_users where github_user_id = $1`, [githubUserId]);
    return rows.some((row) => Boolean(row.blocked_at));
  }

  /** Blocks a known user and revokes the API tokens issued under their login. */
  async block(githubUserId: number, reason: string): Promise<boolean> {
    const rows = await this.rows(
      `with blocked as (
         update platform_users set blocked_at = now(), blocked_reason = $2
          where github_user_id = $1
          returning login
       ), revoked as (
         update api_tokens set revoked_at = now()
          where revoked_at is null and created_by in (select login from blocked)
       )
       select login from blocked`,
      [githubUserId, reason === "" ? null : reason],
    );
    return rows.length > 0;
  }

  async unblock(githubUserId: number): Promise<boolean> {
    const rows = await this.rows(
      `update platform_users set blocked_at = null, blocked_reason = null
        where github_user_id = $1
        returning login`,
      [githubUserId],
    );
    return rows.length > 0;
  }

  async userTotals(): Promise<PlatformUserTotals> {
    const row = await this.first(
      `select
         (select count(*) from platform_users) as users,
         (select count(*) from platform_users where last_seen_at > now() - interval '30 days') as users_active,
         (select count(*) from platform_users where blocked_at is not null) as blocked`,
      [],
    );
    return { users: count(row.users), usersActive30Days: count(row.users_active), blockedUsers: count(row.blocked) };
  }

  async totals(): Promise<PlatformTotals> {
    const row = await this.first(
      `select
         (select count(*) from installations where suspended_at is null) as accounts,
         (select count(*) from repositories where disabled_at is null) as repositories,
         (select count(*) from release_runs) as runs,
         (select count(*) from release_runs where started_at > now() - interval '30 days') as runs_recent`,
      [],
    );
    return {
      accounts: count(row.accounts),
      repositories: count(row.repositories),
      runs: count(row.runs),
      runs30Days: count(row.runs_recent),
    };
  }

  async users(limit = 200): Promise<PlatformUser[]> {
    const rows = await this.rows(
      `select github_user_id, login, cardinality(installation_ids) as installations, sign_in_count,
              first_seen_at, last_seen_at, blocked_at, blocked_reason
         from platform_users
        order by last_seen_at desc
        limit $1`,
      [limit],
    );
    return rows.map((row) => ({
      githubUserId: count(row.github_user_id),
      login: String(row.login),
      installations: count(row.installations),
      signInCount: count(row.sign_in_count),
      firstSeenAt: time(row.first_seen_at),
      lastSeenAt: time(row.last_seen_at),
      ...(row.blocked_at ? { blockedAt: time(row.blocked_at) } : {}),
      ...(row.blocked_reason ? { blockedReason: text(row.blocked_reason) } : {}),
    }));
  }

  async accounts(limit = 200): Promise<PlatformAccount[]> {
    const rows = await this.rows(
      `select installations.account_login, installations.account_type, installations.created_at,
              installations.suspended_at,
              count(distinct repositories.id) filter (where repositories.disabled_at is null) as repositories,
              count(release_runs.id) as runs,
              max(release_runs.started_at) as last_run_at
         from installations
         left join repositories on repositories.installation_id = installations.id
         left join release_runs on release_runs.repository_id = repositories.id
        group by installations.id
        order by max(release_runs.started_at) desc nulls last, installations.created_at desc
        limit $1`,
      [limit],
    );
    return rows.map((row) => ({
      login: String(row.account_login),
      type: String(row.account_type),
      repositories: count(row.repositories),
      runs: count(row.runs),
      installedAt: time(row.created_at),
      suspended: Boolean(row.suspended_at),
      ...(row.last_run_at ? { lastRunAt: time(row.last_run_at) } : {}),
    }));
  }

  async recentRuns(limit = 25): Promise<PlatformRun[]> {
    const rows = await this.rows(
      `select release_runs.id, repositories.owner, repositories.name, release_runs.status,
              release_runs.decision, release_runs.started_at,
              release_run_results.contract_version as result_contract_version
         from release_runs
         join repositories on repositories.id = release_runs.repository_id
         left join release_run_results on release_run_results.run_id = release_runs.id
        order by release_runs.started_at desc
        limit $1`,
      [limit],
    );
    return rows.map((row) => ({
      id: String(row.id),
      repository: `${String(row.owner)}/${String(row.name)}`,
      status: String(row.status),
      startedAt: time(row.started_at),
      ...(row.decision ? { decision: text(row.decision) } : {}),
      ...(row.result_contract_version ? { resultRecorded: true } : {}),
    }));
  }

  private async first(sql: string, params: unknown[]): Promise<Row> {
    return (await this.rows(sql, params)).at(0) ?? {};
  }

  private async rows(sql: string, params: unknown[]): Promise<Row[]> {
    const result = await this.db.query(sql, params);
    return (result as { rows?: Row[] }).rows ?? [];
  }
}

/** node-postgres returns bigint and count(*) as strings. */
function count(value: unknown): number {
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : 0;
}

function time(value: unknown): string {
  return new Date(value as string | Date).toISOString();
}
