import Link from "next/link";
import { CopyButton } from "../../components/copy-button.js";
import { firstRunSetupSteps } from "../../components/first-run-steps.js";
import { GuidedChecklist } from "../../components/guided-checklist.js";
import { RunLiveRefresh } from "../../components/run-live-refresh.js";
import { RunReviewQueue } from "../../components/run-review-queue.js";
import { RunStateIndicators } from "../../components/run-state-indicators.js";
import { Button } from "../../components/ui/button.js";
import { CursorPagination, type DataColumn, DataTable } from "../../components/ui/data-table.js";
import { AppShell, EmptyState, Panel } from "../../components/ui.js";
import { ViewerNav } from "../../components/viewer-nav.js";
import { runCommitCopyAccessibleLabel } from "../../lib/accessibility-labels.js";
import { canonicalRepositoryName } from "../../lib/review-list-filters.js";
import {
  decodeRunListingCursor,
  loadViewerRuns,
  normalizedRunListingLimit,
  type RunListingEntry,
  type RunListingResult,
} from "../../lib/run-listing.js";
import { shouldLiveRefreshRunListing } from "../../lib/run-live-refresh.js";
import { buildRunPaginationLinks } from "../../lib/run-pagination-links.js";
import { viewerAuthorization } from "../../lib/viewer-authorization.js";

export const metadata = {
  title: "Runs",
  description: "Every readiness run across the repositories your installations can see, newest first.",
};

// The listing is per-viewer and cursor-paginated, so it can never be prerendered.
export const dynamic = "force-dynamic";

export type RunsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function when(value: string): string {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? "unknown" : new Date(parsed).toISOString().replace("T", " ").slice(0, 16);
}

const columns: readonly DataColumn<RunListingEntry>[] = [
  {
    id: "status",
    header: "Run state",
    cell: (run) => <RunStateIndicators status={run.status} decision={run.decision} />,
  },
  {
    id: "repository",
    header: "Repository",
    rowHeader: true,
    cell: (run) => (
      <Link href={`/repositories/${run.repositoryId}`} className="text-primary hover:underline">
        {run.repository}
      </Link>
    ),
  },
  {
    id: "ref",
    header: "Ref",
    cell: (run) =>
      run.pullRequestNumber === undefined ? (
        <span className="font-mono text-meta">{run.ref.replace(/^refs\/heads\//u, "") || "—"}</span>
      ) : (
        <span>PR #{run.pullRequestNumber}</span>
      ),
  },
  {
    id: "commit",
    header: "Commit",
    cell: (run) =>
      run.commitSha ? (
        <span className="flex items-center gap-1.5">
          <Link href={`/runs/${run.id}`} className="font-mono text-primary hover:underline">
            {run.commitSha.slice(0, 7)}
          </Link>
          <CopyButton
            value={run.commitSha}
            label="Copy commit SHA"
            accessibleLabel={runCommitCopyAccessibleLabel(run.repository, run.commitSha)}
          />
        </span>
      ) : (
        <Link href={`/runs/${run.id}`} className="font-mono text-primary hover:underline">
          {run.id.slice(0, 7)}
        </Link>
      ),
  },
  {
    id: "started",
    header: "Started",
    align: "end",
    // <time> is masked in the visual baselines, so a new run does not churn a screenshot.
    cell: (run) => (
      <time dateTime={run.startedAt} className="text-muted-foreground tabular-nums">
        {when(run.startedAt)}
      </time>
    ),
  },
];

function RunsEmptyState({
  state,
  signedIn,
  hasInstallation,
  repository,
  hasCursor,
  invalidRepository,
}: Readonly<{
  state: RunListingResult["state"];
  signedIn: boolean;
  hasInstallation: boolean;
  repository: string | undefined;
  hasCursor: boolean;
  invalidRepository: boolean;
}>) {
  if (invalidRepository) {
    return (
      <EmptyState title="Invalid repository filter">
        <p>No runs were loaded. Choose Browse all authorized Runs to clear this filter.</p>
      </EmptyState>
    );
  }
  const runsHref = repository ? `/runs?repository=${encodeURIComponent(repository)}` : "/runs";
  if (state === "not-configured") {
    return (
      <EmptyState title="Run history is not configured">
        <p>
          This deployment has no control-plane database, so stored runs cannot be loaded. Check the service
          configuration instead of repeating repository setup.
        </p>
      </EmptyState>
    );
  }

  if (state === "access-unavailable") {
    return (
      <EmptyState title="GitHub repository access could not be verified">
        <p>Refresh to retry your current App permissions. Your saved run history remains unchanged.</p>
        <Button asChild className="mt-3">
          <Link href={runsHref}>Retry access check</Link>
        </Button>
      </EmptyState>
    );
  }

  if (!signedIn) {
    return (
      <EmptyState title="Sign in to see your runs">
        <p>Runs are scoped to the repositories your GitHub App installations can access.</p>
        <Button asChild className="mt-3">
          <a href={`/api/auth/github/login?return_to=${encodeURIComponent(runsHref)}`}>Sign in with GitHub</a>
        </Button>
      </EmptyState>
    );
  }

  if (hasCursor) {
    return (
      <EmptyState title="No runs on this page">
        <p>Return to the latest runs to continue inspecting available evidence.</p>
        <Button asChild className="mt-3">
          <Link href={runsHref}>Return to latest runs</Link>
        </Button>
      </EmptyState>
    );
  }

  if (repository) {
    return (
      <EmptyState title="No accessible runs for this repository">
        <p>
          No runs are visible under your current GitHub App grants. This does not establish whether the repository has
          run before. Check repository access and setup before relying on missing evidence.
        </p>
        <Button asChild className="mt-3">
          <Link href={`/setup?repository=${encodeURIComponent(repository)}`}>Check repository setup</Link>
        </Button>
      </EmptyState>
    );
  }

  return (
    <GuidedChecklist
      heading="No runs recorded yet"
      steps={[
        ...firstRunSetupSteps(hasInstallation),
        { id: "review", label: "Work the findings the run reports", status: "upcoming" },
      ]}
    />
  );
}

function RunsHeader({
  repository,
  hasRepositoryFilter,
}: Readonly<{ repository: string | undefined; hasRepositoryFilter: boolean }>) {
  return (
    <header>
      <h1 className="text-2xl font-bold text-foreground">{repository ? `Runs for ${repository}` : "Runs"}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {repository
          ? "Readiness runs for the requested repository under your current GitHub App grants, newest first."
          : "Every readiness run across the repositories your installations can see, newest first."}
      </p>
      {hasRepositoryFilter ? (
        <Link
          href="/runs"
          className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-2"
        >
          Browse all authorized Runs
        </Link>
      ) : null}
    </header>
  );
}

function RunHistoryPagination({
  listing,
  invalidRepository,
  cursor,
  back,
  limit,
  repository,
}: Readonly<{
  listing: RunListingResult;
  invalidRepository: boolean;
  cursor: string | undefined;
  back: string | undefined;
  limit: number;
  repository: string | undefined;
}>) {
  if (listing.state !== "ok" || invalidRepository) return null;
  const { previousHref, nextHref } = buildRunPaginationLinks({ cursor, back, next: listing.next, limit, repository });
  return (
    <CursorPagination
      basePath="/runs"
      searchParameters={{ limit: String(limit), repository }}
      nextHref={nextHref}
      previousHref={previousHref}
      label="Run pagination"
    />
  );
}

export default async function RunsPage({ searchParams }: Readonly<RunsPageProps>) {
  const parameters = await searchParams;
  const viewer = await viewerAuthorization();
  const cursorValue = first(parameters.cursor);
  const cursor = decodeRunListingCursor(cursorValue ?? null);
  const limit = normalizedRunListingLimit(Number(first(parameters.limit)) || undefined);
  const requestedRepository = first(parameters.repository);
  const repository = requestedRepository === undefined ? undefined : canonicalRepositoryName(requestedRepository);
  const invalidRepository = requestedRepository !== undefined && repository === undefined;
  const listing: RunListingResult = invalidRepository
    ? { state: "ok", runs: [], next: undefined }
    : await loadViewerRuns(viewer.session, {
        ...(cursor ? { cursor } : {}),
        limit,
        ...(repository ? { repository } : {}),
      });

  const runs = listing.state === "ok" ? listing.runs : [];

  return (
    <AppShell viewerNav={<ViewerNav />} breadcrumbs={[{ href: "/dashboard", label: "Dashboard" }, { label: "Runs" }]}>
      <main className="mx-auto flex w-full max-w-[1600px] flex-col gap-6 px-6 py-8" id="main-content">
        <RunsHeader repository={repository} hasRepositoryFilter={requestedRepository !== undefined} />

        {shouldLiveRefreshRunListing(runs.map((run) => run.status)) ? <RunLiveRefresh enabled /> : null}
        {listing.state === "ok" && runs.length > 0 && !cursor ? <RunReviewQueue runs={runs} /> : null}

        <Panel
          title={listing.state === "not-configured" ? "Run history" : "Recent runs"}
          description={
            listing.state === "not-configured"
              ? "Run history requires a configured control-plane database."
              : `Showing up to ${limit} runs per page.`
          }
        >
          <DataTable
            caption={
              repository
                ? "Readiness runs for the requested repository"
                : "Readiness runs across every visible repository"
            }
            columns={columns}
            rows={runs}
            rowKey={(run) => run.id}
            empty={
              <RunsEmptyState
                state={listing.state}
                signedIn={Boolean(viewer.session)}
                hasInstallation={Boolean(viewer.session?.installationIds.length)}
                repository={repository}
                hasCursor={Boolean(cursor)}
                invalidRepository={invalidRepository}
              />
            }
          />
        </Panel>

        <RunHistoryPagination
          listing={listing}
          invalidRepository={invalidRepository}
          cursor={cursor ? cursorValue : undefined}
          back={first(parameters.back)}
          limit={limit}
          repository={repository}
        />
      </main>
    </AppShell>
  );
}
