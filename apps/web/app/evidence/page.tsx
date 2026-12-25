import Link from "next/link";
import { CopyButton } from "../../components/copy-button.js";
import { OfflineReviewVerification } from "../../components/review/offline-review-verification.js";
import { Button } from "../../components/ui/button.js";
import { type DataColumn, DataTable } from "../../components/ui/data-table.js";
import { AppShell, EmptyState, Panel, StatusBadge } from "../../components/ui.js";
import { ViewerNav } from "../../components/viewer-nav.js";
import { type EvidenceLedgerEntry, loadEvidenceLedger } from "../../lib/evidence-ledger.js";
import { viewerAuthorization } from "../../lib/viewer-authorization.js";

export const metadata = {
  title: "Releases & Evidence",
  description: "Recorded review revisions, decisions and evidence digests.",
};

// Scoped to the viewer's installations, so it can never be prerendered.
export const dynamic = "force-dynamic";

function when(value: string): string {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? "unknown" : new Date(parsed).toISOString().replace("T", " ").slice(0, 16);
}

const columns: readonly DataColumn<EvidenceLedgerEntry>[] = [
  {
    id: "review",
    header: "Review",
    rowHeader: true,
    cell: (entry) => (
      <span className="flex flex-col gap-0.5">
        <Link href={`/reviews/${entry.reviewId}`} className="text-primary hover:underline">
          {entry.reviewTitle}
        </Link>
        <span className="text-meta text-muted-foreground">
          {entry.repositoryName}
          {entry.pullRequestNumber === undefined ? "" : ` · PR #${entry.pullRequestNumber}`}
        </span>
      </span>
    ),
  },
  {
    id: "revision",
    header: "Revision",
    cell: (entry) => <span className="tabular-nums">#{entry.sequence}</span>,
  },
  {
    id: "commit",
    header: "Head commit",
    cell: (entry) => (
      <span className="flex items-center gap-1.5">
        <span className="font-mono">{entry.headCommitSha.slice(0, 7)}</span>
        <CopyButton value={entry.headCommitSha} label="Copy commit SHA" />
      </span>
    ),
  },
  {
    id: "digest",
    header: "Evidence digest",
    cell: (entry) => (
      <span className="flex items-center gap-1.5">
        {/* Short display identifier only; copy the complete digest for comparisons. */}
        <span className="font-mono">{entry.evidenceDigest.slice(0, 12)}</span>
        <CopyButton value={entry.evidenceDigest} label="Copy evidence digest" />
      </span>
    ),
  },
  {
    id: "decision",
    header: "Decision",
    cell: (entry) => <StatusBadge value={entry.decision} />,
  },
  {
    id: "recorded",
    header: "Recorded",
    align: "end",
    // <time> is masked in the visual baselines, so a new revision does not churn a screenshot.
    cell: (entry) => (
      <time dateTime={entry.createdAt} className="whitespace-nowrap text-muted-foreground tabular-nums">
        {when(entry.createdAt)}
      </time>
    ),
  },
];

export default async function EvidencePage() {
  const viewer = await viewerAuthorization();
  const ledger = await loadEvidenceLedger(viewer.session);
  const entries = ledger.state === "ok" ? ledger.entries : [];

  return (
    <AppShell
      viewerNav={<ViewerNav />}
      breadcrumbs={[{ href: "/dashboard", label: "Dashboard" }, { label: "Evidence" }]}
    >
      <main className="mx-auto flex w-full max-w-[1600px] flex-col gap-6 px-6 py-8" id="main-content">
        <header>
          <h1 className="text-2xl font-bold text-foreground">Releases &amp; Evidence</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Recorded review revisions and their evidence digests. These records help identify evidence associated with a
            review; they are not proof of a verified local bundle.
          </p>
        </header>

        <Panel title="Evidence ledger" description="Newest first, across every repository your installations can see.">
          <DataTable
            caption="Evidence digests by review revision"
            columns={columns}
            rows={entries}
            rowKey={(entry) => entry.revisionId}
            empty={<LedgerEmptyState state={ledger.state} />}
          />
        </Panel>

        <OfflineReviewVerification />
      </main>
    </AppShell>
  );
}

/**
 * Three states worth distinguishing: not signed in, no database, and genuinely empty. Collapsing
 * them into one "nothing here" message is what made the old page unable to say anything true.
 */
function LedgerEmptyState({ state }: Readonly<{ state: "signed-out" | "not-configured" | "ok" }>) {
  if (state === "signed-out") {
    return (
      <EmptyState title="Sign in to see your evidence ledger">
        <p>Evidence is scoped to the repositories your GitHub App installations can access.</p>
        <Button asChild className="mt-3">
          <a href="/api/auth/github/login">Sign in with GitHub</a>
        </Button>
      </EmptyState>
    );
  }

  if (state === "not-configured") {
    return (
      <EmptyState title="Evidence storage is not configured">
        <p>
          This deployment has no control-plane database, so there is no ledger to read. If you already have a compatible
          local review ledger and its artifacts, you can check them offline.
        </p>
      </EmptyState>
    );
  }

  return (
    <EmptyState title="No evidence recorded yet">
      <p>
        A revision is recorded the first time a review is opened against a readiness run. Open a pull request on a
        linked repository to produce one. Start by inspecting a readiness run; Reviews and their evidence are explicitly
        published, not automatically created for every run.
      </p>
      <Button asChild variant="outline" className="mt-3">
        <Link href="/runs">Inspect runs</Link>
      </Button>
    </EmptyState>
  );
}
