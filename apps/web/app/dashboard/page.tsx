import { ArrowUpRight, Plus } from "lucide-react";
import Link from "next/link";
import { BoardThumbnail } from "../../components/board-thumbnail.js";
import { firstRunSetupSteps } from "../../components/first-run-steps.js";
import { GuidedChecklist } from "../../components/guided-checklist.js";
import { RealDesignEvidencePanel } from "../../components/real-design-evidence-panel.js";
import { ReviewEmptyVisualPreview } from "../../components/review/review-empty-visual-preview.js";
import { type DataColumn, DataTable } from "../../components/ui/data-table.js";
import { AppShell, Panel, StatusBadge } from "../../components/ui.js";
import { ViewerNav } from "../../components/viewer-nav.js";
import { repositoriesRequiringReview } from "../../lib/dashboard-next-action.js";
import { firstRunAvailability } from "../../lib/first-run-availability.js";
import {
  type DashboardRepositorySummary,
  loadViewerDesignEvidence,
  loadViewerRepositoryResult,
  type RepositoryGroup,
  summarizeViewerRepositories,
  type ViewerDesignEvidence,
} from "../../lib/repository-dashboard.js";
import { canonicalRepositoryName } from "../../lib/review-list-filters.js";
import { viewerAuthorization } from "../../lib/viewer-authorization.js";

export const metadata = {
  title: "Dashboard",
  description: "Repositories BoardReadyOps is watching, their latest release readiness, and open findings.",
};

function when(value: string | undefined): string {
  if (!value) return "never";
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? "unknown" : new Date(parsed).toISOString().replace("T", " ").slice(0, 16);
}

function SignInRequiredPanel() {
  return (
    <Panel title="Sign in required">
      <p className="text-sm text-muted-foreground">
        BoardReadyOps shows the repositories your GitHub App installations can access, so it needs to know who you are.
      </p>
    </Panel>
  );
}

function NoRepositoriesPanel({ hasInstallation }: Readonly<{ hasInstallation: boolean }>) {
  return (
    <section
      aria-label="Connect your first repository"
      className="rounded-xl border border-border bg-card p-6 shadow-e1"
    >
      <p className="text-xs font-semibold uppercase tracking-wider text-primary">First step</p>
      <h2 className="mt-2 font-display text-2xl font-semibold text-foreground">
        {hasInstallation ? "Choose a GitHub repository" : "Connect GitHub to start"}
      </h2>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        {hasInstallation
          ? "Choose one repository allowed by your GitHub App. Your existing boards can stay where they are."
          : "Allow BoardReadyOps to access a repository containing your board files."}
      </p>
      <Link
        href={
          hasInstallation
            ? "https://github.com/settings/installations"
            : "https://github.com/apps/boardreadyops/installations/new"
        }
        className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
      >
        {hasInstallation ? "Select repositories on GitHub" : "Connect GitHub"}
        <ArrowUpRight className="size-4" aria-hidden="true" />
      </Link>
      <details className="mt-5 border-t border-border pt-4">
        <summary className="cursor-pointer text-sm font-medium text-muted-foreground">
          Show detailed setup steps
        </summary>
        <div className="mt-4">
          <GuidedChecklist
            heading={`Get your first board reviewed — ${hasInstallation ? 3 : 4} steps left`}
            steps={firstRunSetupSteps(hasInstallation)}
          />
        </div>
      </details>
    </section>
  );
}

function OperationalSummarySection({ summary }: Readonly<{ summary: DashboardRepositorySummary }>) {
  return (
    <section aria-labelledby="operational-summary-heading" className="rounded-md border border-border p-4">
      <details>
        <summary className="cursor-pointer text-sm font-semibold text-foreground">
          Engineering activity and recorded supply monitoring
        </summary>
        <header className="mb-4 mt-4">
          <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Current scope</p>
          <h2 id="operational-summary-heading" className="text-lg font-bold text-foreground">
            Engineering status
          </h2>
        </header>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          {(
            [
              ["Repositories", summary.repositories],
              ["Repositories with findings", summary.repositoriesWithOpenFindings],
              ["Supply alerts (recorded)", summary.supplyAlerts],
              ["No run yet", summary.repositoriesWithoutRuns],
              ["Supply-tracked boards", summary.watchedBoards],
            ] as const
          ).map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-2xl font-bold text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">
          Recorded supply alerts only: these are stored findings, not a live risk assessment. No stored alerts does not
          prove that supply monitoring is enabled or that components are risk-free. Supply-tracked boards counts
          registered component-monitoring records, not GitHub readiness runs. A zero does not mean your connected
          repositories have stopped being checked.
        </p>
      </details>
    </section>
  );
}

function FindingsAttentionBanner({
  summary,
  groups,
}: Readonly<{ summary: DashboardRepositorySummary; groups: RepositoryGroup[] }>) {
  const affected = repositoriesRequiringReview(groups);
  const first = affected[0];
  if (affected.length === 0) {
    return (
      <section className="rounded-md border border-warning/40 bg-warning-surface px-5 py-4">
        <p className="text-xs font-bold uppercase text-warning">Supply findings recorded</p>
        <h2 className="mt-1 text-lg font-semibold">{summary.supplyAlerts} recorded supply alerts need review</h2>
        <p className="mt-1 text-sm text-muted-foreground">Stored findings are not a live supply-risk assessment.</p>
        <Link href="/parts" className="inline-flex min-h-11 items-center font-medium text-primary underline">
          Review supply alerts →
        </Link>
      </section>
    );
  }
  return (
    <section
      aria-label="Repositories requiring review"
      className="flex flex-col gap-3 rounded-md border border-warning/40 bg-warning-surface px-5 py-4"
    >
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-warning">Attention required</p>
        <h2 className="text-lg font-semibold text-foreground">
          {summary.repositoriesWithOpenFindings}{" "}
          {summary.repositoriesWithOpenFindings === 1 ? "repository needs" : "repositories need"} review
        </h2>
        <p className="text-sm text-muted-foreground">
          Showing the most recent recorded run with open findings first. Finding count is not a risk score.
        </p>
      </div>
      {first?.latestRunId ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="sr-only">Next action</span>
          <div className="min-w-0 text-sm">
            <strong className="block break-words text-foreground">
              {first.owner}/{first.name}
            </strong>
            <span className="text-muted-foreground">
              {first.openFindings} recorded open findings · {when(first.latestRunAt)}
            </span>
          </div>
          <Link
            href={`/runs/${first.latestRunId}/findings`}
            className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            Review {first.openFindings} findings in {first.owner}/{first.name} →
          </Link>
        </div>
      ) : null}
      {affected.length > 1 ? (
        <div className="text-sm">
          <p className="font-medium text-foreground">Other repositories needing review</p>
          <ul className="mt-1 flex flex-col gap-1">
            {affected.slice(1, 4).map((repository) => (
              <li key={repository.id}>
                <Link
                  className="text-primary underline underline-offset-2"
                  href={`/runs/${repository.latestRunId}/findings`}
                >
                  {repository.owner}/{repository.name} · {repository.openFindings} findings
                </Link>
              </li>
            ))}
          </ul>
          {affected.length > 4 ? (
            <Link href="/runs" className="text-primary underline underline-offset-2">
              Browse all runs →
            </Link>
          ) : null}
        </div>
      ) : null}
      {summary.supplyAlerts > 0 ? (
        <p className="text-sm text-foreground">
          {summary.supplyAlerts} additional recorded supply alerts.{" "}
          <Link href="/parts" className="text-primary underline">
            Inspect parts →
          </Link>
        </p>
      ) : null}
    </section>
  );
}

function RecordedHardwareWork({ groups }: Readonly<{ groups: RepositoryGroup[] }>) {
  const recent = groups.flatMap((group) => group.repositories).filter((repository) => Boolean(repository.latestRunId));
  recent.sort((a, b) => {
    const date = (value: string | undefined) => {
      const parsed = value ? Date.parse(value) : Number.NaN;
      return Number.isNaN(parsed) ? 0 : parsed;
    };
    return date(b.latestRunAt) - date(a.latestRunAt) || `${a.owner}/${a.name}`.localeCompare(`${b.owner}/${b.name}`);
  });
  const attention = recent.filter((repository) => repository.openFindings > 0);
  const selected = [...attention, ...recent.filter((repository) => repository.openFindings === 0)].slice(0, 3);
  if (selected.length === 0) return null;

  return (
    <section aria-labelledby="recorded-hardware-work-heading" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Real repository activity</p>
          <h2 id="recorded-hardware-work-heading" className="font-display text-2xl font-semibold tracking-tight">
            Pick up your hardware work
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Latest recorded runs from your connected repositories. Finding counts are not severity ratings.
          </p>
        </div>
        <Link
          href="/runs"
          className="inline-flex min-h-10 items-center text-sm font-semibold text-primary hover:underline"
        >
          All runs →
        </Link>
      </div>
      <div className="grid gap-3 xl:grid-cols-3">
        {selected.map((repository) => {
          const hasFindings = repository.openFindings > 0;
          const isCompleted = repository.latestRunStatus === "completed";
          let findingsDescription = "No completed result yet; findings may be incomplete";
          if (hasFindings) {
            findingsDescription = `${repository.openFindings} open findings in the latest recorded run`;
          } else if (isCompleted) {
            findingsDescription = "No open findings in the latest completed run";
          }
          const url = hasFindings ? `/runs/${repository.latestRunId}/findings` : `/runs/${repository.latestRunId}`;
          return (
            <article
              key={repository.id}
              className="flex min-w-0 flex-col justify-between gap-4 rounded-xl border border-border bg-card p-5 shadow-e1 transition-[border-color,box-shadow] hover:border-primary/35 hover:shadow-e2"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {hasFindings ? "Findings to investigate" : "Recorded check"}
                  </span>
                  <StatusBadge value={repository.latestRunDecision ?? repository.latestRunStatus ?? "unknown"} />
                </div>
                <h3 className="break-words text-base font-semibold text-foreground">
                  {repository.owner}/{repository.name}
                </h3>
                <p className="text-sm text-muted-foreground">{findingsDescription}</p>
                <p className="text-xs text-muted-foreground">
                  {repository.latestRunAt ? `Last run ${when(repository.latestRunAt)} UTC` : "Run date unavailable"}
                </p>
              </div>
              <Link
                href={url}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-4 text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {hasFindings ? "Inspect findings" : "Inspect run evidence"} <span aria-hidden="true">↗</span>
              </Link>
            </article>
          );
        })}
      </div>
    </section>
  );
}

const localQuickstartUrl = "https://github.com/oaslananka/boardreadyops/blob/main/docs/quickstart.md";

function setupHrefForRepository(repositoryId: string | undefined): string {
  return repositoryId ? `/setup?repositoryId=${encodeURIComponent(repositoryId)}` : "/setup";
}
type FirstRunAccess = ReturnType<typeof firstRunAvailability>;

function SetupInProgressBanner({
  summary,
  access,
}: Readonly<{ summary: DashboardRepositorySummary; access: FirstRunAccess }>) {
  const allGated = access.gated > 0 && access.eligible === 0 && access.withoutRuns === summary.repositoriesWithoutRuns;
  const partlyGated = access.gated > 0 && access.eligible > 0;

  if (allGated) {
    return (
      <section
        aria-label="Hosted first-run availability"
        className="flex flex-col gap-3 rounded-xl border border-warning/40 bg-warning-surface px-5 py-4"
      >
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-warning">Hosted checks awaiting rollout</p>
          <h2 className="mt-1 text-lg font-semibold text-foreground">
            {access.gated} connected {access.gated === 1 ? "repository has" : "repositories have"} no hosted check yet
          </h2>
          <p className="mt-2 text-sm text-foreground">
            Cloud readiness runs are not enabled for these repositories on this deployment. Setup validation cannot
            start a hosted PCB review while rollout is restricted.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <Link
            href={setupHrefForRepository(access.firstGatedRepositoryId)}
            className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Continue with your board
          </Link>
          <Link
            href="/runs/9ab5ab15-0db0-4b22-b923-ac434da4ebee"
            className="inline-flex min-h-11 items-center rounded-lg border border-border bg-card px-4 py-2 font-semibold text-foreground hover:border-primary/40 hover:text-primary"
          >
            Explore a passing example →
          </Link>
          <Link
            href="/runs/74c7f60f-0779-4f48-bfe0-2fc07360565b"
            className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-2"
          >
            Explore a blocked example
          </Link>
        </div>
        <p className="text-xs text-muted-foreground">
          These are real recorded Check Runs for public synthetic demo boards, not results for your repositories. Hosted
          checks remain unavailable for your connected boards until rollout is enabled.
        </p>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <a href={localQuickstartUrl} className="inline-flex min-h-11 items-center text-primary underline">
            Check your own PCB locally
          </a>
          <Link href="/setup" className="inline-flex min-h-11 items-center text-primary underline">
            Inspect repository setup
          </Link>
        </div>
        <p className="text-xs text-muted-foreground">
          A local finding is not an OIDC-signed hosted Check Run or approval to manufacture.
        </p>
      </section>
    );
  }

  return (
    <output className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-info/40 bg-info-surface px-5 py-4">
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-info">First readiness check needed</p>
        <strong className="text-sm font-semibold text-foreground">
          {summary.repositoriesWithoutRuns}{" "}
          {summary.repositoriesWithoutRuns === 1 ? "repository has" : "repositories have"} no recorded readiness run
          yet.
        </strong>
        {partlyGated ? (
          <p className="mt-2 text-sm text-muted-foreground">
            {access.eligible} {access.eligible === 1 ? "repository is" : "repositories are"} eligible for hosted checks;{" "}
            {access.gated} {access.gated === 1 ? "repository is" : "repositories are"} awaiting rollout.
          </p>
        ) : null}
      </div>
      <div className="flex items-center gap-2 text-sm">
        <span className="rounded-full bg-info/20 px-2 py-0.5 text-xs font-bold text-info">Next action</span>
        <Link
          href={
            partlyGated && access.firstEnabledRepositoryId
              ? `/setup?repositoryId=${encodeURIComponent(access.firstEnabledRepositoryId)}`
              : "/setup"
          }
          className="font-medium text-info hover:underline"
        >
          {partlyGated ? "Review an eligible repository's setup →" : "Review setup and run the first check →"}
        </Link>
      </div>
    </output>
  );
}

function AttentionBanner({
  summary,
  groups,
  firstRun,
  suppressSetupBanner = false,
}: Readonly<{
  summary: DashboardRepositorySummary;
  groups: RepositoryGroup[];
  firstRun: FirstRunAccess;
  suppressSetupBanner?: boolean;
}>) {
  const hasFindingsOrAlerts = summary.repositoriesWithOpenFindings > 0 || summary.supplyAlerts > 0;
  if (!hasFindingsOrAlerts) {
    return !suppressSetupBanner && summary.repositoriesWithoutRuns > 0 ? (
      <SetupInProgressBanner summary={summary} access={firstRun} />
    ) : null;
  }
  return (
    <>
      <FindingsAttentionBanner summary={summary} groups={groups} />
      {!suppressSetupBanner && summary.repositoriesWithoutRuns > 0 ? (
        <SetupInProgressBanner summary={summary} access={firstRun} />
      ) : null}
    </>
  );
}

type RepositoryRow = RepositoryGroup["repositories"][number];

const repositoryColumns: readonly DataColumn<RepositoryRow>[] = [
  {
    id: "repository",
    header: "Repository",
    rowHeader: true,
    cell: (repository) => (
      <>
        <Link href={`/repositories/${repository.id}`} className="text-primary hover:underline">
          {repository.owner}/{repository.name}
        </Link>
        {repository.private ? (
          <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-micro text-muted-foreground">private</span>
        ) : undefined}
      </>
    ),
  },
  {
    id: "latest-run",
    header: "Latest run",
    cell: (repository) =>
      repository.latestRunId ? (
        <div className="flex items-center gap-2">
          <Link
            href={`/runs/${repository.latestRunId}`}
            className="inline-flex items-center gap-2 underline-offset-2 hover:underline"
            aria-label={`Open latest run for ${repository.owner}/${repository.name}`}
          >
            <StatusBadge value={repository.latestRunDecision ?? repository.latestRunStatus} />
            <span className="text-meta text-muted-foreground">{when(repository.latestRunAt)}</span>
          </Link>
        </div>
      ) : (
        <span className="text-meta text-muted-foreground">
          no runs yet ·{" "}
          <Link
            href={`/try?repository=${encodeURIComponent(repository.id)}`}
            className="font-medium text-primary hover:underline"
          >
            check now
          </Link>{" "}
          ·{" "}
          <Link
            href={`/setup?repositoryId=${encodeURIComponent(repository.id)}`}
            className="text-primary hover:underline"
          >
            setup
          </Link>
        </span>
      ),
  },
  {
    id: "findings",
    header: "Findings",
    align: "end",
    cell: (repository) =>
      repository.latestRunId && repository.openFindings > 0 ? (
        <Link
          href={`/runs/${repository.latestRunId}/findings`}
          className="font-medium tabular-nums text-primary underline underline-offset-2"
          aria-label={`Review ${repository.openFindings} findings in ${repository.owner}/${repository.name}`}
        >
          {repository.openFindings}
        </Link>
      ) : (
        <span className="tabular-nums">{repository.latestRunId ? repository.openFindings : "—"}</span>
      ),
  },
  {
    id: "boards",
    header: "Supply-tracked boards",
    align: "end",
    cell: (repository) => <span className="tabular-nums">{repository.watchedBoards}</span>,
  },
  {
    id: "supply",
    header: "Supply alerts (recorded)",
    align: "end",
    cell: (repository) => <span className="tabular-nums">{repository.openSupplyFindings}</span>,
  },
];

function RepositorySections({ groups }: Readonly<{ groups: RepositoryGroup[] }>) {
  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => (
        <Panel key={group.accountLogin} title={group.accountLogin} tone="section">
          <DataTable
            caption={`Repositories under ${group.accountLogin}`}
            columns={repositoryColumns}
            rows={group.repositories}
            rowKey={(repository) => repository.id}
            empty={<p className="text-sm text-muted-foreground">No repositories in this account yet.</p>}
          />
        </Panel>
      ))}
    </div>
  );
}

/** Each card with a picture costs a report download, so the rest stay one click away. */
const shownBoards = 6;

/** A primary action first; advanced run tables and telemetry stay on demand.
 * A GitHub repository can contain several KiCad board projects. Neither is a
 * CAD workspace, and creating a workspace is not a prerequisite to a run.
 */
function ConnectedBoardNextAction({
  groups,
  firstRun,
}: Readonly<{ groups: RepositoryGroup[]; firstRun: FirstRunAccess }>) {
  const repos = groups.flatMap((group) => group.repositories);
  const priority = [...repos].sort((a, b) => {
    const urgency = (repo: (typeof repos)[number]) => {
      if (repo.openFindings > 0 && repo.latestRunId) return 0;
      if (!repo.latestRunId) return 1;
      return 2;
    };
    return urgency(a) - urgency(b) || a.name.localeCompare(b.name);
  });
  return (
    <section aria-labelledby="choose-board-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">Your next action</p>
          <h2 id="choose-board-heading" className="mt-1 font-display text-2xl font-semibold tracking-tight">
            Choose a board to review
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Start with a GitHub repository. CAD projects are optional and can be managed later.
          </p>
        </div>
        <Link
          href="/setup"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
        >
          <Plus className="size-4" aria-hidden="true" />
          Choose another repository
        </Link>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {priority.slice(0, shownBoards).map((repo) => {
          const needsReview = repo.openFindings > 0 && Boolean(repo.latestRunId);
          const needsSetup = !repo.latestRunId;
          const reviewRepository = canonicalRepositoryName(`${repo.owner}/${repo.name}`);
          let action = "Open latest review";
          let stateLabel = "Recent review available";
          let href = `/runs/${repo.latestRunId}`;
          if (needsReview) {
            action = "Review findings";
            stateLabel = `${repo.openFindings} ${repo.openFindings === 1 ? "thing" : "things"} to look at`;
            href += "/findings";
          } else if (needsSetup) {
            // The browser check needs no setup and no rollout, so it is what a new board offers first.
            action = "Check it now";
            stateLabel = firstRun.gatedRepositoryIds.has(repo.id)
              ? "Not checked yet · Hosted checks awaiting rollout"
              : "Not checked yet · Eligible for hosted checks";
            href = `/try?repository=${encodeURIComponent(repo.id)}`;
          } else if (repo.latestRunStatus !== "completed") {
            action = "Check run status";
            stateLabel = "Check in progress or incomplete";
          }
          return (
            <article
              key={repo.id}
              className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-e1"
            >
              {/* Takes the spare height, so the buttons of a row line up whatever the name length. */}
              <div className="flex-1">
                <BoardThumbnail runId={repo.latestRunId} label={`${repo.owner}/${repo.name}`} />
                <h3 className="mt-3 break-words text-lg font-semibold text-foreground">
                  {repo.owner}/{repo.name}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">{stateLabel}</p>
              </div>
              <Link
                href={href}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
              >
                {action} <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
              {needsSetup ? (
                <Link
                  href={`/setup?repositoryId=${encodeURIComponent(repo.id)}`}
                  className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline"
                >
                  Check every pull request
                </Link>
              ) : null}
              {repo.latestRunId ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-3">
                  <Link
                    href={`/runs/${encodeURIComponent(repo.latestRunId)}/design`}
                    className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline"
                  >
                    View PCB / schematic
                  </Link>
                  {reviewRepository ? (
                    <Link
                      href={`/reviews?repository=${encodeURIComponent(reviewRepository)}`}
                      className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline"
                    >
                      Review decisions
                    </Link>
                  ) : null}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
      {repos.length > shownBoards ? (
        <Link
          href="/setup"
          className="inline-flex min-h-10 items-center text-sm font-medium text-primary hover:underline"
        >
          See all {repos.length} connected repositories
        </Link>
      ) : null}
    </section>
  );
}

function GitHubAccessUnavailablePanel() {
  return (
    <section className="rounded-xl border border-border bg-card p-6" aria-label="GitHub access verification">
      <h2 className="text-lg font-semibold">GitHub repository access unavailable</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Current GitHub App permissions could not be verified. Your saved repositories have not been changed.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Link
          className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground"
          href="/dashboard"
        >
          Retry access check
        </Link>
        <a
          href="https://github.com/settings/installations"
          className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline"
        >
          Review GitHub App access
        </a>
      </div>
    </section>
  );
}

function DashboardBody({
  hasSession,
  hasInstallation,
  groups,
  summary,
  designEvidence,
  accessUnavailable,
}: Readonly<{
  hasSession: boolean;
  accessUnavailable: boolean;
  hasInstallation: boolean;
  groups: RepositoryGroup[];
  summary: DashboardRepositorySummary;
  designEvidence?: ViewerDesignEvidence;
}>) {
  if (!hasSession) {
    return (
      <div className="flex flex-col gap-4">
        <ReviewEmptyVisualPreview
          mode="onboarding"
          actionHref="/api/auth/github/login"
          actionLabel="Sign in to connect a board"
        />
        <SignInRequiredPanel />
      </div>
    );
  }
  if (accessUnavailable) return <GitHubAccessUnavailablePanel />;
  if (summary.repositories === 0) {
    return (
      <div className="flex flex-col gap-4">
        <ReviewEmptyVisualPreview mode="onboarding" actionLabel="Connect your first board" />
        <NoRepositoriesPanel hasInstallation={hasInstallation} />
      </div>
    );
  }

  const firstRun = firstRunAvailability(groups);
  const showRolloutBlockerFirst =
    firstRun.gated > 0 && firstRun.eligible === 0 && firstRun.withoutRuns === summary.repositoriesWithoutRuns;

  const latestRunsCompleted = groups.every((group) =>
    group.repositories.every((repository) => !repository.latestRunId || repository.latestRunStatus === "completed"),
  );

  return (
    <div className="flex flex-col gap-5">
      {designEvidence ? <RealDesignEvidencePanel evidence={designEvidence} /> : null}
      {showRolloutBlockerFirst ? <SetupInProgressBanner summary={summary} access={firstRun} /> : null}
      <ConnectedBoardNextAction groups={groups} firstRun={firstRun} />
      <details aria-label="Advanced engineering details" className="rounded-xl border border-border bg-card px-5 py-4">
        <summary className="min-h-9 cursor-pointer text-sm font-semibold text-muted-foreground hover:text-primary">
          Activity and engineering details
        </summary>
        <div className="mt-5 space-y-5 border-t border-border pt-5">
          <AttentionBanner
            summary={summary}
            groups={groups}
            firstRun={firstRun}
            suppressSetupBanner={showRolloutBlockerFirst}
          />
          <RecordedHardwareWork groups={groups} />
          {summary.repositoriesWithoutRuns > summary.repositories / 2 ? (
            <ReviewEmptyVisualPreview mode="onboarding" />
          ) : null}
          {summary.repositoriesWithOpenFindings === 0 &&
          summary.repositoriesWithoutRuns === 0 &&
          summary.supplyAlerts === 0 &&
          latestRunsCompleted ? (
            <section className="rounded-md border border-border bg-card p-5" aria-label="Latest checks">
              <h2 className="text-lg font-semibold text-foreground">No open findings recorded in the latest runs</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                This is not a live safety assessment or permission to fabricate. Open a run to inspect its exact source
                and evidence.
              </p>
              <Link
                href="/runs"
                className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-primary underline"
              >
                Inspect recorded readiness runs →
              </Link>
            </section>
          ) : null}
          {summary.repositories > 5 ? (
            <details className="rounded-xl border border-border bg-card" aria-label="All connected repositories">
              <summary className="min-h-12 cursor-pointer px-5 py-4 text-sm font-semibold hover:text-primary">
                Browse all {summary.repositories} connected repositories
              </summary>
              <div className="border-t border-border p-4">
                <RepositorySections groups={groups} />
              </div>
            </details>
          ) : (
            <RepositorySections groups={groups} />
          )}
          <OperationalSummarySection summary={summary} />
        </div>
      </details>
    </div>
  );
}

export default async function DashboardPage() {
  const viewer = await viewerAuthorization();
  const { state, groups } = await loadViewerRepositoryResult(viewer.session);
  const summary = summarizeViewerRepositories(groups);
  const designEvidence = await loadViewerDesignEvidence(viewer.session, groups);

  return (
    <AppShell viewerNav={<ViewerNav />} breadcrumbs={[{ href: "/", label: "Home" }, { label: "Dashboard" }]}>
      <main id="main-content" className="mx-auto flex w-full max-w-[1600px] flex-col gap-5 px-6 py-6">
        <header>
          <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Your connected boards and what to do next.</p>
        </header>
        <DashboardBody
          hasSession={Boolean(viewer.session)}
          hasInstallation={Boolean(viewer.session?.installationIds?.length)}
          accessUnavailable={state === "access-unavailable"}
          groups={groups}
          summary={summary}
          {...(designEvidence ? { designEvidence } : {})}
        />
      </main>
    </AppShell>
  );
}
