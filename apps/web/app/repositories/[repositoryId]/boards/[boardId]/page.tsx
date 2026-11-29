import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { type DataColumn, DataTable } from "../../../../../components/ui/data-table.js";
import { AppShell, EmptyState, Panel, StatusBadge } from "../../../../../components/ui.js";
import { ViewerNav } from "../../../../../components/viewer-nav.js";
import { githubFindingSourceUrl } from "../../../../../lib/finding-guidance.js";
import { type BoardBomCapture, loadRepositoryBoardHistory } from "../../../../../lib/repository-dashboard.js";
import { canonicalRepositoryName } from "../../../../../lib/review-list-filters.js";
import { viewerAuthorization } from "../../../../../lib/viewer-authorization.js";

type Params = { repositoryId: string; boardId: string };
type PageProps = { params: Promise<Params> };

export const metadata = {
  title: "Board evidence history",
  description: "Read-only source-bound BOM snapshots captured on a single observed board.",
};

function capturedAt(value: string): string {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString().replace("T", " ").slice(0, 16) : "Unknown";
}

/** A committed snapshot can be displayed without promising that source and Run IDs match. */
export function boardCaptureColumns(
  repositoryName: string,
  projectPath: string,
): readonly DataColumn<BoardBomCapture>[] {
  return [
    {
      id: "captured",
      header: "Captured",
      rowHeader: true,
      cell: (capture) => <span className="whitespace-nowrap">{capturedAt(capture.capturedAt)}</span>,
    },
    {
      id: "count",
      header: "BOM parts",
      cell: (capture) => <span className="tabular-nums">{capture.componentCount} recorded components</span>,
    },
    {
      id: "run",
      header: "Recorded Run",
      cell: (capture) => (
        <span className="flex flex-col gap-1">
          <Link
            href={`/runs/${encodeURIComponent(capture.runId)}`}
            className="text-primary underline underline-offset-2"
          >
            Inspect Run
          </Link>
          <StatusBadge value={capture.runDecision ?? capture.runStatus} />
        </span>
      ),
    },
    {
      id: "source",
      header: "Captured source revision",
      cell: (capture) => {
        const sourceBoundToRun = capture.snapshotCommitSha === capture.runCommitSha;
        const sourceUrl = sourceBoundToRun
          ? githubFindingSourceUrl(repositoryName, capture.snapshotCommitSha, projectPath)
          : undefined;
        let sourceAction: ReactNode;
        if (!sourceBoundToRun) {
          sourceAction = (
            <span className="flex flex-col gap-1 text-xs text-muted-foreground">
              <span>
                Captured source differs from recorded Run commit; inspect the original Run before relying on this
                evidence.
              </span>
              <code className="break-all">Recorded Run commit: {capture.runCommitSha}</code>
            </span>
          );
        } else if (sourceUrl) {
          sourceAction = (
            <a
              href={sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-primary underline underline-offset-2"
            >
              Open project at this commit ↗
            </a>
          );
        } else {
          sourceAction = <span className="text-xs text-muted-foreground">Source path cannot be linked safely</span>;
        }
        return (
          <span className="flex flex-col gap-1">
            <code className="break-all text-xs">{capture.snapshotCommitSha}</code>
            {sourceAction}
          </span>
        );
      },
    },
  ];
}

export default async function BoardHistoryPage({ params }: Readonly<PageProps>) {
  const { repositoryId, boardId } = await params;
  const viewer = await viewerAuthorization();
  const history = await loadRepositoryBoardHistory(repositoryId, boardId, viewer.session);
  // A missing board and a board belonging to another installation are indistinguishable.
  if (!history) return notFound();

  const { repository, board, captures, hasOlderCaptures } = history;
  const repositoryPath = `/repositories/${encodeURIComponent(repository.id)}`;
  const repositoryName = canonicalRepositoryName(`${repository.owner}/${repository.name}`);
  const repositoryQuery = repositoryName ? `?repository=${encodeURIComponent(repositoryName)}` : undefined;

  return (
    <AppShell
      viewerNav={<ViewerNav />}
      breadcrumbs={[
        { href: "/", label: "Home" },
        { href: "/dashboard", label: "Dashboard" },
        { href: repositoryPath, label: `${repository.owner}/${repository.name}` },
        { label: board.displayName },
      ]}
    >
      <main className="mx-auto flex w-full max-w-[1600px] flex-col gap-6 px-6 py-8" id="main-content">
        <header>
          <h1 className="text-2xl font-bold text-foreground">{board.displayName}</h1>
          <p className="mt-2 break-all text-sm text-muted-foreground">
            KiCad project: <code>{board.projectPath}</code>
          </p>
          <p className="mt-1 break-all text-xs text-muted-foreground">
            Persistent board record: <code>{board.id}</code>
            {board.archived ? " · Archived" : ""}
          </p>
          <Link className="mt-2 inline-block text-sm text-primary underline underline-offset-2" href={repositoryPath}>
            Back to repository boards
          </Link>
          {!repositoryQuery ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Repository identity cannot be linked safely. Return to repository boards to continue.
            </p>
          ) : null}
        </header>

        <Panel
          title="Captured BOM revision timeline"
          description="Up to 20 most recent BOM captures, ordered by capture time. Each capture belongs to this board record and a persisted repository Run."
        >
          {captures.length ? (
            <DataTable
              caption="Recorded BOM captures for this board"
              columns={boardCaptureColumns(`${repository.owner}/${repository.name}`, board.projectPath)}
              rows={captures}
              rowKey={(capture) => capture.id}
              empty={null}
            />
          ) : (
            <EmptyState title="No BOM snapshots captured for this board">
              <p>
                Board discovery does not imply a successful component capture. Browse repository runs to look for
                evidence for this project.
              </p>
              {repositoryQuery ? (
                <Link
                  href={`/runs${repositoryQuery}`}
                  className="mt-3 inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-2"
                >
                  Browse repository runs
                </Link>
              ) : null}
            </EmptyState>
          )}
          {hasOlderCaptures ? (
            <p className="mt-3 text-xs text-muted-foreground">
              Older snapshots exist beyond these 20 captures; this view does not show the full historical inventory.
            </p>
          ) : null}
          <p className="mt-3 text-xs text-muted-foreground">
            This is recorded BOM history, not a verified component diff, per-board Review approval, current
            manufacturing readiness, or a signed source-bound fabrication export. Runs can cover more than one board.
            Captured order is not necessarily the order of source commits.
          </p>
        </Panel>

        <Panel
          title="Continue to published Reviews"
          description="Reviews are separately published records for repository changes, not approvals for individual BOM captures."
        >
          <p className="text-sm text-muted-foreground">
            Inspect the recorded Run and its source revision if available. Then browse published Reviews for the
            repository; a BOM capture alone does not establish a Review decision or manufacturing authorization.
          </p>
          {repositoryQuery ? (
            <Link
              href={`/reviews${repositoryQuery}`}
              className="mt-3 inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-2"
            >
              Browse published Reviews for this repository
            </Link>
          ) : null}
        </Panel>
      </main>
    </AppShell>
  );
}
