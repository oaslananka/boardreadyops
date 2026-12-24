import Link from "next/link";
import type { ReactNode } from "react";
import {
  findingDomainFromRule,
  findingGuidance,
  githubFindingSourceUrl,
  recordedVirtualBomNotice,
} from "../lib/finding-guidance.js";
import { releaseRepositoryDispatchAvailability } from "../lib/release-rollout.js";
import type { RunDashboardFilters, RunDetail } from "../lib/run-dashboard.js";
import { formatArtifactBytes, formatRunDate, formatRunDuration } from "../lib/run-dashboard.js";
import { buildRunEvidenceGraph } from "../lib/run-evidence-graph.js";
import { runVerdict } from "../lib/run-verdict.js";
import { cn } from "../lib/utils.js";
import { BoardReportFrame } from "./board-report-frame.js";
import { CopyButton } from "./copy-button.js";
import { FindingWaiverButton } from "./finding-waiver-button.js";
import { ManufacturingArchivePreview } from "./manufacturing-archive-preview.js";
import { RunActionBar } from "./run-action-bar.js";
import { RunLiveRefresh } from "./run-live-refresh.js";
import { RunReviewPath } from "./run-review-queue.js";
import { Button, buttonVariants } from "./ui/button.js";
import { Input } from "./ui/input.js";
import { NativeSelect } from "./ui/native-select.js";
import {
  Alert,
  AppShell,
  Definition,
  DefinitionGrid,
  EmptyState,
  humanize,
  Pagination,
  Panel,
  StatusBadge,
} from "./ui.js";
import { ViewerNav } from "./viewer-nav.js";

type ArtifactDetail = RunDetail["artifacts"][number];
type AttemptDetail = RunDetail["attempts"][number];
type FindingDetail = RunDetail["findings"][number];

export type RunView = "artifacts" | "attempts" | "audit" | "design" | "findings" | "publication" | "summary";

const primaryNavigationItems: ReadonlyArray<{ view: RunView; label: string; suffix: string }> = [
  { view: "summary", label: "Overview", suffix: "" },
  { view: "findings", label: "Findings", suffix: "/findings" },
  { view: "design", label: "PCB / Schematic", suffix: "/design" },
];

const evidenceNavigationItems: ReadonlyArray<{ view: RunView; label: string; suffix: string }> = [
  { view: "attempts", label: "Attempts", suffix: "/attempts" },
  { view: "artifacts", label: "Artifacts", suffix: "/artifacts" },
  { view: "publication", label: "Publication", suffix: "/publication" },
  { view: "audit", label: "Audit", suffix: "/audit" },
];

function RunNavigationLink({
  item,
  active,
  runId,
}: Readonly<{ item: { view: RunView; label: string; suffix: string }; active: RunView; runId: string }>) {
  return (
    <li>
      <Link
        href={`/runs/${runId}${item.suffix}`}
        aria-current={active === item.view ? "page" : undefined}
        className={
          "flex min-h-11 items-center whitespace-nowrap rounded-t-md border-b-2 px-3 py-2 text-sm font-medium " +
          (active === item.view
            ? "border-primary text-foreground"
            : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground")
        }
      >
        {item.label}
      </Link>
    </li>
  );
}

function RunNavigation({ runId, active }: Readonly<{ runId: string; active: RunView }>) {
  const moreActive = evidenceNavigationItems.some((item) => item.view === active);
  return (
    <nav className="flex min-w-0 flex-col gap-2" aria-label="Run investigation">
      <ul className="flex min-w-0 gap-1 overflow-x-auto border-b border-border">
        {primaryNavigationItems.map((item) => (
          <RunNavigationLink key={item.view} item={item} active={active} runId={runId} />
        ))}
      </ul>
      <details open={moreActive} className="rounded-md border border-border/70 bg-card">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground">
          More evidence <span className="text-xs font-normal">(execution, artifacts, publication, audit)</span>
        </summary>
        <ul className="flex flex-wrap gap-1 border-t border-border px-2 py-1">
          {evidenceNavigationItems.map((item) => (
            <RunNavigationLink key={item.view} item={item} active={active} runId={runId} />
          ))}
        </ul>
      </details>
    </nav>
  );
}

export function RunHeader({
  run,
  signedIn,
  returnPath,
  headingTag: HeadingTag = "h1",
}: Readonly<{ run: RunDetail; signedIn: boolean; returnPath: string; headingTag?: "h1" | "h2" | "div" }>) {
  const dispatch = releaseRepositoryDispatchAvailability(run.repository);
  const dispatchProps = dispatch.enabled ? {} : { dispatchBlockedReason: dispatch.reason };
  return (
    <header className="flex min-w-0 flex-col gap-4 rounded-md border border-border bg-card p-5 shadow-e2 lg:flex-row lg:items-start lg:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-medium text-primary">Release readiness</p>
        <HeadingTag className="break-words text-xl font-bold text-foreground">{run.repository}</HeadingTag>
        <p className="run-identity-meta mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>{run.repositoryPrivate ? "Private repository" : "Public repository"}</span>
          <span className="min-w-0 break-all">
            Run <code>{run.id}</code>
          </span>
          <span>
            Commit <code>{run.commitSha.slice(0, 12)}</code>
          </span>
          <span className="min-w-0 break-all">
            <code>{run.ref}</code>
          </span>
        </p>
      </div>
      <div className="flex min-w-0 flex-col items-start gap-3 lg:max-w-sm lg:shrink lg:items-end">
        <fieldset>
          <legend className="sr-only">Readiness score</legend>
          <div className="run-readiness-signature flex flex-col items-center rounded-md border border-border bg-muted px-4 py-2">
            <strong
              className={`${run.readinessScore === undefined ? "text-sm" : "text-2xl"} font-bold text-foreground`}
            >
              {run.readinessScore ?? "Not reported"}
            </strong>
            <span className="text-xs text-muted-foreground">Readiness score</span>
            <span className="sr-only">
              {run.readinessScore === undefined
                ? "Readiness score unavailable"
                : `Readiness score ${run.readinessScore} out of 100`}
            </span>
          </div>
        </fieldset>
        {signedIn ? (
          <RunActionBar
            repositoryId={run.repositoryId}
            runId={run.id}
            hasPullRequest={run.pullRequestNumber !== undefined}
            {...dispatchProps}
          />
        ) : (
          <PublicRunActions
            run={run}
            returnPath={returnPath}
            dispatchBlockedReason={dispatchProps.dispatchBlockedReason}
          />
        )}
      </div>
    </header>
  );
}

function runSignInHref(returnPath: string): string {
  return `/api/auth/github/login?return_to=${encodeURIComponent(returnPath)}`;
}

function PublicRunActions({
  run,
  returnPath,
  dispatchBlockedReason,
}: Readonly<{ run: RunDetail; returnPath: string; dispatchBlockedReason: string | undefined }>) {
  if (run.pullRequestNumber === undefined) {
    return (
      <p className="text-meta text-muted-foreground">
        This run came from a branch push. Open a pull request for the branch to manage readiness or preview a release.
      </p>
    );
  }
  if (dispatchBlockedReason) return <p className="text-meta text-muted-foreground">{dispatchBlockedReason}</p>;
  return (
    <div className="flex flex-col items-start gap-2 lg:items-end">
      <a className={buttonVariants({ size: "sm", variant: "outline" })} href={runSignInHref(returnPath)}>
        Sign in to manage this run
      </a>
      <p className="text-xs text-muted-foreground lg:text-right">
        Repository access is required to re-run checks or queue a release preview. You can still inspect recorded
        evidence.
      </p>
    </div>
  );
}

export function RunPageFrame({
  run,
  active,
  signedIn,
  children,
  liveRefresh,
}: Readonly<{ run: RunDetail; active: RunView; signedIn: boolean; children: ReactNode; liveRefresh?: boolean }>) {
  const currentItem = [...primaryNavigationItems, ...evidenceNavigationItems].find((item) => item.view === active);
  const currentLabel = currentItem?.label ?? "Run";
  const returnPath = `/runs/${encodeURIComponent(run.id)}${currentItem?.suffix ?? ""}`;
  return (
    <AppShell
      viewerNav={<ViewerNav />}
      breadcrumbs={[
        { href: "/", label: "Home" },
        { href: `/repositories/${run.repositoryId}`, label: run.repository },
        { label: currentLabel },
      ]}
    >
      <main
        className={`mx-auto flex w-full max-w-6xl flex-col gap-4 ${active === "design" ? "px-4 py-4 sm:px-6 sm:py-8" : "px-6 py-8"}`}
        id="main-content"
      >
        <details className="rounded-md border border-border bg-card lg:hidden">
          <summary className="cursor-pointer px-4 py-3 text-sm text-foreground">
            <span className="block break-words font-semibold">{run.repository}</span>
            <span className="block text-xs text-muted-foreground">
              Commit {run.commitSha.slice(0, 12)} · Run details and actions
            </span>
          </summary>
          <div className="p-2 pt-0">
            <RunHeader run={run} headingTag="h2" signedIn={signedIn} returnPath={returnPath} />
          </div>
        </details>
        <div className="hidden lg:block">
          <RunHeader run={run} signedIn={signedIn} returnPath={returnPath} />
        </div>
        <RunVerdictBanner run={run} compact={active === "design" && run.investigationState === "partial_data"} />
        {liveRefresh ? <RunLiveRefresh enabled /> : null}
        <RunNavigation runId={run.id} active={active} />
        <RunStateNotice run={run} compact={active === "design"} />
        <div className="flex flex-col gap-4">{children}</div>
      </main>
    </AppShell>
  );
}

const verdictBandClass: Record<"success" | "danger" | "warning" | "info", string> = {
  success: "border-success/40 bg-success-surface",
  danger: "border-danger/40 bg-danger-surface",
  warning: "border-warning/40 bg-warning-surface",
  info: "border-info/40 bg-info-surface",
};

const verdictTextClass: Record<"success" | "danger" | "warning" | "info", string> = {
  success: "text-success",
  danger: "text-danger",
  warning: "text-warning",
  info: "text-info",
};

/**
 * The answer, before anything else on the page.
 *
 * Deliberately not a Panel: a panel is one card among many and reads as another section to
 * scan. This is the sentence the reader came for, so it is given the top of the page, the
 * largest type on it, and a single next step.
 */
function RunVerdictBanner({ run, compact = false }: Readonly<{ run: RunDetail; compact?: boolean }>) {
  const verdict = runVerdict(run);
  return (
    <section
      className={`rounded-md border ${compact ? "px-4 py-2" : "p-5"} ${verdictBandClass[verdict.tone]}`}
      aria-labelledby="run-verdict-headline"
    >
      <div
        className={
          compact
            ? "flex flex-wrap items-center justify-between gap-2"
            : "flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
        }
      >
        <div>
          <h2
            id="run-verdict-headline"
            className={`${compact ? "text-base" : "text-xl"} font-bold ${verdictTextClass[verdict.tone]}`}
          >
            {verdict.headline}
          </h2>
          <p className={compact ? "text-xs text-foreground" : "mt-1 text-sm text-foreground"}>
            {compact ? "No accepted signed result" : verdict.detail}
          </p>
        </div>
        {verdict.action ? (
          <Link
            href={verdict.action.href}
            className={
              compact
                ? "inline-flex min-h-11 shrink-0 items-center text-sm font-medium text-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                : "w-fit rounded-md border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-accent"
            }
          >
            {compact ? "Inspect evidence" : verdict.action.label}
          </Link>
        ) : undefined}
      </div>
    </section>
  );
}

export { RunUnavailable } from "./run-unavailable.js";

export function RunStateNotice({ run, compact = false }: Readonly<{ run: RunDetail; compact?: boolean }>) {
  if (run.investigationState === "dead_letter") {
    return (
      <Alert title="Recovery requires operator action" tone="danger">
        <p>
          {run.deadLetterCount} reconciliation item{run.deadLetterCount === 1 ? " is" : "s are"} in dead-letter state.
          The visible result is preserved, but automated recovery has stopped for those items and needs the deployment
          operator to intervene.
        </p>
        <Link href={`/runs/${run.id}/audit`}>See what to report and to whom</Link>
      </Alert>
    );
  }
  if (run.investigationState === "partial_data") {
    const evidenceLimitations = (
      <>
        <p>This run finished without an accepted signed result. Readiness is not verified.</p>
        <p>
          {run.attempts.some((attempt) => attempt.workflowRunUrl)
            ? "A GitHub Actions run is linked to this record. Inspect its recorded attempt for details; workflow logs do not replace a signed result."
            : "No GitHub Actions run is linked to this record, so workflow logs cannot be assumed to exist."}
        </p>
        <Link href={`/runs/${run.id}/publication`}>Review publication state</Link>
      </>
    );
    // The verdict banner directly above the design already states that readiness is unverified.
    // Keep the secondary evidence detail available by keyboard without pushing source artwork below the fold.
    if (compact) {
      return (
        <details className="rounded-md border border-warning/40 bg-warning-surface text-sm text-foreground">
          <summary className="cursor-pointer px-4 py-3 font-medium text-warning focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            Additional evidence limitations · no signed result
          </summary>
          <div className="space-y-2 border-t border-warning/30 px-4 py-3 text-muted-foreground">
            {evidenceLimitations}
          </div>
        </details>
      );
    }
    return (
      <Alert title="This run has partial data" tone="warning">
        {evidenceLimitations}
      </Alert>
    );
  }
  if (run.investigationState === "reconciliation") {
    return (
      <Alert title="Reconciliation is active" tone="warning">
        <p>
          {run.reconciliationCount} recovery item{run.reconciliationCount === 1 ? " is" : "s are"} checking external and
          durable state. The current run result remains visible while recovery converges.
        </p>
        <Link href={`/runs/${run.id}/attempts`}>Review attempts and lifecycle transitions</Link>
      </Alert>
    );
  }
  if (run.investigationState === "stale") {
    return (
      <Alert title="This run may be stale" tone="warning">
        <p>The run is non-terminal and has not recorded activity for more than 15 minutes.</p>
        <Link href={`/runs/${run.id}/attempts`}>Inspect the execution timeline</Link>
      </Alert>
    );
  }
  if (run.investigationState === "failed" || run.investigationState === "timed_out") {
    return (
      <Alert title={run.investigationState === "timed_out" ? "Run timed out" : "Run failed"} tone="danger">
        <p>Review the latest attempt and blocking findings before retrying or approving a release.</p>
        <Link href={`/runs/${run.id}/attempts`}>Open attempt diagnostics</Link>
      </Alert>
    );
  }
  if (run.investigationState === "superseded") {
    return (
      <Alert title="A newer run superseded this result" tone="info">
        <p>This page is kept for history. For the current answer, use the newest Check Run.</p>
      </Alert>
    );
  }
  return null;
}

function githubRepositoryBaseUrl(run: RunDetail): string {
  const [owner = "", repository = ""] = run.repository.split("/", 2);
  return `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}`;
}

function GitHubActionsReportHint({ run }: Readonly<{ run: RunDetail }>) {
  const workflowRunUrl = run.attempts.find((attempt) => attempt.workflowRunUrl)?.workflowRunUrl;
  if (!workflowRunUrl) return null;
  return (
    <div className="mt-3 space-y-2 text-sm">
      <p className="text-muted-foreground">
        GitHub Actions report uploads are separate from BoardReadyOps-managed artifacts. A linked workflow exists, but
        its report files may not have been uploaded or may have expired. They are not a signed manufacturing package.
      </p>
      <a
        href={workflowRunUrl}
        className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-2"
      >
        Inspect GitHub Actions reports
      </a>
    </div>
  );
}

function BoardsPanel({ run }: Readonly<{ run: RunDetail }>) {
  if (run.boards.length === 0) {
    return (
      <Panel id="boards" title="Board BOM evidence">
        <p className="text-sm text-muted-foreground">
          No per-board BOM snapshots were captured for this run. This does not establish that the repository has no
          boards or BOM. The Review and visual evidence cannot substitute for a Run-backed component snapshot.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href={`/runs/${encodeURIComponent(run.id)}/artifacts`}>Inspect Run artifacts</Link>
          </Button>
          {/^[0-9a-f]{40}$/iu.test(run.commitSha) ? (
            <Button asChild variant="ghost">
              <a
                href={`${githubRepositoryBaseUrl(run)}/tree/${run.commitSha}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Inspect exact source
              </a>
            </Button>
          ) : null}
        </div>
      </Panel>
    );
  }
  return (
    <Panel
      id="boards"
      title="Board BOM evidence"
      description="Per-board component snapshots captured during this run, not proof of shipment or fabrication approval."
    >
      <p className="mb-3 text-xs text-muted-foreground">
        These board IDs identify recorded BOM snapshots only. Findings and Review decisions are not automatically
        assigned per board. The source commit for this run is <code>{run.commitSha}</code>.
      </p>
      <ul className="flex flex-col gap-3">
        {run.boards.map((board) => (
          <li key={board.boardId} className="rounded-md border border-border bg-card p-3">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-sm text-foreground">{board.displayName}</strong>
              {board.riskyLifecycleCount > 0 ? (
                <StatusBadge value="warning" label={`${board.riskyLifecycleCount} at lifecycle risk`} />
              ) : null}
            </div>
            <p className="mt-1 break-all text-xs">
              Project: <code>{board.project}</code>
            </p>
            <p className="mt-1 break-all text-xs text-muted-foreground">
              Board record: <code>{board.boardId}</code>
            </p>
            {githubFindingSourceUrl(run.repository, run.commitSha, board.project) ? (
              <p className="mt-1 text-xs">
                <a
                  href={githubFindingSourceUrl(run.repository, run.commitSha, board.project)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline underline-offset-2"
                >
                  View project at this exact commit ↗
                </a>
              </p>
            ) : null}
            <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
              <div>
                <dt className="text-xs uppercase text-muted-foreground">Components</dt>
                <dd className="text-sm text-foreground">{board.componentCount}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-muted-foreground">With part number</dt>
                <dd className="text-sm text-foreground">{board.identifiedComponentCount}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-muted-foreground">Without part number</dt>
                <dd className="text-sm text-foreground">{board.unidentifiedComponentCount}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-muted-foreground">Captured</dt>
                <dd className="text-sm text-foreground">{formatRunDate(board.capturedAt)}</dd>
              </div>
            </dl>
            {board.componentCount === 0 ? (
              <div className="mt-3 rounded-md border border-border bg-muted/30 p-3 text-sm">
                <p className="font-medium text-foreground">No components were captured for this board.</p>
                <p className="mt-1 text-muted-foreground">
                  An empty recorded snapshot does not prove that the source board has no components or BOM. Check the
                  recorded project and BOM extraction for this run before changing the design or assessing part risk.
                </p>
                <Link
                  href={`/runs/${encodeURIComponent(run.id)}/artifacts`}
                  className="mt-1 inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-2"
                >
                  Inspect Run artifacts
                </Link>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const CATEGORY_LABEL: Record<string, string> = {
  electrical: "Electrical",
  manufacturability: "Manufacturability (DFM)",
  assembly: "Assembly (DFA)",
  testability: "Testability (DFT)",
  sourcing: "Sourcing / BOM",
  release: "Release",
  unclassified: "Other",
};

function categoryLabel(category: string): string {
  return CATEGORY_LABEL[category] ?? humanize(category);
}

/**
 * Per-domain finding rollup for the whole run, independent of the findings table's own
 * filter/pagination -- run.categoryBreakdown (apps/web/lib/run-dashboard.ts) answers "what does
 * this run look like overall". Renders nothing for a run with no recorded category data (older
 * runs predating the findings.category column) rather than showing a fabricated all-zero grid.
 */
function CategoryBreakdownPanel({ run }: Readonly<{ run: RunDetail }>) {
  if (run.categoryBreakdown.length === 0) {
    return null;
  }
  return (
    <Panel
      title="Findings by domain"
      description="Per-domain finding counts for this run, independent of the findings table's current filter."
      id="category-breakdown"
      tone="section"
    >
      <section className="relative overflow-x-auto" aria-label="Findings by domain table">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border text-xs uppercase text-muted-foreground">
              <th scope="col" className="py-2 pr-3">
                Domain
              </th>
              <th scope="col" className="py-2 pr-3">
                Findings
              </th>
              <th scope="col" className="py-2 pr-3">
                Critical
              </th>
              <th scope="col" className="py-2 pr-3">
                High
              </th>
              <th scope="col" className="py-2 pr-3">
                Medium
              </th>
              <th scope="col" className="py-2 pr-3">
                Low
              </th>
            </tr>
          </thead>
          <tbody>
            {run.categoryBreakdown.map((entry) => (
              <tr key={entry.category} className="border-b border-border last:border-b-0">
                <td className="py-2 pr-3">{categoryLabel(entry.category)}</td>
                <td className="py-2 pr-3">{entry.total}</td>
                <td className="py-2 pr-3">{entry.critical}</td>
                <td className="py-2 pr-3">{entry.high}</td>
                <td className="py-2 pr-3">{entry.medium}</td>
                <td className="py-2 pr-3">{entry.low}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </Panel>
  );
}

/**
 * Only offer a copyable shell command when the repository identity is a simple
 * owner/name. The persisted repository name is display data, not trusted shell
 * source. No --head override: the CLI must inspect the user's local checkout.
 */
export function reviewPublishCommand(run: Pick<RunDetail, "repository" | "pullRequestNumber">): string | undefined {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(run.repository)) return undefined;
  const pr = run.pullRequestNumber;
  if (pr !== undefined && (!Number.isSafeInteger(pr) || pr <= 0)) return undefined;
  const command = `boardreadyops review publish . --repo ${run.repository}`;
  return pr === undefined ? command : `${command} --pr ${pr}`;
}

function ReviewLifecyclePanel({ run }: Readonly<{ run: RunDetail }>) {
  const publishCommand = reviewPublishCommand(run);
  return (
    <Panel
      id="review-lifecycle"
      title="Run → Triage → Review"
      description="Execution evidence and an explicit review decision are different records."
      tone="section"
    >
      {run.reviewId ? (
        <div className="flex flex-col gap-2 text-sm">
          <p>
            A published Review references this run. Review decisions and approvals belong to that Review, not to the
            readiness result alone.
          </p>
          <Link
            href={`/reviews/${encodeURIComponent(run.reviewId)}`}
            className="text-primary underline underline-offset-2"
          >
            Open review for this run →
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-3 text-sm">
          <p className="text-muted-foreground">
            No Review is published for this exact run. A failing run can have actionable findings while My Work and
            Reviews remain empty; nothing is automatically approved or sent to manufacturing.
          </p>
          <ol className="list-decimal space-y-3 pl-5">
            <li>
              <Link
                href={`/runs/${encodeURIComponent(run.id)}/findings`}
                className="text-primary underline underline-offset-2"
              >
                Inspect this run’s findings
              </Link>
              <span className="text-muted-foreground">
                {" "}
                on source commit <code className="break-all">{run.commitSha}</code>
                {run.pullRequestNumber !== undefined ? ` (PR #${run.pullRequestNumber})` : ""}.
              </span>
            </li>
            <li>
              {run.status === "completed" && run.decision === "pass" ? (
                <>
                  This readiness run passed for the recorded commit. No source fix is required by this result. Confirm{" "}
                  <code>git rev-parse HEAD</code> matches the commit you intend to review. If you change the source,
                  re-run readiness: an older result cannot validate a newer revision.
                </>
              ) : run.status === "failed" || run.decision === "fail" ? (
                <>
                  Fix the source locally, push a new commit, and re-run readiness. Confirm{" "}
                  <code>git rev-parse HEAD</code> matches the exact commit you intend to review; an older run cannot
                  prove a newer fix.
                </>
              ) : (
                <>
                  Check the readiness result and findings when this run finishes. Confirm{" "}
                  <code>git rev-parse HEAD</code> matches the source commit before publishing Review evidence.
                </>
              )}
            </li>
            <li>
              Publish Review evidence <strong>explicitly</strong> from the checked-out project using the configured CLI
              and authorized <code>BOARDREADYOPS_TOKEN</code>.
              {publishCommand ? (
                <section
                  // biome-ignore lint/a11y/noNoninteractiveTabindex: axe requires a scrollable region to be keyboard-reachable
                  tabIndex={0}
                  aria-label="Publish Review command"
                  className="mt-2 min-w-0 max-w-full overflow-x-auto rounded-md border border-border bg-muted p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <code className="whitespace-pre text-xs">{publishCommand}</code>
                </section>
              ) : (
                <p className="mt-1 text-muted-foreground">
                  Use <code>boardreadyops review publish</code> with your authorized repository identity.
                </p>
              )}
              <p className="mt-1 text-xs text-muted-foreground">
                Publishing analyzes the local source and creates a separate run/review record. It does not convert or
                approve this GitHub Actions run; the published head SHA and evidence must be checked again in Review. A
                multi-board repository may need a specific project configuration.
              </p>
            </li>
          </ol>
          <Link href="/reviews#publish-review" className="text-primary underline underline-offset-2">
            Review publishing requirements →
          </Link>
        </div>
      )}
    </Panel>
  );
}

function RunSummaryPanel({ run }: Readonly<{ run: RunDetail }>) {
  return (
    <Panel
      title="Run summary"
      description="Repository, source, execution, and result metadata."
      id="summary"
      tone="section"
    >
      <DefinitionGrid>
        <Definition label="Outcome">
          <StatusBadge
            value={
              run.investigationState === "partial_data"
                ? "readiness_not_verified"
                : (run.decision ?? run.conclusion ?? run.status)
            }
          />
        </Definition>
        <Definition label="Trigger">{humanize(run.triggerKind)}</Definition>
        <Definition label="Pull request">
          {run.pullRequestNumber ? `#${run.pullRequestNumber}` : "Not a pull request"}
        </Definition>
        <Definition label="Started">{formatRunDate(run.startedAt)}</Definition>
        <Definition label="Completed">{formatRunDate(run.completedAt)}</Definition>
        <Definition label="Duration">{formatRunDuration(run.durationMs)}</Definition>
        <Definition label="Last activity">{formatRunDate(run.lastActivityAt)}</Definition>
      </DefinitionGrid>
    </Panel>
  );
}

function formatProductionYield(firstPassYieldBps: number | undefined): string {
  if (firstPassYieldBps === undefined) return "Not reported";
  const percentage = (firstPassYieldBps / 100).toFixed(2).replace(/\.?0+$/u, "");
  return `${percentage}%`;
}

type ProductionReleaseMetrics = {
  batchCount: number;
  quantity: number;
  firstPassYieldBps: number | undefined;
  reworkCount: number;
  scrapCount: number;
  defectCount: number;
};

function summarizeProductionBatches(batches: RunDetail["productionBatches"]): ProductionReleaseMetrics {
  let quantity = 0;
  let yieldedQuantity = 0;
  let weightedYield = 0;
  let reworkCount = 0;
  let scrapCount = 0;
  let defectCount = 0;

  for (const batch of batches) {
    quantity += batch.quantity;
    reworkCount += batch.reworkCount;
    scrapCount += batch.scrapCount;
    defectCount += batch.defects.reduce((total, defect) => total + defect.count, 0);
    if (batch.firstPassYieldBps !== undefined) {
      yieldedQuantity += batch.quantity;
      weightedYield += batch.firstPassYieldBps * batch.quantity;
    }
  }

  return {
    batchCount: batches.length,
    quantity,
    firstPassYieldBps: yieldedQuantity > 0 ? Math.round(weightedYield / yieldedQuantity) : undefined,
    reworkCount,
    scrapCount,
    defectCount,
  };
}

function formatYieldDelta(current: number | undefined, previous: number | undefined): string {
  if (current === undefined || previous === undefined) return "Not comparable";
  const delta = (current - previous) / 100;
  const prefix = delta > 0 ? "+" : "";
  return `${prefix}${delta.toFixed(2).replace(/\.?0+$/u, "")} pp`;
}

function ProductionOutcomesPanel({ run }: Readonly<{ run: RunDetail }>) {
  if (run.productionBatches.length === 0) return null;

  const current = run.productionSummary ?? summarizeProductionBatches(run.productionBatches);
  const previous = run.productionBaseline;

  return (
    <Panel
      id="production-outcomes"
      title="Production outcomes"
      description="Release-linked manufacturing observations. Use them to compare outcomes; correlation alone does not prove a release caused a manufacturing change."
    >
      <section
        aria-label="Production release comparison"
        className="mb-4 rounded-md border border-border bg-muted/30 p-3"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Release comparison</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              This release is summarized across all imported batches.
              {previous ? " The baseline is the most recent earlier release with production evidence." : ""}
            </p>
          </div>
          {previous ? (
            <Link className="text-sm text-primary underline underline-offset-2" href={`/runs/${previous.runId}`}>
              Previous release {previous.commitSha.slice(0, 7)}
            </Link>
          ) : null}
        </div>
        <div className="mt-3">
          <DefinitionGrid>
            <Definition label="This release batches">{current.batchCount}</Definition>
            <Definition label="This release quantity">{current.quantity}</Definition>
            <Definition label="This release FPY">{formatProductionYield(current.firstPassYieldBps)}</Definition>
            {previous ? (
              <>
                <Definition label="Previous batches">{previous.batchCount}</Definition>
                <Definition label="Previous quantity">{previous.quantity}</Definition>
                <Definition label="Previous FPY">{formatProductionYield(previous.firstPassYieldBps)}</Definition>
                <Definition label="Yield change">
                  {formatYieldDelta(current.firstPassYieldBps, previous.firstPassYieldBps)}
                </Definition>
                <Definition label="Rework">
                  {current.reworkCount} now · {previous.reworkCount} previous
                </Definition>
                <Definition label="Scrap">
                  {current.scrapCount} now · {previous.scrapCount} previous
                </Definition>
                <Definition label="Defects">
                  {current.defectCount} now · {previous.defectCount} previous
                </Definition>
              </>
            ) : (
              <Definition label="Previous release">No earlier production-linked release</Definition>
            )}
          </DefinitionGrid>
        </div>
      </section>
      <ul className="flex flex-col gap-3">
        {run.productionBatches.map((batch) => (
          <li key={batch.id} className="rounded-md border border-border bg-card p-3">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-sm text-foreground">{batch.manufacturer}</strong>
              <code className="text-xs">{batch.externalBatchId}</code>
              <StatusBadge value="info" label={humanize(batch.sourceKind)} />
            </div>
            <div className="mt-3">
              <DefinitionGrid>
                <Definition label="Manufactured">{batch.manufacturedOn}</Definition>
                <Definition label="Quantity">{batch.quantity}</Definition>
                <Definition label="First-pass yield">{formatProductionYield(batch.firstPassYieldBps)}</Definition>
                <Definition label="Rework">{batch.reworkCount}</Definition>
                <Definition label="Scrap">{batch.scrapCount}</Definition>
                <Definition label="Imported">{formatRunDate(batch.importedAt)}</Definition>
              </DefinitionGrid>
            </div>
            {batch.defects.length > 0 ? (
              <div className="mt-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Defect evidence</p>
                <ul className="mt-1 flex flex-col gap-1 text-sm text-foreground">
                  {batch.defects.map((defect) => (
                    <li key={`${defect.category}:${defect.code}`}>
                      {humanize(defect.category)} · <code>{defect.code}</code> · {defect.count}
                      {defect.notes ? <span className="text-muted-foreground"> · {defect.notes}</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {batch.notes ? <p className="mt-3 text-sm text-muted-foreground">Notes: {batch.notes}</p> : null}
            {batch.correctiveAction ? (
              <p className="mt-1 text-sm text-muted-foreground">Corrective action: {batch.correctiveAction}</p>
            ) : null}
            <p className="mt-3 break-all text-xs text-muted-foreground">
              Evidence: {batch.sourceName ?? "unnamed source"} · SHA-256 <code>{batch.sourceSha256}</code>
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">Showing up to 50 newest release-linked batches.</p>
    </Panel>
  );
}

function SourceRuntimePanel({ run }: Readonly<{ run: RunDetail }>) {
  const latestWorkflowRunUrl = run.attempts.find((attempt) => attempt.workflowRunUrl)?.workflowRunUrl;
  return (
    <Panel
      title="Source and runtime"
      description="Exact source identity and tool versions used by the result."
      id="source"
      tone="section"
    >
      <DefinitionGrid>
        <Definition label="Commit">
          <code>{run.commitSha}</code>
        </Definition>
        <Definition label="Ref">
          <code>{run.ref}</code>
        </Definition>
        <Definition label="Check Run">
          {run.githubCheckRunId ? <code>{run.githubCheckRunId}</code> : "Not recorded"}
        </Definition>
        <Definition label="Result contract">
          {run.resultContractVersion ? `v${run.resultContractVersion}` : "Not reported"}
        </Definition>
        <Definition label="BoardReadyOps">{run.boardReadyOpsVersion ?? "Not reported"}</Definition>
        <Definition label="KiCad">{run.kicadVersion ?? "Not reported"}</Definition>
        <Definition label="Trust mode">
          {run.trustMode === "safe" ? "Safe (restricted execution)" : humanize(run.trustMode)}
        </Definition>
        <Definition label="Safe-mode reasons">
          {run.safeModeReasons.length > 0 ? run.safeModeReasons.map(humanize).join(" · ") : "None"}
        </Definition>
        <Definition label="Policy preset">
          {run.setupPreset
            ? `${humanize(run.setupPreset)} v${run.setupPresetVersion ?? "?"} · revision ${run.setupRevision ?? "?"}`
            : "Not recorded"}
        </Definition>
        <Definition label="Setup readiness">
          {run.setupWorkflowStatus || run.setupConfigStatus
            ? `Workflow ${humanize(run.setupWorkflowStatus ?? "unknown")} · config ${humanize(run.setupConfigStatus ?? "unknown")}`
            : "Not recorded"}
        </Definition>
        <Definition label="Workflow contract">
          {run.setupWorkflowContractVersion ? `v${run.setupWorkflowContractVersion}` : "Not recorded"}
        </Definition>
      </DefinitionGrid>
      <p className="mt-3 text-xs text-muted-foreground">
        Trust mode describes execution permissions, not whether fabrication checks passed.
      </p>
      {/* The links are the only way out to GitHub from this page, so they get the touch
          minimum; `[&_a]` keeps it in one place rather than on each of the four. */}
      <nav
        className="mt-3 flex flex-wrap gap-4 text-sm [&_a]:flex [&_a]:min-h-11 [&_a]:items-center md:[&_a]:min-h-0"
        aria-label="Open this run in GitHub"
      >
        <a
          href={`${githubRepositoryBaseUrl(run)}/commit/${encodeURIComponent(run.commitSha)}`}
          className="text-primary hover:underline"
        >
          Open source commit
        </a>
        <a
          href={`${githubRepositoryBaseUrl(run)}/commit/${encodeURIComponent(run.commitSha)}/checks`}
          className="text-primary hover:underline"
        >
          Open GitHub checks
        </a>
        {latestWorkflowRunUrl ? (
          <a href={latestWorkflowRunUrl} className="text-primary hover:underline">
            Open GitHub Actions run
          </a>
        ) : null}
        {run.pullRequestNumber ? (
          <a
            href={`${githubRepositoryBaseUrl(run)}/pull/${run.pullRequestNumber}`}
            className="text-primary hover:underline"
          >
            Open pull request #{run.pullRequestNumber}
          </a>
        ) : null}
      </nav>
    </Panel>
  );
}

/** The board itself: the same picture and problem list the Action produces. */
function BoardReportPanel({ url, orderPackageUrl }: Readonly<{ url: string; orderPackageUrl?: string | undefined }>) {
  return (
    <Panel
      title="Your board"
      description="Click a problem to see where it is and how to fix it."
      actions={
        <>
          {orderPackageUrl ? (
            <a className={buttonVariants({ size: "sm" })} href={orderPackageUrl}>
              Download order package
            </a>
          ) : null}
          <a
            className={cn(buttonVariants({ size: "sm", variant: "outline" }), "hidden md:inline-flex")}
            href={url}
            target="_blank"
            rel="noreferrer"
          >
            Open full screen
          </a>
        </>
      }
    >
      <BoardReportFrame url={url} />
      {/* A phone has no room for the report inside the page; it works well on its own. */}
      <a className={cn(buttonVariants(), "w-full md:hidden")} href={url} target="_blank" rel="noreferrer">
        Open the board report
      </a>
    </Panel>
  );
}

export function SummaryView({
  run,
  boardReportUrl,
}: Readonly<{ run: RunDetail; boardReportUrl?: string | undefined }>) {
  const signedManufacturingArchive = run.artifacts.find(
    (artifact) =>
      artifact.kind === "archive" &&
      artifact.role === "manufacturing" &&
      artifact.availability === "available" &&
      Boolean(artifact.downloadUrl) &&
      artifact.downloadUrl !== "#",
  );
  return (
    <>
      {boardReportUrl ? (
        <BoardReportPanel url={boardReportUrl} orderPackageUrl={signedManufacturingArchive?.downloadUrl} />
      ) : null}
      <RunReviewPath run={run} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel
          title="Findings"
          description={`${run.findingsPage.total} matching finding${run.findingsPage.total === 1 ? "" : "s"}.`}
          actions={
            <Link href={`/runs/${run.id}/findings`} className="text-sm text-primary hover:underline">
              View all
            </Link>
          }
        >
          {run.findings.length === 0 ? (
            <EmptyState title="No findings">
              <p>The current result contains no matching findings.</p>
            </EmptyState>
          ) : (
            <ul className="flex flex-col gap-2">
              {run.findings.slice(0, 5).map((finding) => (
                <li key={finding.id} className="rounded-md border border-border bg-card p-3">
                  <div className="flex items-center gap-2">
                    <strong className="text-sm text-foreground">{finding.ruleId}</strong>
                    <StatusBadge value={finding.severity} />
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{finding.message}</p>
                  {recordedVirtualBomNotice(finding.ruleId, finding.message) ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {recordedVirtualBomNotice(finding.ruleId, finding.message)}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel
          title="Artifacts"
          description={`${run.artifactsPage.total} matching artifact${run.artifactsPage.total === 1 ? "" : "s"}.`}
          actions={
            <Link href={`/runs/${run.id}/artifacts`} className="text-sm text-primary hover:underline">
              View all
            </Link>
          }
        >
          {signedManufacturingArchive ? (
            <div className="mb-3 flex flex-col gap-2 rounded-lg border border-primary/25 bg-primary/5 p-4">
              <p className="text-sm font-semibold text-foreground">Signed manufacturing package available</p>
              <a
                href={signedManufacturingArchive.downloadUrl}
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Download signed manufacturing archive
              </a>
              <p className="text-xs text-muted-foreground">
                SHA-256: <code className="break-all font-mono">{signedManufacturingArchive.sha256}</code>
              </p>
              <p className="text-xs text-muted-foreground">
                Download is not fabrication approval. Compare this checksum with the downloaded file before any
                manufacturing decision.
              </p>
            </div>
          ) : null}
          {run.artifacts.length === 0 ? (
            <EmptyState title="No managed artifacts">
              <p>No BoardReadyOps-managed artifact metadata is attached to this run.</p>
              <GitHubActionsReportHint run={run} />
            </EmptyState>
          ) : (
            <ul className="flex flex-col gap-2">
              {run.artifacts.slice(0, 5).map((artifact) => (
                <li key={artifact.id} className="rounded-md border border-border bg-card p-3">
                  <div className="flex items-center gap-2">
                    <strong className="text-sm text-foreground">{artifact.name}</strong>
                    <StatusBadge value={artifact.availability} />
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {artifact.kind} · {formatArtifactBytes(artifact.bytes)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <RunSummaryPanel run={run} />

      <ReviewLifecyclePanel run={run} />

      <CategoryBreakdownPanel run={run} />

      <BoardsPanel run={run} />

      <ProductionOutcomesPanel run={run} />

      <SourceRuntimePanel run={run} />
    </>
  );
}

export function AttemptTimeline({ attempts }: Readonly<{ attempts: AttemptDetail[] }>) {
  if (attempts.length === 0) {
    return (
      <EmptyState title="No execution attempt">
        <p>No worker or target workflow has claimed this run.</p>
      </EmptyState>
    );
  }
  return (
    <ol className="flex flex-col gap-3">
      {attempts.map((attempt) => (
        <li key={attempt.id} className="flex gap-3">
          <div className="mt-1.5 size-2 shrink-0 rounded-full bg-border" aria-hidden="true" />
          <article className="flex-1 rounded-md border border-border bg-card p-3">
            <header className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-foreground">Attempt {attempt.attemptNumber}</h3>
              <StatusBadge value={attempt.status} />
            </header>
            <div className="mt-2">
              <DefinitionGrid>
                <Definition label="Created">{formatRunDate(attempt.createdAt)}</Definition>
                <Definition label="Dispatched">{formatRunDate(attempt.dispatchedAt)}</Definition>
                <Definition label="Started">{formatRunDate(attempt.startedAt)}</Definition>
                <Definition label="Heartbeat">{formatRunDate(attempt.heartbeatAt)}</Definition>
                <Definition label="Completed">{formatRunDate(attempt.completedAt)}</Definition>
                <Definition label="Retry after">{formatRunDate(attempt.retryAfterAt)}</Definition>
              </DefinitionGrid>
            </div>
            {attempt.workflowDispatchId ? (
              <p className="mt-2 text-sm text-foreground">
                Workflow run: <code>{attempt.workflowDispatchId}</code>
                {attempt.workflowRunUrl ? (
                  <>
                    {" · "}
                    <a href={attempt.workflowRunUrl} className="text-primary hover:underline">
                      Open workflow logs and artifacts
                    </a>
                  </>
                ) : null}
              </p>
            ) : null}
            {attempt.failureClass || attempt.failureMessage ? (
              <div className="mt-2">
                <Alert title={attempt.failureClass ? humanize(attempt.failureClass) : "Attempt failed"} tone="danger">
                  <p>{attempt.failureMessage ?? "The attempt reached a failed terminal state."}</p>
                </Alert>
              </div>
            ) : null}
          </article>
        </li>
      ))}
    </ol>
  );
}

export function AttemptsView({ run }: Readonly<{ run: RunDetail }>) {
  return (
    <>
      <Panel title="Execution attempts" description="Newest first, up to 50 attempts." id="attempts">
        <AttemptTimeline attempts={run.attempts} />
      </Panel>

      <Panel
        title="Lifecycle transitions"
        description="State changes only, never board content. Newest first, up to 100."
        id="transitions"
      >
        {run.transitions.length === 0 ? (
          <EmptyState title="No lifecycle transitions">
            <p>Older runs may not have versioned transition evidence.</p>
          </EmptyState>
        ) : (
          <ol className="flex flex-col gap-2">
            {run.transitions.map((transition) => (
              <li
                key={`${transition.entityType}:${transition.executionAttemptId ?? "run"}:${transition.toVersion}:${transition.occurredAt}`}
                className="rounded-md border border-border bg-card p-3"
              >
                <div className="flex items-center gap-2">
                  <strong className="text-sm text-foreground">
                    {transition.entityType === "release_run" ? "Logical run" : "Execution attempt"}
                  </strong>
                  <StatusBadge value={transition.reasonCode} />
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  <code>{transition.fromStatus}</code> to <code>{transition.toStatus}</code> · version{" "}
                  {transition.fromVersion} to {transition.toVersion}
                </p>
                {transition.executionAttemptId ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Attempt <code>{transition.executionAttemptId}</code>
                  </p>
                ) : null}
                <time dateTime={transition.occurredAt} className="mt-1 block text-xs text-muted-foreground">
                  {formatRunDate(transition.occurredAt)}
                </time>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </>
  );
}

export type SearchParameterMap = Readonly<Record<string, string | string[] | undefined>>;
type FindingGroup = "kind" | "none" | "path" | "rule" | "severity";

function firstParameter(parameters: SearchParameterMap, name: string): string | undefined {
  const value = parameters[name];
  return Array.isArray(value) ? value[0] : value;
}

export function filtersFromSearchParameters(parameters: SearchParameterMap): RunDashboardFilters {
  const findingsPage = Number(firstParameter(parameters, "findingsPage"));
  const artifactsPage = Number(firstParameter(parameters, "artifactsPage"));
  const findingState = firstParameter(parameters, "findingState");
  const findingSort = firstParameter(parameters, "findingSort");
  const findingGroup = firstParameter(parameters, "findingGroup");
  const artifactSort = firstParameter(parameters, "artifactSort");
  const findingSearch = firstParameter(parameters, "findingSearch");
  const findingSeverity = firstParameter(parameters, "findingSeverity");
  const artifactSearch = firstParameter(parameters, "artifactSearch");
  const artifactRole = firstParameter(parameters, "artifactRole");
  const artifactKind = firstParameter(parameters, "artifactKind");
  return {
    ...(findingSearch ? { findingSearch } : {}),
    ...(findingSeverity ? { findingSeverity } : {}),
    findingState: findingState === "active" || findingState === "waived" ? findingState : "all",
    findingSort: findingSort === "path" || findingSort === "rule" ? findingSort : "severity",
    findingGroup:
      findingGroup === "kind" || findingGroup === "path" || findingGroup === "rule" || findingGroup === "severity"
        ? findingGroup
        : "none",
    findingsPage: Number.isSafeInteger(findingsPage) && findingsPage > 0 ? findingsPage : 1,
    ...(artifactSearch ? { artifactSearch } : {}),
    ...(artifactRole ? { artifactRole } : {}),
    ...(artifactKind ? { artifactKind } : {}),
    artifactSort: artifactSort === "name" || artifactSort === "size" ? artifactSort : "newest",
    artifactsPage: Number.isSafeInteger(artifactsPage) && artifactsPage > 0 ? artifactsPage : 1,
  };
}

function stringSearchParameters(parameters: SearchParameterMap): Record<string, string | undefined> {
  return Object.fromEntries(
    Object.entries(parameters).map(([name, value]) => [name, Array.isArray(value) ? value[0] : value]),
  );
}

function findingGroupValue(finding: FindingDetail, group: FindingGroup): string {
  if (group === "severity") return humanize(finding.severity);
  if (group === "rule") return finding.ruleId;
  if (group === "kind") return finding.kind ? humanize(finding.kind) : "Kind not reported";
  if (group === "path") return finding.path ?? "Path not reported";
  return "All findings";
}

export function FindingList({
  findings,
  repositoryId,
  repository,
  commitSha,
  signedIn,
  group = "none",
}: Readonly<{
  findings: FindingDetail[];
  repositoryId: string;
  repository?: string;
  commitSha?: string;
  signedIn: boolean;
  group?: FindingGroup;
}>) {
  if (findings.length === 0) {
    return (
      <EmptyState title="No matching findings">
        <p>Change the filters or return to the full findings list.</p>
      </EmptyState>
    );
  }
  if (group === "none") {
    return (
      <ul className="flex flex-col gap-2">
        {findings.map((finding) => (
          <FindingRow
            key={finding.id}
            finding={finding}
            repositoryId={repositoryId}
            repository={repository}
            commitSha={commitSha}
            signedIn={signedIn}
          />
        ))}
      </ul>
    );
  }
  const groups = new Map<string, FindingDetail[]>();
  for (const finding of findings) {
    const label = findingGroupValue(finding, group);
    groups.set(label, [...(groups.get(label) ?? []), finding]);
  }
  return (
    <div className="flex flex-col gap-4">
      {[...groups.entries()].map(([label, entries]) => (
        <section key={label} aria-labelledby={`finding-group-${safeDomId(label)}`}>
          <header className="flex items-center gap-2">
            <h3 id={`finding-group-${safeDomId(label)}`} className="text-sm font-bold text-foreground">
              {label}
            </h3>
            <span className="text-xs text-muted-foreground">{entries.length} on this page</span>
          </header>
          <ul className="mt-2 flex flex-col gap-2">
            {entries.slice(0, group === "rule" ? 1 : undefined).map((finding) => (
              <FindingRow
                key={finding.id}
                finding={finding}
                repositoryId={repositoryId}
                repository={repository}
                commitSha={commitSha}
                signedIn={signedIn}
              />
            ))}
            {group === "rule" && entries.length > 1 ? (
              <li className="rounded-md border border-border bg-card">
                <details>
                  <summary className="flex min-h-11 cursor-pointer items-center px-3 py-2 text-sm font-medium text-primary">
                    Show {entries.length - 1} more findings for {label} on this page
                  </summary>
                  <ul className="flex flex-col gap-2 border-t border-border p-2">
                    {entries.slice(1).map((finding) => (
                      <FindingRow
                        key={finding.id}
                        finding={finding}
                        repositoryId={repositoryId}
                        repository={repository}
                        commitSha={commitSha}
                        signedIn={signedIn}
                      />
                    ))}
                  </ul>
                </details>
              </li>
            ) : null}
          </ul>
        </section>
      ))}
    </div>
  );
}

function safeDomId(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/gu, "-")
      .replace(/^-|-$/gu, "")
      .slice(0, 64) || "other"
  );
}

export function FindingsView({
  run,
  searchParameters,
  signedIn,
}: Readonly<{ run: RunDetail; searchParameters: SearchParameterMap; signedIn: boolean }>) {
  const current = stringSearchParameters(searchParameters);
  const requestedGroup = firstParameter(searchParameters, "findingGroup");
  const group =
    requestedGroup === undefined && run.findingsPage.total > run.findingsPage.pageSize
      ? "rule"
      : (filtersFromSearchParameters(searchParameters).findingGroup ?? "none");
  return (
    <Panel title="Findings" description="Find what you need without loading every finding at once." id="findings">
      <details
        className="rounded-md border border-border/70 bg-background/40"
        open={Boolean(
          current.findingSearch ||
            current.findingSeverity ||
            current.findingState === "waived" ||
            (current.findingGroup && current.findingGroup !== "none"),
        )}
      >
        <summary className="flex min-h-11 cursor-pointer items-center px-3 py-2 text-sm font-medium text-foreground">
          Search, filter and sort findings
        </summary>
        <form
          className="flex flex-wrap items-end gap-3 border-t border-border p-3"
          method="get"
          action={`/runs/${run.id}/findings`}
        >
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-xs text-muted-foreground">Search findings</span>
            <Input
              name="findingSearch"
              type="search"
              maxLength={128}
              defaultValue={current.findingSearch}
              placeholder="Rule, message, or path"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-xs text-muted-foreground">Severity</span>
            <NativeSelect name="findingSeverity" defaultValue={current.findingSeverity ?? ""}>
              <option value="">All severities</option>
              {["critical", "error", "high", "medium", "warning", "low", "info"].map((severity) => (
                <option key={severity} value={severity}>
                  {humanize(severity)}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-xs text-muted-foreground">Waiver state</span>
            <NativeSelect name="findingState" defaultValue={current.findingState ?? "all"}>
              <option value="all">All findings</option>
              <option value="active">Active only</option>
              <option value="waived">Waived only</option>
            </NativeSelect>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-xs text-muted-foreground">Group</span>
            <NativeSelect name="findingGroup" defaultValue={group}>
              <option value="none">No grouping</option>
              <option value="severity">Severity</option>
              <option value="rule">Rule ID</option>
              <option value="kind">Kind</option>
              <option value="path">Path</option>
            </NativeSelect>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-xs text-muted-foreground">Sort</span>
            <NativeSelect name="findingSort" defaultValue={current.findingSort ?? "severity"}>
              <option value="severity">Severity</option>
              <option value="rule">Rule ID</option>
              <option value="path">Path</option>
            </NativeSelect>
          </label>
          <div className="flex items-center gap-2">
            <Button type="submit">Apply filters</Button>
            <Link className={buttonVariants({ variant: "secondary" })} href={`/runs/${run.id}/findings`}>
              Reset
            </Link>
          </div>
        </form>
      </details>
      <div id="finding-results" tabIndex={-1} className="scroll-mt-24 focus-visible:outline-none">
        <p className="mt-3 text-sm font-medium text-foreground" aria-live="polite">
          {run.findingsPage.total} matching finding{run.findingsPage.total === 1 ? "" : "s"}
        </p>
        {!signedIn && run.findings.length > 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">
            <a
              className="text-primary underline underline-offset-2"
              href={runSignInHref(`/runs/${encodeURIComponent(run.id)}/findings`)}
            >
              Sign in to request an exception
            </a>{" "}
            with repository access. Exceptions record decisions; they do not fix findings.
          </p>
        ) : null}
        <div className="mt-3">
          <FindingList
            findings={run.findings}
            repositoryId={run.repositoryId}
            repository={run.repository}
            commitSha={run.commitSha}
            signedIn={signedIn}
            group={group}
          />
        </div>
      </div>
      <div className="mt-4">
        <Pagination
          basePath={`/runs/${run.id}/findings`}
          page={run.findingsPage.page}
          totalPages={run.findingsPage.totalPages}
          pageParameter="findingsPage"
          searchParameters={current}
        />
      </div>
    </Panel>
  );
}

function FindingRow({
  finding,
  repositoryId,
  repository,
  commitSha,
  signedIn,
}: Readonly<{
  finding: FindingDetail;
  repositoryId: string;
  repository: string | undefined;
  commitSha: string | undefined;
  signedIn: boolean;
}>) {
  const sourceUrl = githubFindingSourceUrl(repository ?? "", commitSha ?? "", finding.path);
  const domain = findingDomainFromRule(finding.ruleId);
  const kicadNotExecuted =
    finding.ruleId === "drc.kicad-cli-unavailable" || finding.ruleId === "erc.kicad-cli-unavailable";
  return (
    <li className="rounded-md border border-border bg-card p-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <strong className="text-sm text-foreground">{finding.ruleId}</strong>
          <StatusBadge value={finding.severity} />
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge value={finding.waivedAt ? "waived" : "active"} />
          {signedIn ? (
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer underline underline-offset-2">Request exception</summary>
              <p className="my-2 max-w-xs">
                An exception records an engineering decision; it does not fix the underlying issue.
              </p>
              <FindingWaiverButton
                repositoryId={repositoryId}
                ruleId={finding.ruleId}
                alreadyWaived={finding.waivedAt !== undefined}
              />
            </details>
          ) : null}
        </div>
      </header>
      <p className="mt-1 text-sm text-foreground">{finding.message}</p>
      {recordedVirtualBomNotice(finding.ruleId, finding.message) ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {recordedVirtualBomNotice(finding.ruleId, finding.message)}
        </p>
      ) : null}
      <dl className="mt-2 grid grid-cols-3 gap-3">
        <div>
          <dt className="text-xs uppercase text-muted-foreground">Path</dt>
          <dd className="break-all text-sm text-foreground">
            {sourceUrl ? (
              <a
                href={sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline underline-offset-2"
              >
                <code>{finding.path}</code> ↗
              </a>
            ) : finding.path && finding.path !== "." ? (
              <code>{finding.path}</code>
            ) : (
              "Repository-level finding"
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs uppercase text-muted-foreground">Check</dt>
          <dd className="text-sm text-foreground">
            {finding.kind
              ? humanize(finding.kind)
              : domain === "unclassified"
                ? "Check type not provided"
                : `${categoryLabel(domain)} (rule ID)`}
          </dd>
        </div>
        <div>
          <dt className="text-xs uppercase text-muted-foreground">Waived</dt>
          <dd className="text-sm text-foreground">{formatRunDate(finding.waivedAt)}</dd>
        </div>
      </dl>
      <div className="mt-3 rounded-md border border-border bg-muted/30 p-3 text-sm">
        <p className="font-semibold text-foreground">{kicadNotExecuted ? "Restore the check" : "How to resolve"}</p>
        <p className="mt-1 text-foreground">{findingGuidance(finding.ruleId, finding.message)}</p>
        {kicadNotExecuted ? (
          <p className="mt-2 text-xs text-muted-foreground">
            This is missing execution evidence, not a diagnosed design defect. Check runner setup and logs, then rerun
            the same commit after KiCad is available. No CAD edit or new source commit is implied.
          </p>
        ) : (
          <>
            <p className="mt-2 text-xs text-muted-foreground">
              Suggested from the rule ID, not a verified repair. Check the original diagnostic before editing.
            </p>
            <p className="mt-1">
              <small>
                Commit the correction, then verify readiness against the new commit. Re-running this unchanged SHA only
                repeats the existing check; it does not prove a source fix.
              </small>
            </p>
          </>
        )}
      </div>
    </li>
  );
}

export function ArtifactTable({ artifacts }: Readonly<{ artifacts: ArtifactDetail[] }>) {
  if (artifacts.length === 0) {
    return (
      <EmptyState title="No matching artifacts">
        <p>No current artifact metadata matches these filters.</p>
      </EmptyState>
    );
  }
  return (
    <section className="relative overflow-x-auto" aria-label="Artifact evidence table">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-border text-xs uppercase text-muted-foreground">
            <th scope="col" className="py-2 pr-3">
              Artifact
            </th>
            <th scope="col" className="py-2 pr-3">
              Status
            </th>
            <th scope="col" className="py-2 pr-3">
              Checksum
            </th>
            <th scope="col" className="py-2 pr-3">
              Size
            </th>
            <th scope="col" className="py-2 pr-3">
              Source
            </th>
          </tr>
        </thead>
        <tbody>
          {artifacts.map((artifact) => (
            <ArtifactRow key={artifact.id} artifact={artifact} />
          ))}
        </tbody>
      </table>
    </section>
  );
}

function artifactLifecycleTone(lifecycle: RunDetail["artifactLifecycle"]): "danger" | "warning" | "info" {
  if (lifecycle.failedDeletion > 0) return "danger";
  return lifecycle.pendingDeletion > 0 ? "warning" : "info";
}

export function ArtifactsView({
  run,
  searchParameters,
}: Readonly<{ run: RunDetail; searchParameters: SearchParameterMap }>) {
  const current = stringSearchParameters(searchParameters);
  const normalizedArtifactSort = filtersFromSearchParameters(searchParameters).artifactSort ?? "newest";
  const hasArtifactFilters = Boolean(current.artifactSearch || current.artifactRole || current.artifactKind);
  const hasNoStoredArtifacts = !hasArtifactFilters && run.artifactsPage.total === 0 && run.artifacts.length === 0;
  const hasUnavailableSignedDownload = run.artifacts.some(
    (artifact) => artifact.availability !== "expired" && !artifact.downloadUrl,
  );
  const hasTemporaryGitHubArtifacts = run.artifacts.some((artifact) =>
    artifact.downloadUrl?.startsWith("https://github.com/"),
  );
  const previewableManufacturingArchive = run.artifacts.find(
    (artifact) =>
      artifact.name.endsWith(".tar.gz") &&
      artifact.role === "manufacturing" &&
      artifact.kind === "archive" &&
      /^[a-f0-9]{64}$/u.test(artifact.sha256),
  );
  const artifactLifecycleTotal =
    run.artifactLifecycle.deleted +
    run.artifactLifecycle.missing +
    run.artifactLifecycle.pendingDeletion +
    run.artifactLifecycle.failedDeletion;
  const lifecycleTone = artifactLifecycleTone(run.artifactLifecycle);
  const latestWorkflowRunUrl = run.attempts.find((attempt) => attempt.workflowRunUrl)?.workflowRunUrl;
  return (
    <Panel
      title="Artifacts"
      description="Checksums, availability, how long each file is kept, and who can download it."
      id="artifacts"
      actions={
        latestWorkflowRunUrl && !hasNoStoredArtifacts ? (
          <a href={latestWorkflowRunUrl} className="text-sm text-primary hover:underline">
            Open repository-owned GitHub Actions artifacts
          </a>
        ) : undefined
      }
    >
      <form className="flex flex-wrap items-end gap-3" method="get" action={`/runs/${run.id}/artifacts`}>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-xs text-muted-foreground">Search artifacts</span>
          <Input
            name="artifactSearch"
            type="search"
            maxLength={128}
            defaultValue={current.artifactSearch}
            placeholder="Name, kind, or checksum"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-xs text-muted-foreground">Role</span>
          <Input
            name="artifactRole"
            maxLength={128}
            pattern="[A-Za-z0-9][A-Za-z0-9._:-]{0,127}"
            defaultValue={current.artifactRole}
            placeholder="manufacturing"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-xs text-muted-foreground">Type</span>
          <Input
            name="artifactKind"
            maxLength={128}
            pattern="[A-Za-z0-9][A-Za-z0-9._:-]{0,127}"
            defaultValue={current.artifactKind}
            placeholder="report"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-xs text-muted-foreground">Sort</span>
          <NativeSelect name="artifactSort" defaultValue={normalizedArtifactSort}>
            <option value="newest">Newest first</option>
            <option value="name">Name</option>
            <option value="size">Largest first</option>
          </NativeSelect>
        </label>
        <div className="flex items-center gap-2">
          <Button type="submit">Apply filters</Button>
          <Link className={buttonVariants({ variant: "secondary" })} href={`/runs/${run.id}/artifacts`}>
            Reset
          </Link>
        </div>
      </form>
      {hasTemporaryGitHubArtifacts ? (
        <div className="mt-3">
          <Alert title="Temporary GitHub Actions manufacturing packages" tone="info">
            <p>
              Signed manufacturing downloads are hosted by the repository&apos;s GitHub Actions for at most 3 days.
              GitHub repository access is required. Download the ZIP and check the SHA-256 against the .tar.gz inside it
              before using the archive. Repository retention settings or deletion of the workflow can make it
              unavailable sooner. GitHub checks actual availability at download time. After expiry, regenerate from the
              reviewed source commit. This is not manufacturing approval.
            </p>
          </Alert>
        </div>
      ) : null}
      {previewableManufacturingArchive ? (
        <ManufacturingArchivePreview
          key={previewableManufacturingArchive.id}
          archive={previewableManufacturingArchive}
          sourceSha={run.commitSha}
          runId={run.id}
        />
      ) : null}
      {hasUnavailableSignedDownload ? (
        <div className="mt-3">
          <Alert title="Signed artifact download is unavailable" tone="warning">
            <p>The artifact is recorded as available, but this deployment cannot issue a signed download URL.</p>
          </Alert>
        </div>
      ) : null}
      {artifactLifecycleTotal > 0 ? (
        <div className="mt-3">
          <Alert title="Artifact lifecycle history" tone={lifecycleTone}>
            <p>
              Run-wide counts come from durable artifact deletion jobs. Replaced artifact metadata is removed before
              physical deletion; these counts do not imply an automatic age-based expiry policy.
            </p>
            <div className="mt-2">
              <DefinitionGrid>
                <Definition label="Deleted objects">{run.artifactLifecycle.deleted}</Definition>
                <Definition label="Already missing">{run.artifactLifecycle.missing}</Definition>
                <Definition label="Deletion pending">{run.artifactLifecycle.pendingDeletion}</Definition>
                <Definition label="Deletion failed">{run.artifactLifecycle.failedDeletion}</Definition>
              </DefinitionGrid>
            </div>
          </Alert>
        </div>
      ) : null}
      <p className="mt-3 text-sm text-muted-foreground" aria-live="polite">
        {hasNoStoredArtifacts
          ? "0 stored artifacts"
          : `${run.artifactsPage.total} matching artifact${run.artifactsPage.total === 1 ? "" : "s"}`}
      </p>
      <div className="mt-3">
        {hasNoStoredArtifacts ? (
          <EmptyState title="No stored artifacts for this run">
            <p>
              No BoardReadyOps-managed artifacts were recorded for this run. A passing readiness check does not
              automatically produce a manufacturing package.
            </p>
            <GitHubActionsReportHint run={run} />
            <Link className="text-sm text-primary underline underline-offset-2" href={`/runs/${run.id}/attempts`}>
              Inspect execution attempts
            </Link>
          </EmptyState>
        ) : (
          <ArtifactTable artifacts={run.artifacts} />
        )}
      </div>
      <div className="mt-4">
        <Pagination
          basePath={`/runs/${run.id}/artifacts`}
          page={run.artifactsPage.page}
          totalPages={run.artifactsPage.totalPages}
          pageParameter="artifactsPage"
          searchParameters={current}
        />
      </div>
    </Panel>
  );
}

function ArtifactRow({ artifact }: Readonly<{ artifact: ArtifactDetail }>) {
  return (
    <tr className="border-b border-border last:border-b-0">
      <th scope="row" className="py-2 pr-3 text-left font-normal">
        <strong className="block text-sm text-foreground">{artifact.name}</strong>
        <span className="block text-xs text-muted-foreground">
          {humanize(artifact.kind)} · {humanize(artifact.role)} · {artifact.contentType}
        </span>
        <time dateTime={artifact.uploadedAt} className="block text-xs text-muted-foreground">
          {formatRunDate(artifact.uploadedAt)}
        </time>
      </th>
      <td className="py-2 pr-3">
        <StatusBadge value={artifact.availability} />
        <span className="mt-1 block text-xs text-muted-foreground">
          {artifact.retentionUntil
            ? `Retention recorded until ${formatRunDate(artifact.retentionUntil)}`
            : "Retention: no automatic age-based expiry"}
        </span>
        {artifact.executionAttemptId ? (
          <span className="mt-1 block text-xs text-muted-foreground">Attempt: {artifact.executionAttemptId}</span>
        ) : null}
      </td>
      <td className="py-2 pr-3">
        <code className="block text-xs">{artifact.sha256}</code>
        <CopyButton label="Copy SHA-256" value={artifact.sha256} />
      </td>
      <td className="py-2 pr-3">{formatArtifactBytes(artifact.bytes)}</td>
      <td className="py-2 pr-3">
        {artifact.downloadUrl ? (
          <a href={artifact.downloadUrl} className={buttonVariants({ variant: "secondary", size: "sm" })}>
            {artifact.downloadUrl.startsWith("https://github.com/")
              ? "Download temporary copy in GitHub"
              : "Download signed copy"}
          </a>
        ) : (
          <span className="text-xs text-muted-foreground">
            {artifact.availability === "expired"
              ? "Temporary copy expired — regenerate from source"
              : "Signed download unavailable"}
          </span>
        )}
      </td>
    </tr>
  );
}

export function PublicationView({ run }: Readonly<{ run: RunDetail }>) {
  const missingSignedResult = run.investigationState === "partial_data";
  const recordedWorkflowRunUrl = run.attempts.find((attempt) => attempt.workflowRunUrl)?.workflowRunUrl;
  const hasPublishedCheckRun = Boolean(run.githubCheckRunId && run.githubCheckPublishedAt);
  return (
    <>
      <Panel title="Publication status" description="When these results were posted back to GitHub." id="publication">
        <DefinitionGrid>
          <Definition label="Last publication attempt">{formatRunDate(run.lastPublicationAttemptAt)}</Definition>
          <Definition label="Check Run published">{formatRunDate(run.githubCheckPublishedAt)}</Definition>
          <Definition label="PR comment published">{formatRunDate(run.githubCommentPublishedAt)}</Definition>
          <Definition label="Check Run ID">
            {run.githubCheckRunId ? <code>{run.githubCheckRunId}</code> : "Not recorded"}
          </Definition>
        </DefinitionGrid>
        {run.lastPublicationError ? (
          <div className="mt-3">
            <Alert title="Last publication failed" tone="danger">
              <p>{run.lastPublicationError}</p>
            </Alert>
          </div>
        ) : null}
      </Panel>
      <Panel title="Metrics" description="Numeric metrics accepted by the versioned result contract." id="metrics">
        {Object.keys(run.metrics).length === 0 ? (
          <EmptyState title="No metrics">
            <p>
              {missingSignedResult
                ? "No signed result arrived, so numeric metrics cannot be verified for this run."
                : "No numeric metrics were recorded for this run."}
            </p>
          </EmptyState>
        ) : (
          <DefinitionGrid>
            {Object.entries(run.metrics)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([name, value]) => (
                <Definition key={name} label={name}>
                  {value}
                </Definition>
              ))}
          </DefinitionGrid>
        )}
      </Panel>
      <Panel title="Reports" description="HTTPS links supplied by the accepted runner result." id="reports">
        {run.reportLinks.length === 0 ? (
          <EmptyState title="No report links">
            {missingSignedResult ? (
              <p>
                No signed result or report links were received for this run.
                {hasPublishedCheckRun
                  ? " A published Check Run is recorded, but it cannot replace the missing signed result."
                  : " No published Check Run is recorded."}
              </p>
            ) : (
              <p>
                No report links were recorded for this run.
                {hasPublishedCheckRun ? " A published Check Run is recorded." : " No published Check Run is recorded."}
              </p>
            )}
            <p>
              {recordedWorkflowRunUrl
                ? "A GitHub Actions run is linked to this record; inspect its execution to diagnose missing evidence."
                : "No GitHub Actions run is linked to this record, so workflow logs cannot be assumed to exist."}
            </p>
            <div className="mt-2 flex flex-wrap gap-3">
              <Link
                href={`/runs/${run.id}/attempts`}
                className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-2"
              >
                Inspect recorded attempts
              </Link>
              {recordedWorkflowRunUrl ? (
                <a
                  href={recordedWorkflowRunUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-2"
                >
                  Open linked GitHub Actions run
                </a>
              ) : null}
            </div>
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-2">
            {run.reportLinks.map((report) => (
              <li key={`${report.label}:${report.url}`} className="flex items-center gap-2 text-sm">
                <a href={report.url} className="text-primary hover:underline">
                  {report.label}
                </a>
                <span className="text-xs text-muted-foreground">{new URL(report.url).hostname}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}

export function AuditView({ run }: Readonly<{ run: RunDetail }>) {
  const { graph, trace } = buildRunEvidenceGraph(run);

  return (
    <>
      <Panel
        title="Release evidence graph"
        description="Storage-neutral release lineage: source and decision context backward, production outcomes forward."
        id="evidence-graph"
      >
        <DefinitionGrid>
          <Definition label="Graph contract">v{graph.version}</Definition>
          <Definition label="Backward context">{trace.backward.length}</Definition>
          <Definition label="Production outcomes">{trace.forward.length}</Definition>
          <Definition label="Missing links">{trace.missing.length}</Definition>
        </DefinitionGrid>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <section>
            <h3 className="text-sm font-semibold text-foreground">Backward context</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Source, evidence, review and policy records connected to this release.
            </p>
            <ul className="mt-2 flex flex-col gap-2">
              {trace.backward.map((node) => (
                <li key={node.id} className="rounded-md border border-border bg-muted/30 p-2 text-sm">
                  <span className="font-medium text-foreground">{humanize(node.kind)}</span>
                  <span className="break-all text-muted-foreground"> · {node.label}</span>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3 className="text-sm font-semibold text-foreground">Forward outcomes</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Production batches linked to this exact release identity.
            </p>
            {trace.forward.length > 0 ? (
              <ul className="mt-2 flex flex-col gap-2">
                {trace.forward.map((node) => (
                  <li key={node.id} className="rounded-md border border-border bg-muted/30 p-2 text-sm">
                    <span className="font-medium text-foreground">{humanize(node.kind)}</span>
                    <span className="break-all text-muted-foreground"> · {node.label}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">No linked production outcomes yet.</p>
            )}
          </section>
        </div>

        {trace.missing.length > 0 ? (
          <div className="mt-4 rounded-md border border-border bg-muted/20 p-3">
            <h3 className="text-sm font-semibold text-foreground">Missing relationship context</h3>
            <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-sm text-muted-foreground">
              {trace.missing.map((entry) => (
                <li key={`${entry.from}:${entry.relationship}:${entry.expectedKind}`}>{entry.reason}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <p className="mt-3 text-xs text-muted-foreground">
          This view uses dashboard-visible metadata only. It does not expand the operator audit export or copy source
          content into a graph store.
        </p>
      </Panel>

      <Panel
        title="Audit and recovery evidence"
        description="Operational records are kept apart from your board content, and never mixed into it."
        id="audit"
      >
        <Alert title="Full audit export requires operator access" tone="info">
          <p>
            Detailed audit events for this run are kept in a tenant-scoped operator system, not embedded in this
            dashboard. To request a full export for recovery, compliance, or a dead-letter item, contact your deployment
            operator through an established private support channel. Do not post run IDs, private repository details, or
            logs in public GitHub issues.
          </p>
        </Alert>
        <div className="mt-3">
          <DefinitionGrid>
            <Definition label="Installation scope">Derived from the repository tenant boundary</Definition>
            <Definition label="Run filter">
              <code>{run.id}</code>
            </Definition>
            <Definition label="Reconciliation backlog">{run.reconciliationCount}</Definition>
          </DefinitionGrid>
        </div>
      </Panel>
      <Panel
        title="What is intentionally excluded"
        description="The audit export minimizes sensitive content."
        id="audit-boundary"
      >
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-foreground">
          <li>Raw source and GitHub webhook bodies</li>
          <li>Finding messages and repository-relative paths</li>
          <li>Artifact names and internal storage paths</li>
          <li>Credentials, bearer values, cookies, and request secrets</li>
        </ul>
      </Panel>
    </>
  );
}
