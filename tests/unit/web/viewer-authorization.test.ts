import { beforeEach, describe, expect, it, vi } from "vitest";
import { encodeUserSession, type UserSession } from "../../../apps/web/lib/user-session.js";
import { sessionCookieName, viewerAuthorization } from "../../../apps/web/lib/viewer-authorization.js";
import { __setCookieStore } from "../../stubs/next-headers.js";

const cookieStore = {
  get: vi.fn(),
};

const mockQuery = vi.fn();
const mockClose = vi.fn();

vi.mock("@boardreadyops/db/pg-executor", () => ({
  createPgQueryExecutor: vi.fn(() => ({
    query: mockQuery,
    close: mockClose,
  })),
}));

vi.mock("../../../packages/db/src/pg-executor.js", () => ({
  createPgQueryExecutor: vi.fn(() => ({
    query: mockQuery,
    close: mockClose,
  })),
}));

vi.mock("../../../packages/db/src/pg-executor.ts", () => ({
  createPgQueryExecutor: vi.fn(() => ({
    query: mockQuery,
    close: mockClose,
  })),
}));

const liveRepoIds = vi.hoisted(() => vi.fn(async () => [53991]));
vi.mock("../../../apps/web/lib/live-installation-repositories.js", () => ({
  resolveLiveInstallationRepositoryIds: liveRepoIds,
}));

const blocked = vi.hoisted(() => vi.fn(async () => false));
vi.mock("../../../apps/web/lib/platform-admin.js", () => ({ platformUserBlocked: blocked }));

const secret = "s".repeat(48);
const now = new Date("2026-08-25T12:00:00.000Z");

function makeSession(installationIds: number[]): UserSession {
  return {
    userId: 4711,
    login: "octo-dev",
    installationIds,
    issuedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString(),
  };
}

describe("viewerAuthorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __setCookieStore(() => cookieStore);
  });

  it("denies access when no session cookie is present", async () => {
    cookieStore.get.mockReturnValue(undefined);
    const viewer = await viewerAuthorization({ SESSION_SECRET: secret }, now);

    expect(viewer.session).toBeUndefined();
    expect(await viewer.authorizeInstallation("inst-123")).toBe(false);
    expect(await viewer.authorizeRepository({ installationId: "inst-123" })).toBe(false);
  });

  it("denies access when DATABASE_URL is unset", async () => {
    const token = encodeUserSession(makeSession([1001]), secret);
    cookieStore.get.mockImplementation((name: string) => (name === sessionCookieName ? { value: token } : undefined));

    const viewer = await viewerAuthorization({ SESSION_SECRET: secret }, now);
    expect(viewer.session).toBeDefined();
    expect(await viewer.authorizeInstallation("inst-123")).toBe(false);
  });

  it("treats a blocked account as signed out", async () => {
    blocked.mockResolvedValueOnce(true);
    cookieStore.get.mockReturnValue({ value: encodeUserSession(makeSession([1]), secret) });
    __setCookieStore(cookieStore);
    const viewer = await viewerAuthorization({ SESSION_SECRET: secret }, now);
    expect(viewer.session).toBeUndefined();
    expect(await viewer.authorizeInstallation("any")).toBe(false);
  });

  it("authorizes when database returns a matching github_installation_id", async () => {
    const token = encodeUserSession(makeSession([1001, 1002]), secret);
    cookieStore.get.mockImplementation((name: string) => (name === sessionCookieName ? { value: token } : undefined));

    mockQuery.mockResolvedValueOnce({
      rows: [{ github_installation_id: "1001" }],
    });

    const viewer = await viewerAuthorization(
      { SESSION_SECRET: secret, DATABASE_URL: "postgresql://localhost/test" },
      now,
    );

    expect(viewer.session).toBeDefined();
    expect(await viewer.authorizeInstallation("inst-1001")).toBe(true);
    const sql = String(mockQuery.mock.calls[0]?.[0]);
    expect(sql).toContain("github_marketplace_subscriptions");
    expect(sql).toContain("status = 'canceled'");
    expect(sql).toContain(
      "github_marketplace_subscriptions.github_installation_id = installations.github_installation_id",
    );
    expect(mockClose).toHaveBeenCalled();
  });

  it("rejects a private run's previously granted repository after GitHub App selection is narrowed", async () => {
    const token = encodeUserSession(makeSession([1001]), secret);
    cookieStore.get.mockImplementation((name: string) => (name === sessionCookieName ? { value: token } : undefined));
    mockQuery.mockResolvedValueOnce({
      rows: [{ github_installation_id: "1001", github_repo_id: "53991" }],
    });
    liveRepoIds.mockResolvedValueOnce([63111]);
    const viewer = await viewerAuthorization(
      { SESSION_SECRET: secret, DATABASE_URL: "postgresql://localhost/test" },
      now,
    );
    expect(
      await viewer.authorizeRepository({
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        installationId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      }),
    ).toBe(false);
    const sql = String(mockQuery.mock.calls[0]?.[0]);
    expect(sql).toContain("repositories.github_repo_id");
    expect(sql).toContain("repositories.installation_id = $2");
  });

  it("allows a private run only while its GitHub repo is currently selected for its exact installation", async () => {
    const token = encodeUserSession(makeSession([1001]), secret);
    cookieStore.get.mockImplementation((name: string) => (name === sessionCookieName ? { value: token } : undefined));
    mockQuery.mockResolvedValueOnce({
      rows: [{ github_installation_id: "1001", github_repo_id: "53991" }],
    });
    const viewer = await viewerAuthorization(
      { SESSION_SECRET: secret, DATABASE_URL: "postgresql://localhost/test" },
      now,
    );
    expect(
      await viewer.authorizeRepository({
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        installationId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      }),
    ).toBe(true);
    expect(liveRepoIds).toHaveBeenCalledWith([1001], expect.any(Object));
  });

  it("denies when database returns an installation not in the viewer session", async () => {
    const token = encodeUserSession(makeSession([1001]), secret);
    cookieStore.get.mockImplementation((name: string) => (name === sessionCookieName ? { value: token } : undefined));

    mockQuery.mockResolvedValueOnce({
      rows: [{ github_installation_id: 9999 }],
    });

    const viewer = await viewerAuthorization(
      { SESSION_SECRET: secret, DATABASE_URL: "postgresql://localhost/test" },
      now,
    );

    expect(await viewer.authorizeRepository({ installationId: "inst-9999" })).toBe(false);
  });

  it("denies when database returns no rows or invalid installation id", async () => {
    const token = encodeUserSession(makeSession([1001]), secret);
    cookieStore.get.mockImplementation((name: string) => (name === sessionCookieName ? { value: token } : undefined));

    mockQuery.mockResolvedValueOnce({ rows: [] });

    const viewer = await viewerAuthorization(
      { SESSION_SECRET: secret, DATABASE_URL: "postgresql://localhost/test" },
      now,
    );

    expect(await viewer.authorizeInstallation("inst-unknown")).toBe(false);
  });
});
