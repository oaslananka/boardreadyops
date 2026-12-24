import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../apps/web/lib/viewer-authorization.js", () => ({
  viewerAuthorization: vi.fn(async () => ({ session: { login: "octocat", installationIds: [123] } })),
}));
vi.mock("../../../apps/web/lib/repository-dashboard.js", () => ({
  loadViewerDesignEvidence: vi.fn(async () => undefined),
  loadViewerRepositoryResult: vi.fn(async () => ({
    state: "ok",
    groups: await loadViewerRepositories(),
  })),
  loadViewerRepositories: vi.fn(async () => [
    {
      accountLogin: "octocat",
      repositories: [
        {
          id: "repo-1",
          owner: "octocat",
          name: "widgets",
          private: false,
          latestRunId: "run-1",
          latestRunDecision: "pass",
          latestRunStatus: "completed",
          latestRunAt: "2026-09-05T00:00:00.000Z",
          openFindings: 2,
          watchedBoards: 3,
          openSupplyFindings: 0,
        },
      ],
    },
  ]),
  summarizeViewerRepositories: vi.fn(() => ({
    repositories: 1,
    repositoriesWithOpenFindings: 1,
    supplyAlerts: 0,
    repositoriesWithoutRuns: 0,
    watchedBoards: 3,
  })),
}));

const { default: DashboardPage } = await import("../../../apps/web/app/dashboard/page.js");
const { loadViewerDesignEvidence, loadViewerRepositories, loadViewerRepositoryResult, summarizeViewerRepositories } =
  await import("../../../apps/web/lib/repository-dashboard.js");
const { viewerAuthorization } = await import("../../../apps/web/lib/viewer-authorization.js");

describe("dashboard operational hierarchy", () => {
  beforeEach(() => {
    vi.stubEnv("BOARDREADYOPS_RELEASE_REPOSITORIES", "all");
    vi.stubEnv("BOARDREADYOPS_RELEASE_REPOSITORIES_FILE", undefined);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("does not mislead users that no repositories are selected when GitHub grant verification fails", async () => {
    vi.mocked(loadViewerRepositoryResult).mockResolvedValueOnce({ state: "access-unavailable", groups: [] });
    const html = renderToStaticMarkup(await DashboardPage());
    expect(html).toContain("GitHub repository access unavailable");
    expect(html).toContain("Retry access check");
    expect(html).not.toContain("Connect your first board");
  });

  it("does not claim the GitHub App was installed when a signed-in user has no installations", async () => {
    vi.mocked(viewerAuthorization).mockResolvedValueOnce({
      session: {
        login: "octocat",
        userId: 1,
        installationIds: [],
        issuedAt: "2026-10-28T00:00:00Z",
        expiresAt: "2026-10-28T08:00:00Z",
      },
      authorizeRepository: async () => false,
      authorizeInstallation: async () => false,
    });
    vi.mocked(summarizeViewerRepositories).mockReturnValueOnce({
      repositories: 0,
      repositoriesWithOpenFindings: 0,
      supplyAlerts: 0,
      repositoriesWithoutRuns: 0,
      watchedBoards: 0,
    });
    const html = renderToStaticMarkup(await DashboardPage());
    expect(html).toContain("Get your first board reviewed — 4 steps left");
    expect(html).toContain("Merge the reviewed setup pull request");
    expect(html).toContain("Validate readiness before the first hardware run");
    expect(html).not.toContain("Open a pull request to trigger the first run");
    expect(html).toContain('href="https://github.com/apps/boardreadyops/installations/new"');
    expect(html).not.toMatch(/line-through[^>]*>Connect the BoardReadyOps GitHub App/u);
  });

  it("marks the app step complete only for a session with a recorded installation", async () => {
    vi.mocked(viewerAuthorization).mockResolvedValueOnce({
      session: {
        login: "octocat",
        userId: 1,
        installationIds: [123],
        issuedAt: "2026-10-28T00:00:00Z",
        expiresAt: "2026-10-28T08:00:00Z",
      },
      authorizeRepository: async () => false,
      authorizeInstallation: async () => false,
    });
    vi.mocked(summarizeViewerRepositories).mockReturnValueOnce({
      repositories: 0,
      repositoriesWithOpenFindings: 0,
      supplyAlerts: 0,
      repositoriesWithoutRuns: 0,
      watchedBoards: 0,
    });
    const html = renderToStaticMarkup(await DashboardPage());
    expect(html).toContain("Get your first board reviewed — 3 steps left");
    expect(html).toContain("Merge the reviewed setup pull request");
    expect(html).toContain("Validate readiness before the first hardware run");
    expect(html).not.toContain("Open a pull request to trigger the first run");
    expect(html).toMatch(/line-through[^>]*>Connect the BoardReadyOps GitHub App/u);
    expect(html).toContain('href="/setup"');
  });

  it("derives a compact summary from the loaded repository groups", async () => {
    const markup = renderToStaticMarkup(await DashboardPage());
    expect(markup).toContain("Engineering status");
    expect(markup).toContain("Repositories with findings");
    expect(markup).toContain("Supply alerts (recorded)");
    expect(markup).toContain("No stored alerts does not prove that supply monitoring is enabled");
    expect(markup).toContain("Recorded supply alerts only");
    expect(markup).toContain("No run yet");
    expect(markup).toContain("Supply-tracked boards");
    expect(markup).toContain("A zero does not mean your connected repositories have stopped being checked.");
    expect(markup).not.toContain("this week");
    expect(markup).not.toContain("trend");
  });

  it("leads with a clearly labeled PCB preview when most repositories have never run", async () => {
    vi.mocked(summarizeViewerRepositories).mockReturnValueOnce({
      repositories: 37,
      repositoriesWithOpenFindings: 1,
      supplyAlerts: 0,
      repositoriesWithoutRuns: 36,
      watchedBoards: 0,
    });
    const markup = renderToStaticMarkup(await DashboardPage());
    expect(markup).toContain("Your next hardware review starts with the board");
    expect(markup).toContain("Example only");
    expect(markup).toContain('href="/setup"');
    expect(markup.indexOf("Your next hardware review starts with the board")).toBeLessThan(
      markup.indexOf("Engineering status"),
    );
  });

  it("preserves the chosen repository when entering setup from a no-run Dashboard row", async () => {
    vi.mocked(loadViewerRepositories).mockResolvedValueOnce([
      {
        accountLogin: "octocat",
        repositories: [
          {
            id: "repo-just-connected",
            owner: "octocat",
            name: "sensor-board",
            private: true,
            latestRunId: undefined,
            latestRunStatus: undefined,
            latestRunAt: undefined,
            openFindings: 0,
            watchedBoards: 0,
            openSupplyFindings: 0,
          },
        ],
      },
    ]);
    vi.mocked(summarizeViewerRepositories).mockReturnValueOnce({
      repositories: 1,
      repositoriesWithOpenFindings: 0,
      supplyAlerts: 0,
      repositoriesWithoutRuns: 1,
      watchedBoards: 0,
    });
    const markup = renderToStaticMarkup(await DashboardPage());
    expect(markup).toContain("octocat/sensor-board");
    expect(markup).toContain('href="/setup?repositoryId=repo-just-connected"');
    expect(markup).toContain("no runs yet");
  });

  it("shows the real rollout blocker before board cards when no hosted run is allowed", async () => {
    vi.stubEnv("BOARDREADYOPS_RELEASE_REPOSITORIES", "");
    vi.mocked(loadViewerRepositories).mockResolvedValueOnce([
      {
        accountLogin: "octocat",
        repositories: [
          { id: "blocked-a", owner: "octocat", name: "first-board", latestRunId: undefined, openFindings: 0 },
          { id: "blocked-b", owner: "octocat", name: "second-board", latestRunId: undefined, openFindings: 0 },
        ],
      },
    ]);
    vi.mocked(summarizeViewerRepositories).mockReturnValueOnce({
      repositories: 2,
      repositoriesWithOpenFindings: 0,
      supplyAlerts: 0,
      repositoriesWithoutRuns: 2,
      watchedBoards: 0,
    });
    const html = renderToStaticMarkup(await DashboardPage());
    expect(html).toContain("Hosted checks awaiting rollout");
    expect(html).toContain("Cloud readiness runs are not enabled for these repositories");
    expect(html).toContain("Explore a passing example");
    expect(html).toContain("Explore a blocked example");
    expect(html).toContain('href="/runs/9ab5ab15-0db0-4b22-b923-ac434da4ebee"');
    expect(html).toContain('href="/runs/74c7f60f-0779-4f48-bfe0-2fc07360565b"');
    expect(html).toContain("public synthetic demo boards, not results for your repositories");
    expect(html).toContain("Check your own PCB locally");
    expect(html).toContain("Check it now");
    expect(html).toContain('href="/try?repository=blocked-a"');
    expect(html).toContain("Check every pull request");
    expect(html).toContain("Continue with your board");
    expect(html).toContain('href="/setup?repositoryId=blocked-a"');
    expect(html).toContain('href="/setup?repositoryId=blocked-b"');
    expect(html).toContain("A local finding is not an OIDC-signed hosted Check Run");
    expect(html).toContain("docs/quickstart.md");
    expect(html).not.toContain("Review setup and run the first check");
    expect(html.indexOf("Hosted checks awaiting rollout")).toBeLessThan(html.indexOf("Choose a board to review"));
    expect(html.match(/aria-label="Hosted first-run availability"/gu)).toHaveLength(1);
  });

  it("keeps public example links visible before board choices even when a past run has findings", async () => {
    vi.stubEnv("BOARDREADYOPS_RELEASE_REPOSITORIES", "");
    vi.mocked(loadViewerRepositories).mockResolvedValueOnce([
      {
        accountLogin: "octocat",
        repositories: [
          {
            id: "older-run",
            owner: "octocat",
            name: "older-board",
            latestRunId: "run-with-findings",
            latestRunStatus: "completed",
            openFindings: 4,
          },
          { id: "gated-board", owner: "octocat", name: "new-board", latestRunId: undefined, openFindings: 0 },
        ],
      },
    ]);
    vi.mocked(summarizeViewerRepositories).mockReturnValueOnce({
      repositories: 2,
      repositoriesWithOpenFindings: 1,
      supplyAlerts: 0,
      repositoriesWithoutRuns: 1,
      watchedBoards: 0,
    });

    const html = renderToStaticMarkup(await DashboardPage());
    expect(html).toContain("Hosted checks awaiting rollout");
    expect(html).toContain("Explore a passing example");
    expect(html).toContain("Explore a blocked example");
    expect(html.indexOf('aria-label="Hosted first-run availability"')).toBeLessThan(
      html.indexOf('aria-label="Advanced engineering details"'),
    );
    expect(html.match(/aria-label="Hosted first-run availability"/gu)).toHaveLength(1);
  });

  it("routes a mixed rollout to the enabled repository rather than a blocked one", async () => {
    vi.stubEnv("BOARDREADYOPS_RELEASE_REPOSITORIES", "octocat/enabled");
    vi.mocked(loadViewerRepositories).mockResolvedValueOnce([
      {
        accountLogin: "octocat",
        repositories: [
          { id: "blocked-id", owner: "octocat", name: "blocked", latestRunId: undefined, openFindings: 0 },
          { id: "enabled-id", owner: "octocat", name: "enabled", latestRunId: undefined, openFindings: 0 },
        ],
      },
    ]);
    vi.mocked(summarizeViewerRepositories).mockReturnValueOnce({
      repositories: 2,
      repositoriesWithOpenFindings: 0,
      supplyAlerts: 0,
      repositoriesWithoutRuns: 2,
      watchedBoards: 0,
    });
    const html = renderToStaticMarkup(await DashboardPage());
    expect(html).toContain("1 repository is eligible for hosted checks");
    expect(html).toContain("1 repository is awaiting rollout");
    expect(html).toContain('href="/setup?repositoryId=enabled-id"');
    expect(html).toContain('href="/try?repository=enabled-id"');
    expect(html).toContain('href="/try?repository=blocked-id"');
    expect(html).toContain('href="/setup?repositoryId=blocked-id"');
    expect(html).toContain("Not checked yet · Eligible for hosted checks");
    expect(html).not.toContain("Cloud readiness runs are not enabled for these repositories");
  });

  it("keeps first-run setup visible beside an existing repository finding", async () => {
    vi.mocked(summarizeViewerRepositories).mockReturnValueOnce({
      repositories: 37,
      repositoriesWithOpenFindings: 1,
      supplyAlerts: 0,
      repositoriesWithoutRuns: 36,
      watchedBoards: 0,
    });
    const markup = renderToStaticMarkup(await DashboardPage());
    expect(markup).toContain("Attention required");
    expect(markup).toContain("First readiness check needed");
    expect(markup).not.toContain("Setup in progress");
    expect(markup).toContain("36 repositories have no recorded readiness run yet.");
    expect(markup).toContain("Review setup and run the first check");
    expect(markup.indexOf("Attention required")).toBeLessThan(markup.indexOf("First readiness check needed"));
    expect(markup.indexOf("First readiness check needed")).toBeLessThan(
      markup.indexOf("Browse all 37 connected repositories"),
    );
  });

  it("keeps first-run setup available when recorded supply alerts also need review", async () => {
    vi.mocked(loadViewerRepositories).mockResolvedValueOnce([
      {
        accountLogin: "octocat",
        repositories: [
          {
            id: "repo-2",
            installationId: "installation-2",
            githubInstallationId: 123,
            accountLogin: "octocat",
            owner: "octocat",
            name: "power",
            private: true,
            latestRunId: "run-2",
            latestRunStatus: "completed",
            latestRunDecision: "pass",
            latestRunAt: "2026-09-05T00:00:00.000Z",
            openFindings: 0,
            watchedBoards: 1,
            openSupplyFindings: 2,
          },
          {
            id: "repo-3",
            installationId: "installation-2",
            githubInstallationId: 123,
            accountLogin: "octocat",
            owner: "octocat",
            name: "new-board",
            private: true,
            latestRunId: undefined,
            latestRunStatus: undefined,
            latestRunDecision: undefined,
            latestRunAt: undefined,
            openFindings: 0,
            watchedBoards: 0,
            openSupplyFindings: 0,
          },
        ],
      },
    ]);
    vi.mocked(summarizeViewerRepositories).mockReturnValueOnce({
      repositories: 2,
      repositoriesWithOpenFindings: 0,
      supplyAlerts: 2,
      repositoriesWithoutRuns: 1,
      watchedBoards: 1,
    });
    const markup = renderToStaticMarkup(await DashboardPage());
    expect(markup).toContain("Review supply alerts");
    expect(markup).toContain("First readiness check needed");
    expect(markup).not.toContain("Setup in progress");
    expect(markup).toContain("1 repository has no recorded readiness run yet.");
    expect(markup.indexOf("Review supply alerts")).toBeLessThan(markup.indexOf("First readiness check needed"));
    expect(markup).toContain('href="/setup"');
  });

  it("leads with actual authorized source artwork when a published PCB and schematic exist", async () => {
    vi.mocked(loadViewerDesignEvidence).mockResolvedValueOnce({
      runId: "run-1",
      repositoryId: "repo-1",
      repository: "octocat/widgets",
      hasPcb: true,
      hasSchematic: true,
    });
    vi.mocked(summarizeViewerRepositories).mockReturnValueOnce({
      repositories: 37,
      repositoriesWithOpenFindings: 1,
      supplyAlerts: 0,
      repositoriesWithoutRuns: 36,
      watchedBoards: 0,
    });
    const markup = renderToStaticMarkup(await DashboardPage());
    expect(markup).toContain("Real recorded design evidence");
    expect(markup).toContain("PCB layer published");
    expect(markup).toContain("Schematic published");
    expect(markup).toContain('href="/runs/run-1/design"');
    expect(markup.indexOf("Real recorded design evidence")).toBeLessThan(markup.indexOf("Attention required"));
    expect(markup.indexOf("Real recorded design evidence")).toBeLessThan(markup.indexOf("Example only"));
    expect(markup).toContain("not a sample or a signed manufacturing clearance");
    expect(vi.mocked(loadViewerDesignEvidence)).toHaveBeenCalledWith(
      expect.objectContaining({ installationIds: [123] }),
      expect.any(Array),
    );
  });

  it("does not claim a real PCB or schematic when no published views are available", async () => {
    const markup = renderToStaticMarkup(await DashboardPage());
    expect(markup).not.toContain("Real recorded design evidence");
    expect(markup).not.toContain("Inspect real design");
  });

  it("prioritizes one obvious repository action and hides technical reports behind progressive disclosure", async () => {
    const html = renderToStaticMarkup(await DashboardPage());
    expect(html).toContain("Choose a board to review");
    expect(html).toContain("Review findings");
    expect(html).toContain('href="/runs/run-1/findings"');
    expect(html).toContain("GitHub repository");
    expect(html).toContain("CAD projects are optional");
    expect(html).toContain('aria-label="Advanced engineering details"');
    expect(html.indexOf("Choose a board to review")).toBeLessThan(html.indexOf("Engineering activity"));
  });

  it("prioritizes verified repository work above sample artwork without inventing a risk score", async () => {
    const markup = renderToStaticMarkup(await DashboardPage());
    expect(markup).toContain("Pick up your hardware work");
    expect(markup).toContain("octocat/widgets");
    expect(markup).toContain("2 open findings in the latest recorded run");
    expect(markup).toContain("Finding counts are not severity ratings");
    expect(markup).toContain('href="/runs/run-1/findings"');
    expect(markup).not.toContain("fabrication approved");
  });

  it.each([
    "queued",
    "dispatched",
    "running",
    "reconciliation_required",
    "failed",
    "timed_out",
    "cancelled",
    "superseded",
  ])("does not present a %s run without findings as a completed clean result", async (status) => {
    vi.mocked(loadViewerRepositories).mockResolvedValueOnce([
      {
        accountLogin: "octocat",
        repositories: [
          {
            id: "repo-pending",
            installationId: "installation-1",
            githubInstallationId: 123,
            accountLogin: "octocat",
            owner: "octocat",
            name: "new-board",
            private: true,
            latestRunId: "run-pending",
            latestRunStatus: status,
            latestRunDecision: undefined,
            latestRunAt: "2026-11-04T08:00:00.000Z",
            openFindings: 0,
            watchedBoards: 0,
            openSupplyFindings: 0,
          },
        ],
      },
    ]);
    vi.mocked(summarizeViewerRepositories).mockReturnValueOnce({
      repositories: 1,
      repositoriesWithOpenFindings: 0,
      supplyAlerts: 0,
      repositoriesWithoutRuns: 0,
      watchedBoards: 0,
    });
    const markup = renderToStaticMarkup(await DashboardPage());
    expect(markup).toContain("No completed result yet; findings may be incomplete");
    expect(markup).not.toContain("No open findings in the latest recorded run");
    expect(markup).not.toContain("No open findings recorded in the latest runs");
    expect(markup).toContain('href="/runs/run-pending"');
  });

  it("shows an accurate zero-finding summary only for a completed latest run", async () => {
    vi.mocked(loadViewerRepositories).mockResolvedValueOnce([
      {
        accountLogin: "octocat",
        repositories: [
          {
            id: "repo-completed",
            installationId: "installation-1",
            githubInstallationId: 123,
            accountLogin: "octocat",
            owner: "octocat",
            name: "reviewed-board",
            private: true,
            latestRunId: "run-completed",
            latestRunStatus: "completed",
            latestRunDecision: "pass",
            latestRunAt: "2026-11-04T08:00:00.000Z",
            openFindings: 0,
            watchedBoards: 0,
            openSupplyFindings: 0,
          },
        ],
      },
    ]);
    vi.mocked(summarizeViewerRepositories).mockReturnValueOnce({
      repositories: 1,
      repositoriesWithOpenFindings: 0,
      supplyAlerts: 0,
      repositoriesWithoutRuns: 0,
      watchedBoards: 0,
    });
    const markup = renderToStaticMarkup(await DashboardPage());
    expect(markup).toContain("No open findings in the latest completed run");
    expect(markup).toContain("No open findings recorded in the latest runs");
    expect(markup).not.toContain("No completed result yet; findings may be incomplete");
  });

  it("keeps sample art secondary and long repository tables on demand", async () => {
    vi.mocked(summarizeViewerRepositories).mockReturnValueOnce({
      repositories: 37,
      repositoriesWithOpenFindings: 1,
      supplyAlerts: 0,
      repositoriesWithoutRuns: 36,
      watchedBoards: 0,
    });
    const markup = renderToStaticMarkup(await DashboardPage());
    expect(markup).toContain("Browse all 37 connected repositories");
    expect(markup).toContain('aria-label="Example PCB and schematic design views"');
    expect(markup).not.toContain('aria-label="Example hardware review"');
    expect(markup.indexOf("Pick up your hardware work")).toBeLessThan(
      markup.indexOf('aria-label="Example PCB and schematic design views"'),
    );
    expect(markup.indexOf("Pick up your hardware work")).toBeLessThan(
      markup.indexOf("Browse all 37 connected repositories"),
    );
    expect(markup).toContain("Example only");
  });

  it("does not interrupt experienced teams with onboarding visuals", async () => {
    const markup = renderToStaticMarkup(await DashboardPage());
    expect(markup).not.toContain("Your next hardware review starts with the board");
  });

  it("renders repository account groups as sections with a wide, scrollable table", async () => {
    const markup = renderToStaticMarkup(await DashboardPage());
    expect(markup).toContain("octocat/widgets");
    expect(markup).toContain("overflow-x-auto");
    expect(markup).toContain('href="/runs/run-1"');
    expect(markup).toContain('href="/runs/run-1/design"');
    expect(markup).toContain('href="/reviews?repository=octocat%2Fwidgets"');
    expect(markup).toContain('aria-label="Open latest run for octocat/widgets"');
  });

  it("routes supply-only attention to Parts without inventing a findings run", async () => {
    vi.mocked(loadViewerRepositories).mockResolvedValueOnce([
      {
        accountLogin: "octocat",
        repositories: [
          {
            id: "repo-2",
            installationId: "installation-2",
            githubInstallationId: 123,
            accountLogin: "octocat",
            owner: "octocat",
            name: "power",
            private: true,
            latestRunId: "run-2",
            latestRunStatus: "completed",
            latestRunDecision: "pass",
            latestRunAt: "2026-09-05T00:00:00.000Z",
            openFindings: 0,
            watchedBoards: 1,
            openSupplyFindings: 2,
          },
        ],
      },
    ]);
    vi.mocked(summarizeViewerRepositories).mockReturnValueOnce({
      repositories: 1,
      repositoriesWithOpenFindings: 0,
      supplyAlerts: 2,
      repositoriesWithoutRuns: 0,
      watchedBoards: 1,
    });
    const markup = renderToStaticMarkup(await DashboardPage());
    expect(markup).toContain('href="/parts"');
    expect(markup).toContain("Review supply alerts");
    expect(markup).not.toContain('href="/runs/run-2/findings"');
  });

  it("renders an attention banner with a next-action hint when findings are open", async () => {
    const markup = renderToStaticMarkup(await DashboardPage());
    expect(markup).toContain("Attention required");
    expect(markup).toContain("Next action");
    expect(markup.indexOf("Attention required")).toBeLessThan(
      markup.indexOf("Engineering activity and recorded supply monitoring"),
    );
    expect(markup).toContain('href="/runs/run-1/findings"');
    expect(markup).toContain("Review 2 findings in octocat/widgets");
  });
});
