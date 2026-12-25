import { describe, expect, it, vi } from "vitest";
import { PlatformAdminStore } from "../../../packages/db/src/platform-admin-store.js";

function store(...results: unknown[][]) {
  const query = vi.fn(async (_sql: string, _params?: unknown[]) => ({ rows: results.shift() ?? [] }));
  return { query, store: new PlatformAdminStore({ query } as never) };
}

describe("PlatformAdminStore", () => {
  it("counts a sign-in without touching the block", async () => {
    const fake = store();
    await fake.store.recordSignIn({ githubUserId: 7, login: "a", installationIds: [1, 2] });
    const [sql, params] = fake.query.mock.calls[0] ?? [];
    expect(params).toEqual([7, "a", [1, 2]]);
    expect(sql).toContain("sign_in_count = platform_users.sign_in_count + 1");
    expect(sql).not.toContain("blocked_at");
  });

  it("blocks, revokes tokens and reports an unknown user", async () => {
    const fake = store([{ login: "a" }], []);
    expect(await fake.store.block(7, "spam")).toBe(true);
    expect(fake.query.mock.calls[0]?.[0]).toContain("update api_tokens set revoked_at = now()");
    expect(await fake.store.block(8, "")).toBe(false);
    expect(fake.query.mock.calls[1]?.[1]).toEqual([8, null]);
    expect(await store([{ login: "a" }]).store.unblock(7)).toBe(true);
    expect(await store().store.isBlocked(7)).toBe(false);
  });

  it("turns database text and dates into numbers and ISO times", async () => {
    const at = new Date("2026-12-24T10:00:00Z");
    const fake = store(
      [{ users: "3", users_active: "2", blocked: "1" }],
      [{ accounts: "4", repositories: "9", runs: "12", runs_recent: "5" }],
      [
        {
          github_user_id: "7",
          login: "a",
          installations: 2,
          sign_in_count: 3,
          first_seen_at: at,
          last_seen_at: at,
          blocked_at: at,
          blocked_reason: "spam",
        },
      ],
      [
        {
          account_login: "org",
          account_type: "Organization",
          repositories: "2",
          runs: "0",
          created_at: at,
          suspended_at: null,
        },
      ],
      [
        { id: "r1", owner: "org", name: "board", status: "completed", decision: "pass", started_at: at },
        {
          id: "r2",
          owner: "org",
          name: "board",
          status: "completed",
          decision: "pass",
          started_at: at,
          result_contract_version: 1,
        },
      ],
    );
    expect(await fake.store.userTotals()).toEqual({ users: 3, usersActive30Days: 2, blockedUsers: 1 });
    expect(await fake.store.totals()).toEqual({ accounts: 4, repositories: 9, runs: 12, runs30Days: 5 });
    expect(await fake.store.users()).toMatchObject([{ githubUserId: 7, blockedReason: "spam" }]);
    expect(await fake.store.accounts()).toMatchObject([{ login: "org", runs: 0, suspended: false }]);
    expect(await fake.store.recentRuns()).toEqual([
      { id: "r1", repository: "org/board", status: "completed", decision: "pass", startedAt: at.toISOString() },
      {
        id: "r2",
        repository: "org/board",
        status: "completed",
        decision: "pass",
        startedAt: at.toISOString(),
        resultRecorded: true,
      },
    ]);
  });
});
