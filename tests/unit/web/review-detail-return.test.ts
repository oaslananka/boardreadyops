import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../apps/web/lib/viewer-authorization.js", () => ({
  viewerAuthorization: vi.fn(async () => ({ session: { login: "octocat", installationIds: [1] } })),
}));

const loadServerReview = vi.hoisted(() => vi.fn());
vi.mock("../../../apps/web/lib/server-review-loader.js", () => ({ loadServerReview }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/reviews/review-42",
  useSearchParams: () => new URLSearchParams(),
}));

const { default: ReviewDetailPage } = await import("../../../apps/web/app/reviews/[id]/page.js");
const { DEMO_REVIEWS } = await import("../../../apps/web/lib/demo-data.js");

describe("Review detail navigation", () => {
  it("returns to the same repository from both detail-page back links", async () => {
    loadServerReview.mockResolvedValue({ ...DEMO_REVIEWS[0], repositoryName: "Acme/Board" });
    const markup = renderToStaticMarkup(await ReviewDetailPage({ params: Promise.resolve({ id: "review-42" }) }));
    expect(markup.match(/href="\/reviews\?repository=acme%2Fboard"/g) ?? []).toHaveLength(2);
  });

  it.each([
    ["https://github.com/Acme/Board.git", "acme%2Fboard"],
    ["invalid repository", "invalid"],
    ["", "invalid"],
  ])("uses the same safe destination for stored repository %s", async (repositoryName, expected) => {
    loadServerReview.mockResolvedValue({ ...DEMO_REVIEWS[0], repositoryName });
    const markup = renderToStaticMarkup(await ReviewDetailPage({ params: Promise.resolve({ id: "review-42" }) }));
    expect(markup.split(`href="/reviews?repository=${expected}"`)).toHaveLength(3);
  });
});
