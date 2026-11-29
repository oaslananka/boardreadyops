import Link from "next/link";
import { ReviewEmptyVisualPreview } from "../../components/review/review-empty-visual-preview.js";
import { ReviewListFilterBar } from "../../components/review/review-list-filters.js";
import { ReviewListItem } from "../../components/review/review-list-item.js";
import { ReviewRegistryCard } from "../../components/review/review-registry-card.js";
import { Button } from "../../components/ui/button.js";
import { AppShell, EmptyState, Panel } from "../../components/ui.js";
import { ViewerControls } from "../../components/viewer-controls.js";
import { ViewerNav } from "../../components/viewer-nav.js";
import { DEMO_REVIEWS } from "../../lib/demo-data.js";
import {
  applyReviewListFilters,
  canonicalRepositoryName,
  hasActiveReviewFilter,
  parseReviewListFilters,
  reviewListFacets,
  reviewListSorts,
  reviewSortLabels,
} from "../../lib/review-list-filters.js";
import { loadViewerReviews } from "../../lib/review-listing.js";
import { viewerAuthorization } from "../../lib/viewer-authorization.js";

export const metadata = {
  title: "Hardware Reviews",
  description: "All active and completed hardware reviews and sign-offs across every supported CAD format.",
};

export const dynamic = "force-dynamic";

function NoMatchingReviews({ invalidRepository = false }: Readonly<{ invalidRepository?: boolean }>) {
  return (
    <Panel title={invalidRepository ? "Invalid repository filter" : "No matching reviews"}>
      <EmptyState
        title="No review matches these filters"
        action={
          <Link href="/reviews" className="text-primary underline underline-offset-2">
            Clear the filters
          </Link>
        }
      >
        <p>Widen the search, or pick a different decision, status, or repository.</p>
      </EmptyState>
    </Panel>
  );
}

function ReviewPublishingGuidance({ signedIn }: { signedIn: boolean }) {
  return (
    <Panel id="publish-review" title="Publish a Review" tone="section">
      <p className="text-sm text-muted-foreground">
        Reviews are separate, explicitly published records. First prepare source-linked evidence with{" "}
        <code>boardreadyops review publish --bundle</code> on your own machine, then choose and inspect that file before
        publishing it using your signed-in GitHub session. After publication, verify its exact head commit and evidence
        before approval. A local file is not a Review until you explicitly publish it.
      </p>
      {signedIn ? (
        <Link
          href="/reviews/publish"
          className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground"
        >
          Publish a local Review file
        </Link>
      ) : null}
    </Panel>
  );
}

/** The repository is a navigation hint, not a grant or a published Review. */
function reviewEvidenceNavigation(repository: string | undefined) {
  const scope = repository ? `?repository=${encodeURIComponent(repository)}` : "";
  const registryHref = `/reviews${scope}`;
  return {
    runsHref: `/runs${scope}`,
    publishHref: `${registryHref}#publish-review`,
    loginHref: scope
      ? `/api/auth/github/login?return_to=${encodeURIComponent(registryHref)}`
      : "/api/auth/github/login",
  };
}

function EmptyReviewRegistry({
  repository,
  runsHref,
  publishHref,
}: Readonly<{ repository: string | undefined; runsHref: string; publishHref: string }>) {
  if (repository === "invalid") return <NoMatchingReviews invalidRepository />;
  return (
    <>
      {repository ? (
        <p className="text-sm text-muted-foreground">
          No published Reviews in this list for the requested repository. Readiness Runs can exist independently.
        </p>
      ) : null}
      <ReviewEmptyVisualPreview runsHref={runsHref} publishHref={publishHref} />
    </>
  );
}

type ReviewsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ReviewsListPage({ searchParams }: Readonly<ReviewsPageProps>) {
  const parsed = parseReviewListFilters(await searchParams);
  // The GET form intentionally submits an empty repository for "Every repository".
  // Nonempty malformed inputs must not turn into an unfiltered evidence view.
  const repository = parsed.repository ? (canonicalRepositoryName(parsed.repository) ?? "invalid") : undefined;
  const filters = { ...parsed, repository };
  const { runsHref, publishHref, loginHref } = reviewEvidenceNavigation(repository);
  const viewer = await viewerAuthorization();
  const listing = await loadViewerReviews(viewer.session, { fixtures: DEMO_REVIEWS });

  if (listing.state === "signed-out") {
    return (
      <AppShell
        viewerNav={<ViewerControls login={viewer.session?.login} signInHref={loginHref} />}
        breadcrumbs={[{ href: "/", label: "Home" }, { label: "Reviews" }]}
      >
        <main className="mx-auto flex w-full max-w-[1600px] flex-col gap-6 px-6 py-8" id="main-content">
          <header>
            <h1 className="text-2xl font-bold text-foreground">Hardware Reviews</h1>
          </header>
          <ReviewEmptyVisualPreview runsHref={runsHref} publishHref={publishHref} />
          <Panel title="Sign in required">
            <EmptyState
              title="Reviews are scoped to your installations"
              action={
                <Button asChild>
                  <a href={loginHref}>Sign in with GitHub</a>
                </Button>
              }
            >
              <p>Sign in with GitHub so BoardReadyOps knows which repositories you can see.</p>
            </EmptyState>
          </Panel>
          <ReviewPublishingGuidance signedIn={false} />
        </main>
      </AppShell>
    );
  }

  const total = listing.reviews.length;
  const awaiting = listing.reviews.filter(
    (review) =>
      review.decision === "pending" && (!repository || canonicalRepositoryName(review.repositoryName) === repository),
  ).length;
  const facets = reviewListFacets(listing.reviews);
  const filtered = hasActiveReviewFilter(filters);

  // Live cards use only source-authorized data; never invent blockers or geometry.
  let reviewsBody = <EmptyReviewRegistry repository={repository} runsHref={runsHref} publishHref={publishHref} />;
  let shown = 0;
  if (listing.state === "fixtures") {
    const visible = applyReviewListFilters(listing.reviews, filters);
    shown = visible.length;
    if (visible.length > 0) {
      reviewsBody = (
        <section className="grid grid-cols-1 gap-3" aria-label="Hardware reviews across visible repositories">
          {visible.map((review) => (
            <ReviewListItem key={review.id} review={review} context="registry" />
          ))}
        </section>
      );
    } else if (total > 0) {
      reviewsBody = <NoMatchingReviews invalidRepository={repository === "invalid"} />;
    }
  } else {
    const visible = applyReviewListFilters(listing.reviews, filters);
    shown = visible.length;
    if (visible.length > 0) {
      reviewsBody = (
        <ul className="flex flex-col gap-3" aria-label="Hardware reviews across visible repositories">
          {visible.map((review) => (
            <ReviewRegistryCard key={review.id} review={review} />
          ))}
        </ul>
      );
    } else if (total > 0) {
      reviewsBody = <NoMatchingReviews invalidRepository={repository === "invalid"} />;
    }
  }

  return (
    <AppShell viewerNav={<ViewerNav />} breadcrumbs={[{ href: "/", label: "Home" }, { label: "Reviews" }]}>
      <main className="mx-auto flex w-full max-w-[1600px] flex-col gap-6 px-6 py-8" id="main-content">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
              Hardware review workspace
            </p>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground">Hardware Reviews</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              See what needs a decision, then inspect source-linked design evidence.
            </p>
          </div>
          {total > 0 ? (
            <Link
              href={runsHref}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:border-primary/40 hover:text-primary"
            >
              View run history <span aria-hidden="true">↗</span>
            </Link>
          ) : null}
        </header>

        {total > 0 ? (
          <ReviewListFilterBar
            filters={filters}
            facets={facets}
            sorts={reviewListSorts}
            sortLabels={reviewSortLabels}
            shown={shown}
            total={total}
            awaiting={awaiting}
            filtered={filtered}
          />
        ) : null}

        {reviewsBody}
        <ReviewPublishingGuidance signedIn />
      </main>
    </AppShell>
  );
}
