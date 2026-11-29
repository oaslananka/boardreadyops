import Link from "next/link";
import type { DemoReview } from "../../lib/demo-data.js";
import { canonicalRepositoryName } from "../../lib/review-list-filters.js";
import { Button } from "../ui/button.js";

type HandoffReview = Pick<DemoReview, "id" | "decision" | "headRunId" | "otherRunsForHeadCommit" | "repositoryName">;

function describeEvidence(hasLinkedRun: boolean, hasOtherRuns: boolean): string {
  if (hasOtherRuns) {
    const origin = hasLinkedRun
      ? "The linked Run and the other runs below are separate executions of the same repository commit."
      : "The runs below are separate executions of the same repository commit, not Review-linked evidence.";
    return `${origin} A commit match alone does not prove the same board or rules profile; inspect each Run before relying on its exports.`;
  }
  if (hasLinkedRun) {
    return "Check the linked Run for an accepted signed result, BOM, Gerber files, and a stored manufacturing archive. Draft or missing exports are not delivery-eligible.";
  }
  return "Find an accepted signed Run for this revision and board before relying on BOM, Gerber, or manufacturing archive evidence. Draft or missing exports are not delivery-eligible.";
}

/** A Review is evidence, never a source-to-export manufacturing authorization. */
export function ManufacturingHandoffPath({
  review,
  blockingCount,
  reviewChecksMet,
  onOpenFindings,
}: Readonly<{
  review: HandoffReview;
  blockingCount: number;
  reviewChecksMet: boolean;
  onOpenFindings?: (() => void) | undefined;
}>) {
  const changesRequested = review.decision === "changes_requested";
  const reviewBlocked = changesRequested || blockingCount > 0;
  const reviewState = changesRequested
    ? "Changes requested"
    : blockingCount > 0
      ? `${blockingCount} open blockers`
      : reviewChecksMet
        ? "Recorded Review checks met"
        : "Review checks pending";
  const repository = canonicalRepositoryName(review.repositoryName);
  const runsHref = repository ? `/runs?repository=${encodeURIComponent(repository)}` : "/runs";
  const artifactsHref = review.headRunId ? `/runs/${encodeURIComponent(review.headRunId)}/artifacts` : runsHref;
  const otherRuns = review.otherRunsForHeadCommit ?? [];
  const deliveriesHref = repository ? `/deliveries?repository=${encodeURIComponent(repository)}` : "/deliveries";

  return (
    <section
      aria-label="Manufacturing handoff path"
      className="rounded-lg border border-border bg-card p-3 shadow-e1 sm:p-5"
    >
      <div className="max-w-2xl">
        <p className="text-xs font-semibold tracking-wider text-primary uppercase">
          Next steps · manufacturing handoff
        </p>
        <h2 className="mt-1 text-lg font-bold text-foreground">From review to a shareable manufacturing package</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Work through the evidence in order. A Review decision does not prove a signed run, verified Gerbers, or
          permission to release a board for fabrication.
        </p>
      </div>
      <ol className="mt-4 grid gap-3 md:grid-cols-3">
        <li className="flex min-w-0 flex-col rounded-md border border-border bg-background/60 p-3">
          <p className="text-xs font-semibold text-muted-foreground">01 · REVIEW</p>
          <h3 className="mt-1 font-semibold text-foreground">Resolve this revision</h3>
          <p className={`mt-1 text-xs font-medium ${reviewBlocked ? "text-danger" : "text-warning"}`}>{reviewState}</p>
          <p className="mt-2 flex-1 text-sm text-muted-foreground">
            {changesRequested
              ? `A corrected source revision and a new decision are needed. ${blockingCount} recorded blocking finding(s) remain open.`
              : blockingCount > 0
                ? "Investigate unresolved blocking findings before requesting a new review decision."
                : reviewChecksMet
                  ? "The recorded checks and approval match this evidence digest. Current policy is not verified; release readiness remains unverified."
                  : "Complete the Review checks and obtain an explicit evidence-bound decision."}
          </p>
          <div className="mt-3">
            {onOpenFindings ? (
              <Button type="button" variant="outline" size="sm" onClick={onOpenFindings}>
                Inspect findings
              </Button>
            ) : (
              <Button asChild variant="outline" size="sm">
                <Link href={`/reviews/${encodeURIComponent(review.id)}?tab=findings`}>Inspect findings</Link>
              </Button>
            )}
          </div>
        </li>
        <li className="flex min-w-0 flex-col rounded-md border border-border bg-background/60 p-3">
          <p className="text-xs font-semibold text-muted-foreground">02 · EVIDENCE</p>
          <h3 className="mt-1 font-semibold text-foreground">Inspect exports and parts</h3>
          <p className="mt-1 text-xs font-medium text-warning">Not verified by this Review</p>
          {!review.headRunId ? <p className="mt-2 text-sm font-medium text-foreground">No Review-linked run</p> : null}
          <p className="mt-2 flex-1 text-sm text-muted-foreground">
            {describeEvidence(Boolean(review.headRunId), otherRuns.length > 0)}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={artifactsHref}>
                {review.headRunId ? "Inspect Review-linked run artifacts" : "Browse Runs"}
              </Link>
            </Button>
            {review.headRunId ? (
              <Button asChild variant="ghost" size="sm">
                <Link href={`/runs/${encodeURIComponent(review.headRunId)}#boards`}>Check BOM risk</Link>
              </Button>
            ) : null}
          </div>
          {otherRuns.length > 0 ? (
            <div className="mt-3 border-t border-border pt-3">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Other runs for this repository commit
              </p>
              <ul className="mt-2 space-y-2">
                {otherRuns.map((run) => (
                  <li key={run.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="text-muted-foreground">
                      {run.status.replaceAll("_", " ")} | Run <code>{run.id.slice(0, 8)}</code>
                    </span>
                    <Link
                      href={`/runs/${encodeURIComponent(run.id)}/artifacts`}
                      className="font-medium text-primary underline underline-offset-2"
                    >
                      Inspect run artifacts
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </li>
        <li className="flex min-w-0 flex-col rounded-md border border-border bg-background/60 p-3">
          <p className="text-xs font-semibold text-muted-foreground">03 · DELIVERY</p>
          <h3 className="mt-1 font-semibold text-foreground">Authorize a verified package</h3>
          <p className="mt-1 text-xs font-medium text-warning">Separate release authorization required</p>
          <p className="mt-2 flex-1 text-sm text-muted-foreground">
            Guest sharing requires verified source-bound evidence, separate owner permission and plan availability. This
            Review never approves delivery.
          </p>
          <div className="mt-3">
            <Button asChild variant="outline" size="sm">
              <Link href={deliveriesHref}>Check delivery eligibility</Link>
            </Button>
          </div>
        </li>
      </ol>
    </section>
  );
}
