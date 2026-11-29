import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const viewerAuthorization = vi.hoisted(() => vi.fn());
vi.mock("../../../apps/web/lib/viewer-authorization.js", () => ({
  viewerAuthorization,
}));
vi.mock("../../../apps/web/components/run-live-refresh.js", () => ({
  RunLiveRefresh: () => "Live status updates refresh every five seconds and resume automatically after reconnect.",
}));
const loadViewerRuns = vi.hoisted(() => vi.fn());
vi.mock("../../../apps/web/lib/run-listing.js", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  loadViewerRuns,
}));
const { default: RunsPage } = await import("../../../apps/web/app/runs/page.js");

describe("RunsPage status hierarchy", () => {
  beforeEach(() => {
    viewerAuthorization.mockResolvedValue({ session: { login: "octocat", installationIds: [1] } });
  });

  it("loads only the requested repository and preserves scope across both pagination directions", async () => {
    const cursor = Buffer.from(JSON.stringify({ startedAt: "2026-11-01T10:00:00.000Z", id: "run-old" })).toString(
      "base64url",
    );
    const back = Buffer.from(JSON.stringify([""])).toString("base64url");
    loadViewerRuns.mockResolvedValue({ state: "ok", next: "next_cursor", runs: [] });
    const html = renderToStaticMarkup(
      await RunsPage({ searchParams: Promise.resolve({ repository: "OWNER/HARDWARE", cursor, back, limit: "5" }) }),
    );
    expect(loadViewerRuns).toHaveBeenLastCalledWith(expect.anything(), {
      repository: "owner/hardware",
      cursor: { startedAt: "2026-11-01T10:00:00.000Z", id: "run-old" },
      limit: 5,
    });
    expect(html).toContain("Runs for owner/hardware");
    const links = html.match(/<a\b[^>]*>/gu) ?? [];
    expect(links.find((link) => link.includes('rel="prev"'))).toContain(
      'href="/runs?limit=5&amp;repository=owner%2Fhardware"',
    );
    expect(links.find((link) => link.includes('rel="next"'))).toMatch(
      /href="[^"]*repository=owner%2Fhardware[^"]*cursor=next_cursor[^"]*"/u,
    );
    expect(html).toContain("Browse all authorized Runs");
    expect(html).not.toContain("No runs recorded yet");
    expect(html).toContain("No runs on this page");
  });

  it.each(["../../other", ""])("does not query or widen an invalid repository filter (%s)", async (repository) => {
    loadViewerRuns.mockClear();
    const html = renderToStaticMarkup(await RunsPage({ searchParams: Promise.resolve({ repository }) }));
    expect(loadViewerRuns).not.toHaveBeenCalled();
    expect(html).toContain("Invalid repository filter");
    expect(html).toContain("Browse all authorized Runs");
    expect(html).not.toContain("No runs recorded yet");
    expect(html).not.toContain("../../other");
  });

  it("offers repository-specific setup without claiming the repository has no runs", async () => {
    loadViewerRuns.mockResolvedValue({ state: "ok", next: undefined, runs: [] });
    const html = renderToStaticMarkup(
      await RunsPage({ searchParams: Promise.resolve({ repository: "owner/hardware" }) }),
    );
    expect(html).toContain("No accessible runs for this repository");
    expect(html).toContain('href="/setup?repository=owner%2Fhardware"');
    expect(html).not.toContain("No runs recorded yet");
  });

  it("preserves repository scope in sign-in and access retry links", async () => {
    viewerAuthorization.mockResolvedValueOnce({ session: undefined });
    loadViewerRuns.mockResolvedValueOnce({ state: "ok", next: undefined, runs: [] });
    const login = renderToStaticMarkup(
      await RunsPage({ searchParams: Promise.resolve({ repository: "owner/hardware" }) }),
    );
    expect(login).toContain('href="/api/auth/github/login?return_to=%2Fruns%3Frepository%3Downer%252Fhardware"');
    loadViewerRuns.mockResolvedValueOnce({ state: "access-unavailable" });
    const retry = renderToStaticMarkup(
      await RunsPage({ searchParams: Promise.resolve({ repository: "owner/hardware" }) }),
    );
    expect(retry).toContain('href="/runs?repository=owner%2Fhardware"');
    expect(retry).toContain("Retry access check");
    expect(retry).not.toContain("No accessible runs for this repository");
  });

  it("keeps first-run setup and login actions accurate for the viewer's installation state", async () => {
    loadViewerRuns.mockResolvedValue({ state: "ok", next: undefined, runs: [] });

    viewerAuthorization.mockResolvedValueOnce({ session: undefined });
    const signedOut = renderToStaticMarkup(await RunsPage({ searchParams: Promise.resolve({}) }));
    expect(signedOut).toContain('href="/api/auth/github/login?return_to=%2Fruns"');
    expect(signedOut).toContain("Sign in to see your runs");
    expect(signedOut).not.toContain("No runs recorded yet");

    viewerAuthorization.mockResolvedValueOnce({ session: { login: "octocat", installationIds: [] } });
    const noInstallation = renderToStaticMarkup(await RunsPage({ searchParams: Promise.resolve({}) }));
    expect(noInstallation).toContain("Connect the BoardReadyOps GitHub App");
    expect(noInstallation).toContain('href="https://github.com/apps/boardreadyops/installations/new"');
    expect(noInstallation).not.toContain("Start setup");

    const hasInstallation = renderToStaticMarkup(await RunsPage({ searchParams: Promise.resolve({}) }));
    expect(hasInstallation).toContain("Choose a hardware repository and open its setup pull request");
    expect(hasInstallation).toContain("Merge the reviewed setup pull request");
    expect(hasInstallation).toContain("Validate readiness before the first hardware run");
    expect(hasInstallation).toContain('href="/setup"');
    expect(hasInstallation).not.toContain("Open a pull request so the readiness workflow runs");
  });

  it("shows an actionable access retry, not onboarding instructions, when GitHub grants cannot be verified", async () => {
    loadViewerRuns.mockResolvedValueOnce({ state: "access-unavailable" });
    const html = renderToStaticMarkup(await RunsPage({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("GitHub repository access could not be verified");
    expect(html).toContain('href="/runs"');
    expect(html).not.toContain("No runs recorded yet");
    expect(html).not.toContain("Run pagination");
  });

  it("distinguishes missing control-plane configuration from a genuinely empty run history", async () => {
    loadViewerRuns.mockResolvedValue({ state: "not-configured" });
    const unavailable = renderToStaticMarkup(await RunsPage({ searchParams: Promise.resolve({}) }));
    expect(unavailable).toContain("Run history is not configured");
    expect(unavailable).toContain("no control-plane database");
    expect(unavailable).not.toContain("No runs recorded yet");
    expect(unavailable).not.toContain("Open a pull request so the readiness workflow runs");

    const cursor = Buffer.from(JSON.stringify({ startedAt: "2026-11-01T10:00:00.000Z", id: "run-1" })).toString(
      "base64url",
    );
    const back = Buffer.from(JSON.stringify([""])).toString("base64url");
    const unavailableWithPagination = renderToStaticMarkup(
      await RunsPage({ searchParams: Promise.resolve({ cursor, back }) }),
    );
    expect(unavailableWithPagination).not.toContain('aria-label="Run pagination"');

    loadViewerRuns.mockResolvedValue({ state: "ok", next: undefined, runs: [] });
    const empty = renderToStaticMarkup(await RunsPage({ searchParams: Promise.resolve({}) }));
    expect(empty).toContain("No runs recorded yet");
    expect(empty).not.toContain("Run history is not configured");
  });
  it.each(["queued", "dispatching", "dispatched", "running", "reporting", "reconciliation_required"])(
    "refreshes the run list while a %s run can still progress",
    async (status) => {
      loadViewerRuns.mockResolvedValue({
        state: "ok",
        next: undefined,
        runs: [
          {
            id: "run-live",
            repositoryId: "repo-a",
            repository: "acme/board",
            status,
            decision: undefined,
            commitSha: "1".repeat(40),
            ref: "refs/heads/main",
            startedAt: "2026-11-04T08:00:00.000Z",
          },
        ],
      });
      const markup = renderToStaticMarkup(await RunsPage({ searchParams: Promise.resolve({}) }));
      expect(markup).toContain("Live status updates");
      expect(markup).toContain("refresh every five seconds");
    },
  );

  it.each(["completed", "failed", "timed_out", "cancelled", "superseded"])(
    "does not poll a run list with only %s history",
    async (status) => {
      loadViewerRuns.mockResolvedValue({
        state: "ok",
        next: undefined,
        runs: [
          {
            id: "run-terminal",
            repositoryId: "repo-a",
            repository: "acme/board",
            status,
            decision: undefined,
            commitSha: "2".repeat(40),
            ref: "refs/heads/main",
            startedAt: "2026-11-04T08:00:00.000Z",
          },
        ],
      });
      const markup = renderToStaticMarkup(await RunsPage({ searchParams: Promise.resolve({}) }));
      expect(markup).not.toContain("Live status updates");
    },
  );

  it("shows current authorized work first without repeating action cards on older history pages", async () => {
    loadViewerRuns.mockResolvedValue({
      state: "ok",
      next: undefined,
      runs: [
        {
          id: "owner-run-1",
          repositoryId: "repo-1",
          repository: "acme/board",
          status: "completed",
          decision: "pass",
          commitSha: "a".repeat(40),
          ref: "refs/heads/main",
          startedAt: "2026-11-04T08:00:00.000Z",
        },
      ],
    });
    const latest = renderToStaticMarkup(await RunsPage({ searchParams: Promise.resolve({}) }));
    expect(latest).toContain("Continue a hardware review");
    expect(latest).toContain('href="/runs/owner-run-1/artifacts"');
    expect(latest).toContain('href="/reviews?repository=acme%2Fboard"');

    const cursor = Buffer.from(JSON.stringify({ startedAt: "2026-11-01T10:00:00.000Z", id: "older" })).toString(
      "base64url",
    );
    const older = renderToStaticMarkup(await RunsPage({ searchParams: Promise.resolve({ cursor }) }));
    expect(older).not.toContain("Continue a hardware review");
    expect(older).toContain("Recent runs");
  });

  it("keeps execution and readiness decisions separately visible", async () => {
    loadViewerRuns.mockResolvedValue({
      state: "ok",
      next: undefined,
      runs: [
        {
          id: "run_completed",
          repositoryId: "repo_a",
          repository: "acme/board",
          status: "completed",
          decision: "fail",
          commitSha: "abc123456",
          ref: "refs/heads/main",
          startedAt: "2026-10-01T10:00:00.000Z",
        },
        {
          id: "run_queued",
          repositoryId: "repo_a",
          repository: "acme/board",
          status: "queued",
          decision: undefined,
          commitSha: "def123456",
          ref: "refs/heads/main",
          startedAt: "2026-10-02T10:00:00.000Z",
        },
      ],
    });
    const html = renderToStaticMarkup(await RunsPage({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("Run state");
    expect(html).toContain("Execution: Completed");
    expect(html).toContain("Decision: Fail");
    expect(html).toContain("Execution: Queued");
    // The current decision is visible in both the action cards and the detailed table; queued runs have none.
    expect(html.match(/Decision: Fail/gu)).toHaveLength(2);
    expect(html).not.toContain("Decision: Queued");
  });
});
