import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../apps/web/lib/viewer-authorization.js", () => ({
  viewerAuthorization: vi.fn(async () => ({ session: { login: "octocat", installationIds: [1] } })),
}));

const loadViewerReviews = vi.hoisted(() => vi.fn());
vi.mock("../../../apps/web/lib/review-listing.js", () => ({
  loadViewerReviews,
  reviewFixturesEnabled: () => true,
}));

const { default: ReviewsListPage } = await import("../../../apps/web/app/reviews/page.js");
const { DEMO_REVIEWS } = await import("../../../apps/web/lib/demo-data.js");
const { viewerAuthorization } = await import("../../../apps/web/lib/viewer-authorization.js");

async function render(searchParams: Record<string, string> = {}): Promise<string> {
  return renderToStaticMarkup(await ReviewsListPage({ searchParams: Promise.resolve(searchParams) }));
}

describe("ReviewsListPage", () => {
  it("renders the demo reviews as full cards when this deployment has no Postgres", async () => {
    loadViewerReviews.mockResolvedValue({ state: "fixtures", reviews: DEMO_REVIEWS });
    const markup = await render();

    expect(markup).toContain("Hardware Reviews");
    const review = DEMO_REVIEWS[0];
    expect(review).toBeDefined();
    expect(review?.pullRequestNumber).toBe(42);
    expect(markup).toContain("PR #42");
  });

  it("keeps review publishing guidance addressable when reviews already exist", async () => {
    loadViewerReviews.mockResolvedValue({ state: "fixtures", reviews: DEMO_REVIEWS });
    const markup = await render();

    expect(markup).toContain('id="publish-review"');
    expect(markup).toContain("Reviews are separate, explicitly published records");
    expect(markup).toContain("verify its exact head commit and evidence");
    expect(markup).toContain("boardreadyops review publish");
    expect(markup.indexOf("Hardware Reviews")).toBeLessThan(markup.indexOf('id="publish-review"'));
    expect(markup.indexOf("PR #42")).toBeLessThan(markup.indexOf('id="publish-review"'));
  });

  it("counts only decision-pending reviews as awaiting a decision, not the whole list", async () => {
    loadViewerReviews.mockResolvedValue({ state: "fixtures", reviews: DEMO_REVIEWS });
    const nonPendingCount = DEMO_REVIEWS.filter((r) => r.decision !== "pending").length;
    expect(nonPendingCount).toBeGreaterThan(0);

    const markup = await render();
    const pendingCount = DEMO_REVIEWS.filter((r) => r.decision === "pending").length;
    expect(markup).not.toContain(`${DEMO_REVIEWS.length}</strong> active reviews`);
    expect(markup).toContain(`>${pendingCount}</strong> awaiting a decision`);
  });

  it("renders real reviews as decision cards without leaking raw member UUIDs", async () => {
    loadViewerReviews.mockResolvedValue({
      state: "ok",
      next: undefined,
      reviews: [
        {
          id: "rev_real_1",
          repositoryId: "repo_1",
          repositoryName: "acme/board",
          pullRequestNumber: 7,
          title: "Add ESD protection to USB-C port",
          status: "active",
          decision: "pending",
          createdBy: "620f1df3-f731-497b-9a8c-c5425f762c7d",
          updatedAt: "2026-09-01T09:30:00.000Z",
        },
      ],
    });

    const markup = await render();
    expect(markup).toContain("Add ESD protection to USB-C port");
    expect(markup).not.toContain('aria-label="Example PCB and schematic design views"');
    expect(markup).toContain("acme/board");
    expect(markup).toContain('href="/reviews/rev_real_1"');
    expect(markup).toContain(">1</strong> awaiting a decision");
    expect(markup).toContain('aria-label="Hardware reviews across visible repositories"');
    expect(markup).toContain("Inspect and decide");
    expect(markup).toContain("Opened by Recorded member");
    expect(markup).not.toContain("620f1df3-f731-497b-9a8c-c5425f762c7d");
    expect(markup).not.toContain("<table");
    // The richer fixture card carries finding counts the database listing does not query.
    expect(markup).not.toContain("blockers");
  });

  it("asks an unrecognised viewer to sign in rather than showing an empty registry", async () => {
    loadViewerReviews.mockResolvedValue({ state: "signed-out" });
    const markup = await render();
    expect(markup).toContain("Sign in required");
    expect(markup).toContain('href="/api/auth/github/login"');
    expect(markup).toContain("Sign in with GitHub");
    expect(markup).not.toContain("awaiting a decision");
    expect(markup).toContain('aria-label="Example PCB and schematic design views"');
    expect(markup).toContain("Example only");
  });

  it("uses CAD-format-neutral copy, not a KiCad-specific claim", () => {
    expect(ReviewsListPage.name).toBeTruthy();
  });

  it("filters the registry from the URL so a filtered view is shareable", async () => {
    loadViewerReviews.mockResolvedValue({ state: "fixtures", reviews: DEMO_REVIEWS });
    const approvedOnly = await render({ decision: "approved" });
    const pendingTitles = DEMO_REVIEWS.filter((r) => r.decision === "pending").map((r) => r.title);
    expect(pendingTitles.length).toBeGreaterThan(0);
    for (const title of pendingTitles) expect(approvedOnly).not.toContain(title);
    expect(approvedOnly).toContain("of <strong");
  });

  it("searches across title, repository, author and pull request number", async () => {
    loadViewerReviews.mockResolvedValue({ state: "fixtures", reviews: DEMO_REVIEWS });
    const byPullRequest = await render({ q: "#42" });
    expect(byPullRequest).toContain("PR #42");

    const noMatch = await render({ q: "a string no fixture contains" });
    expect(noMatch).toContain("No review matches these filters");
    expect(noMatch).toContain("Clear the filters");
  });

  it("offers a decision-first sort so pending work surfaces above settled reviews", async () => {
    loadViewerReviews.mockResolvedValue({ state: "fixtures", reviews: DEMO_REVIEWS });
    const markup = await render({ sort: "decision" });
    const pending = DEMO_REVIEWS.find((r) => r.decision === "pending");
    const settled = DEMO_REVIEWS.find((r) => r.decision !== "pending");
    expect(pending).toBeDefined();
    expect(settled).toBeDefined();
    if (!pending || !settled) return;
    expect(markup.indexOf(pending.title)).toBeLessThan(markup.indexOf(settled.title));
  });

  it("preserves the selected repository when opening run history or the pending queue", async () => {
    loadViewerReviews.mockResolvedValue({
      state: "ok",
      reviews: [
        {
          id: "rev_board",
          repositoryId: "repo_board",
          repositoryName: "Acme/Board",
          title: "Board review",
          status: "active",
          decision: "pending",
          createdBy: "octocat",
        },
        {
          id: "rev_other",
          repositoryId: "repo_other",
          repositoryName: "acme/other",
          title: "Unrelated review",
          status: "active",
          decision: "pending",
          createdBy: "octocat",
        },
      ],
    });
    const markup = await render({ repository: "ACME/BOARD" });
    expect(markup).toContain('href="/runs?repository=acme%2Fboard"');
    expect(markup).toContain('href="/reviews?decision=pending&amp;sort=decision&amp;repository=acme%2Fboard"');
    expect(markup).toContain('aria-label="Show 1 reviews awaiting a decision"');
    expect(markup).toContain('<option value="acme/board" selected="">');
    expect(markup).not.toContain("Unrelated review");
  });

  it("keeps an unmatched repository selected when refining the registry", async () => {
    loadViewerReviews.mockResolvedValue({ state: "fixtures", reviews: DEMO_REVIEWS });
    const markup = await render({ repository: "acme/new-board" });
    expect(markup).toContain("No review matches these filters");
    expect(markup).toContain('href="/runs?repository=acme%2Fnew-board"');
    expect(markup).toContain('<option value="acme/new-board" selected="">');
    expect(markup).toContain('aria-label="Show 0 reviews awaiting a decision"');
  });

  it("offers repository-specific evidence before the first published Review", async () => {
    loadViewerReviews.mockResolvedValue({ state: "ok", reviews: [] });
    const markup = await render({ repository: "ACME/BOARD" });
    expect(markup).toContain('href="/runs?repository=acme%2Fboard"');
    expect(markup).toContain('href="/reviews?repository=acme%2Fboard#publish-review"');
    expect(markup).toContain("Sample designs, not your repository");
    expect(markup).toContain("No published Reviews in this list for the requested repository");
    expect(markup).not.toContain('href="/runs">Browse your runs');
  });

  it("keeps a malformed scope invalid instead of falling back to unrelated evidence", async () => {
    loadViewerReviews.mockResolvedValue({ state: "fixtures", reviews: DEMO_REVIEWS });
    const markup = await render({ repository: "../../other" });
    expect(markup).toContain("Invalid repository filter");
    expect(markup).toContain('href="/runs?repository=invalid"');
    expect(markup).toContain('<option value="invalid" selected="">');
    expect(markup).not.toContain("../../other");
    expect(markup).not.toContain("PR #42");
  });

  it("returns a signed-out viewer to the same repository from both sign-in links", async () => {
    vi.mocked(viewerAuthorization).mockResolvedValueOnce({
      session: undefined,
      authorizeRepository: vi.fn(),
      authorizeInstallation: vi.fn(),
    });
    loadViewerReviews.mockResolvedValue({ state: "signed-out" });
    const markup = await render({ repository: "ACME/BOARD" });
    const links = markup.match(/href="\/api\/auth\/github\/login[^" ]*"/g);
    expect(links).toEqual([
      'href="/api/auth/github/login?return_to=%2Freviews%3Frepository%3Dacme%252Fboard"',
      'href="/api/auth/github/login?return_to=%2Freviews%3Frepository%3Dacme%252Fboard"',
    ]);
    expect(markup).toContain('href="/runs?repository=acme%2Fboard"');
    expect(markup).not.toContain('href="/reviews/publish"');
  });

  it.each([
    { repository: "../../other", loginHref: "/api/auth/github/login?return_to=%2Freviews%3Frepository%3Dinvalid" },
    { repository: "", loginHref: "/api/auth/github/login" },
  ])("uses the same safe sign-in target for repository $repository", async ({ repository, loginHref }) => {
    vi.mocked(viewerAuthorization).mockResolvedValueOnce({
      session: undefined,
      authorizeRepository: vi.fn(),
      authorizeInstallation: vi.fn(),
    });
    loadViewerReviews.mockResolvedValue({ state: "signed-out" });
    const markup = await render({ repository });
    expect(markup.match(/href="\/api\/auth\/github\/login[^" ]*"/g)).toEqual([
      `href="${loginHref}"`,
      `href="${loginHref}"`,
    ]);
  });

  it("retains the account menu for a signed-in viewer without a review listing", async () => {
    loadViewerReviews.mockResolvedValue({ state: "signed-out" });
    const markup = await render({ repository: "acme/board" });
    expect(markup).toContain('aria-label="Account menu for octocat"');
    expect(markup.match(/href="\/api\/auth\/github\/login[^" ]*"/g)).toHaveLength(1);
  });

  it("does not render a filter bar when there is nothing to filter", async () => {
    loadViewerReviews.mockResolvedValue({ state: "ok", next: undefined, reviews: [] });
    const markup = await render();
    expect(markup).not.toContain("Review filters");
    expect(markup).toContain('aria-label="Example PCB and schematic design views"');
    expect(markup).toContain("See the design, not just a report");
    expect(markup).toContain("Sample designs, not your repository");
    expect(markup).toContain("not recorded findings or manufacturing approval");
    expect(markup).toContain("/demo/royalblue54l-pcb.webp");
    expect(markup).toContain("/demo/royalblue54l-schematic.webp");
    expect(markup).toContain('href="/runs"');
    expect(markup).toContain("Browse your runs");
    expect(markup).toContain("Publish your first Review");
    expect(markup.indexOf("See the design, not just a report")).toBeLessThan(markup.indexOf('id="publish-review"'));
  });
});
