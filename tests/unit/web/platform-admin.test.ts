import { beforeEach, describe, expect, it, vi } from "vitest";

const query = vi.fn();
const close = vi.fn(async () => undefined);
vi.mock("@boardreadyops/db/pg-executor", () => ({ createPgQueryExecutor: () => ({ query, close }) }));

const { isPlatformAdmin, platformAdminIds, platformUserBlocked } = await import(
  "../../../apps/web/lib/platform-admin.js"
);

const environment = { DATABASE_URL: "postgres://test", BOARDREADYOPS_ADMIN_GITHUB_USER_IDS: "7, 9, seven, -1, 0" };
const session = (userId: number) => ({ userId, login: "someone", installationIds: [], issuedAt: "", expiresAt: "" });

describe("the operator of a deployment", () => {
  beforeEach(() => query.mockReset());

  it("is named only by numeric user id and there is no default", () => {
    expect([...platformAdminIds(environment)]).toEqual([7, 9]);
    expect(platformAdminIds({}).size).toBe(0);
    expect(isPlatformAdmin(session(7), environment)).toBe(true);
    expect(isPlatformAdmin(session(8), environment)).toBe(false);
    expect(isPlatformAdmin(undefined, environment)).toBe(false);
    expect(isPlatformAdmin(session(7), {})).toBe(false);
  });

  it("cannot be blocked", async () => {
    query.mockResolvedValue({ rows: [{ blocked_at: new Date() }] });
    expect(await platformUserBlocked(7, environment)).toBe(false);
    expect(query).not.toHaveBeenCalled();
  });

  it("reads the block of everyone else", async () => {
    query.mockResolvedValueOnce({ rows: [{ blocked_at: new Date() }] }).mockResolvedValueOnce({ rows: [] });
    expect(await platformUserBlocked(8, environment)).toBe(true);
    expect(await platformUserBlocked(8, environment)).toBe(false);
  });

  it("treats a failed read as blocked, but not a table that does not exist yet", async () => {
    query.mockRejectedValueOnce(Object.assign(new Error("down"), { code: "57P01" }));
    expect(await platformUserBlocked(8, environment)).toBe(true);
    query.mockRejectedValueOnce(Object.assign(new Error("missing"), { code: "42P01" }));
    expect(await platformUserBlocked(8, environment)).toBe(false);
  });

  it("blocks nobody without a database", async () => {
    expect(await platformUserBlocked(8, {})).toBe(false);
  });
});
