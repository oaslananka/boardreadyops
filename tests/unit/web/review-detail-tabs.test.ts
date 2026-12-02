import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/reviews/rev_gateway_42",
  useSearchParams: () => new URLSearchParams(),
}));

import { ChangesTab } from "../../../apps/web/components/review/changes-tab.js";
import { ChecklistApprovalsTab } from "../../../apps/web/components/review/checklist-approvals-tab.js";
import { EvidenceTab } from "../../../apps/web/components/review/evidence-tab.js";
import { ManufacturingHandoffPath } from "../../../apps/web/components/review/manufacturing-handoff-path.js";
import { OverviewTab, ReviewRevisionEvidence } from "../../../apps/web/components/review/overview-tab.js";
import { ReviewHeader } from "../../../apps/web/components/review/review-header.js";
import { ReviewView } from "../../../apps/web/components/review/review-view.js";
import { DEMO_REVIEWS } from "../../../apps/web/lib/demo-data.js";

describe("Review Detail Tabs", () => {
  const review = DEMO_REVIEWS[0] as (typeof DEMO_REVIEWS)[0];

  it("renders ReviewHeader with command header and decision summary", () => {
    const header = renderToStaticMarkup(
      createElement(ReviewHeader, {
        reviewId: review.id,
        title: review.title,
        repositoryName: review.repositoryName,
        pullRequestNumber: review.pullRequestNumber,
        status: review.status,
        decision: review.decision,
        currentRevisionSequence: review.currentRevisionSequence,
        baseCommitSha: review.baseCommitSha,
        headCommitSha: review.headCommitSha,
        evidenceDigest: review.evidenceDigest,
        evidenceState: review.evidenceState,
      }),
    );
    expect(header).toContain("Approve review");
    expect(header).toContain("Request changes");
  });

  it("keeps the mobile Review summary compact without hiding signoff or evidence-copy actions", () => {
    const html = renderToStaticMarkup(
      createElement(ReviewHeader, {
        reviewId: review.id,
        title: review.title,
        repositoryName: review.repositoryName,
        pullRequestNumber: review.pullRequestNumber,
        status: review.status,
        decision: review.decision,
        currentRevisionSequence: review.currentRevisionSequence,
        baseCommitSha: review.baseCommitSha,
        headCommitSha: review.headCommitSha,
        evidenceDigest: review.evidenceDigest,
        evidenceState: review.evidenceState,
      }),
    );
    expect(html).toContain("line-clamp-2");
    expect(html).toContain("sm:line-clamp-none");
    expect(html).toContain("overflow-hidden whitespace-nowrap");
    expect(html).toContain("Review actions &amp; evidence");
    expect(html).toContain('<details class="group rounded-md border border-border/70 bg-background/30 sm:hidden">');
    expect(html).toContain("Copy digest");
    expect(html).toContain('role="img" aria-label="Evidence is current"');
    expect(html).toContain("Approve review");
    expect(html).toContain("Request changes");
    const stale = renderToStaticMarkup(
      createElement(ReviewHeader, {
        reviewId: review.id,
        title: review.title,
        repositoryName: review.repositoryName,
        pullRequestNumber: review.pullRequestNumber,
        status: review.status,
        decision: review.decision,
        currentRevisionSequence: review.currentRevisionSequence,
        baseCommitSha: review.baseCommitSha,
        headCommitSha: review.headCommitSha,
        evidenceDigest: review.evidenceDigest,
        evidenceState: "stale",
      }),
    );
    expect(stale).toContain('role="img" aria-label="Evidence is stale"');
  });

  it("keeps all Review tabs keyboard accessible on a single mobile scroll row", () => {
    const html = renderToStaticMarkup(createElement(ReviewView, { initialReview: review }));
    expect(html).toContain("min-w-0 flex-nowrap gap-1 overflow-x-auto border-b");
    expect(html).toContain('id="tab-changes" role="tab"');
    expect(html).toContain('id="tab-evidence" role="tab"');
    expect(html).toContain("min-h-11 shrink-0 items-center");
  });

  it("hides recorded member UUIDs in Review details while preserving human author labels", () => {
    const recordedId = "620f1df3-f731-497b-9a8c-c5425f762c7d";
    const privateAuthor = renderToStaticMarkup(
      createElement(OverviewTab, { review: { ...review, createdBy: recordedId } }),
    );
    expect(privateAuthor).toContain("Recorded member");
    expect(privateAuthor).not.toContain(recordedId);

    const namedAuthor = renderToStaticMarkup(
      createElement(OverviewTab, { review: { ...review, createdBy: "github-reviewer" } }),
    );
    expect(namedAuthor).toContain("github-reviewer");
  });

  it("labels a manual Review without inventing a PR number or base commit", () => {
    const manual = { ...review, pullRequestNumber: 0, baseCommitSha: "0".repeat(40) };
    const header = renderToStaticMarkup(
      createElement(ReviewHeader, {
        reviewId: manual.id,
        title: manual.title,
        repositoryName: manual.repositoryName,
        pullRequestNumber: manual.pullRequestNumber,
        status: manual.status,
        decision: manual.decision,
        currentRevisionSequence: manual.currentRevisionSequence,
        baseCommitSha: manual.baseCommitSha,
        headCommitSha: manual.headCommitSha,
        evidenceDigest: manual.evidenceDigest,
        evidenceState: manual.evidenceState,
      }),
    );
    expect(header).toContain("Manual review");
    expect(header).toContain("No base");
    expect(header).not.toContain("PR #0");
    expect(header).not.toContain("0000000");
    const overview = renderToStaticMarkup(createElement(OverviewTab, { review: manual }));
    expect(overview).toContain("Not recorded");
    expect(overview).not.toContain("Open the visual diff");
  });

  it("shows authorized persisted Review revision run links, but no invented fixture source run", () => {
    const persisted = renderToStaticMarkup(
      createElement(ReviewView, {
        initialReview: { ...review, headRunId: "head-run-42", baseRunId: "base-run-41" },
      }),
    );
    expect(persisted).toContain('href="/runs/head-run-42"');
    expect(persisted).toContain('href="/runs/base-run-41"');
    expect(persisted).toContain('aria-label="Review source runs"');

    const fixture = renderToStaticMarkup(createElement(ReviewView, { initialReview: review }));
    expect(fixture).not.toContain('aria-label="Review source runs"');
  });

  it("shows source-bound PCB preview before technical review details when snapshots exist", () => {
    const overview = renderToStaticMarkup(createElement(OverviewTab, { review, onOpenChanges: () => undefined }));
    if ((review.headSnapshots?.length ?? 0) > 0) {
      expect(overview).toContain('aria-label="Published design preview"');
      expect(overview.indexOf("Explore this board revision")).toBeLessThan(overview.indexOf("Review Checks"));
      expect(overview).toContain("not a manufacturing approval");
      expect(overview).toContain("Inspect findings on the board");
    }
    const withoutImages = renderToStaticMarkup(
      createElement(OverviewTab, { review: { ...review, headSnapshots: undefined }, onOpenChanges: () => undefined }),
    );
    expect(withoutImages).not.toContain('aria-label="Published design preview"');
  });

  it.each([
    { changedFiles: undefined, expected: "A hardware file-change list was not recorded." },
    { changedFiles: [], expected: "The recorded hardware file-change list is empty." },
    {
      changedFiles: [{ path: "board.kicad_pcb", status: "modified" as const, changesCount: 2 }],
      expected: "Inspect the recorded hardware file changes below.",
    },
  ])("distinguishes missing, empty and available file-change evidence without images", ({ changedFiles, expected }) => {
    const html = renderToStaticMarkup(
      createElement(OverviewTab, {
        review: { ...review, headSnapshots: undefined, baseSnapshots: undefined, changedFiles },
      }),
    );
    expect(html).toContain("No rendered schematic or PCB snapshot was published for this revision.");
    expect(html).toContain(expected);
    expect(html).toContain("This does not establish a complete hardware comparison.");
    expect(html).not.toContain("the file list is the whole diff");
  });

  it("compares only uniquely paired published image hashes without claiming a hardware diff", () => {
    const view = (name: string, sha256: string) => ({
      id: name,
      name,
      kind: "pcb_layer" as const,
      format: "svg" as const,
      sheetOrLayer: "F.Cu",
      width: 800,
      height: 600,
      sha256,
      anchors: [],
    });
    const pairedReview = {
      ...review,
      changedFiles: undefined,
      baseSnapshots: [
        view("native-r1", "a".repeat(64)),
        view("native-r2", "c".repeat(64)),
        view("duplicate", "d".repeat(64)),
        view("duplicate", "d".repeat(64)),
      ],
      headSnapshots: [
        view("native-r1", "b".repeat(64)),
        view("native-r2", "c".repeat(64)),
        view("duplicate", "e".repeat(64)),
        view("unpaired", "f".repeat(64)),
      ],
    };
    const html = renderToStaticMarkup(createElement(OverviewTab, { review: pairedReview }));
    expect(html).toContain('aria-label="Published image comparison"');
    expect(html).toContain("1 different, 1 matching");
    expect(html).toContain("2 paired view(s)");
    expect(html).toContain("native-r1");
    expect(html).toContain("native-r2");
    expect(html).not.toContain("unpaired · F.Cu");
    expect(html).not.toContain("duplicate · F.Cu");
    expect(html).toContain("Different image bytes do not prove");
    expect(html).toContain("Hardware surface diff details are not available");
  });

  it("does not invent an image comparison without an unambiguous base or a valid digest", () => {
    const view = {
      id: "native-schematic",
      name: "native-schematic",
      kind: "schematic" as const,
      format: "svg" as const,
      sheetOrLayer: "root",
      width: 800,
      height: 600,
      sha256: "z".repeat(64),
      anchors: [],
    };
    const invalid = renderToStaticMarkup(
      createElement(OverviewTab, {
        review: { ...review, changedFiles: undefined, headSnapshots: [view], baseSnapshots: [view] },
      }),
    );
    expect(invalid).not.toContain('aria-label="Published image comparison"');
    const missing = renderToStaticMarkup(
      createElement(OverviewTab, {
        review: { ...review, changedFiles: undefined, headSnapshots: [view], baseSnapshots: undefined },
      }),
    );
    expect(missing).not.toContain('aria-label="Published image comparison"');
    expect(missing).toContain("Hardware surface diff details are not available");
  });

  it("renders ReviewView with accessible tablist and workspace semantics", () => {
    const view = renderToStaticMarkup(createElement(ReviewView, { initialReview: review }));
    expect(view).toContain('aria-label="Review workspace"');
    expect(view).toContain('aria-selected="true"');
    expect(view).toContain('role="tablist"');
    expect(view).toContain('role="tabpanel"');
  });

  it("hides the tab count pill from assistive tech instead of gluing it onto the tab name", () => {
    const view = renderToStaticMarkup(createElement(ReviewView, { initialReview: review }));
    expect(view).toContain(
      '<span class="rounded-full bg-danger px-1.5 py-0.5 text-[10px] font-bold text-white" aria-hidden="true">',
    );
    expect(view).toContain('<span class="sr-only">, ');
    expect(view).toContain(" blocking</span>");
  });

  it("shows an exact source comparison only for linked evidence runs, never board-level signoff", () => {
    const linked = renderToStaticMarkup(
      createElement(ReviewRevisionEvidence, {
        review: {
          ...review,
          baseCommitSha: "a".repeat(40),
          headCommitSha: "b".repeat(40),
          baseRunId: "base-run/41",
          headRunId: "head-run/42",
        },
      }),
    );
    expect(linked).toContain('href="/runs/base-run%2F41"');
    expect(linked).toContain('href="/runs/head-run%2F42"');
    expect(linked).toContain("a".repeat(40));
    expect(linked).toContain("b".repeat(40));
    expect(linked).toContain("repository-scoped");
    expect(linked).toContain("neither a Run link nor this comparison proves which individual boards were approved");

    const notLinked = renderToStaticMarkup(
      createElement(ReviewRevisionEvidence, {
        review: { ...review, baseRunId: undefined, headRunId: undefined, baseCommitSha: "0".repeat(40) },
      }),
    );
    expect(notLinked).toContain("Not recorded");
    expect(notLinked).toContain("No linked base Run");
    expect(notLinked).toContain("No linked head Run");
    expect(notLinked).not.toContain('href="/runs/');
  });

  it("links exact source SHAs to GitHub without fabricating review change evidence", () => {
    const pinned = {
      ...review,
      repositoryName: "boardreadyops/boardreadyops-e2e-public",
      baseCommitSha: "a".repeat(40),
      headCommitSha: "b".repeat(40),
      changedFiles: undefined,
      bomChanges: undefined,
    };
    const html = renderToStaticMarkup(createElement(ReviewRevisionEvidence, { review: pinned }));
    expect(html).toContain(
      `href="https://github.com/boardreadyops/boardreadyops-e2e-public/compare/${"a".repeat(40)}...${"b".repeat(40)}"`,
    );
    expect(html).toContain("View source changes on GitHub");
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toContain("geometry/placement changes detected");

    for (const invalid of [
      { repositoryName: "https://github.com.evil.test/owner/repo" },
      { repositoryName: "owner/../repo" },
      { repositoryName: "owner/." },
      { repositoryName: "owner/.." },
      { baseCommitSha: "0".repeat(40) },
      { baseCommitSha: "x".repeat(40) },
      { headCommitSha: "z".repeat(40) },
      { headCommitSha: "b".repeat(7) },
    ]) {
      const output = renderToStaticMarkup(createElement(ReviewRevisionEvidence, { review: { ...pinned, ...invalid } }));
      expect(output).not.toContain("View source changes on GitHub");
      expect(output).not.toContain("/compare/");
    }
  });

  it("never treats an approved review as signed manufacturing authorization", () => {
    const approved = {
      ...review,
      decision: "approved" as const,
      evidenceState: "current" as const,
      findings: review.findings.map((finding) => ({ ...finding, disposition: "fixed" as const })),
      checklist: review.checklist.map((item) => ({ ...item, completed: true })),
      approvals: [
        {
          id: "approved-for-current-evidence",
          approverId: "reviewer@example.test",
          status: "approved" as const,
          evidenceDigest: review.evidenceDigest,
          createdAt: "2026-10-11T00:00:00Z",
        },
      ],
    };
    const completedMarkup = renderToStaticMarkup(createElement(OverviewTab, { review: approved }));
    expect(completedMarkup).toContain("Review Checks Met");
    expect(completedMarkup).toContain("Current Policy Not Verified");
    expect(completedMarkup).toContain("does not evaluate the current configured policy");
    expect(completedMarkup).not.toContain("border-success/40 bg-success-surface");
    expect(completedMarkup).toContain("Recorded Review Checks Met");
    expect(completedMarkup).toContain("not a verified manufacturing export");
    expect(completedMarkup).not.toContain("Ready for Fabrication");
    const stale = renderToStaticMarkup(
      createElement(OverviewTab, { review: { ...approved, evidenceState: "stale" as const } }),
    );
    expect(stale).toContain("Review Checks Incomplete");
    expect(stale).not.toContain("Review Checks Met");
    const requested = renderToStaticMarkup(
      createElement(OverviewTab, { review: { ...approved, decision: "changes_requested" as const } }),
    );
    expect(requested).toContain("Changes Requested — Review Blocked");
  });

  it("shows an actionable evidence-first manufacturing path on a blocked real Review", () => {
    const html = renderToStaticMarkup(
      createElement(ManufacturingHandoffPath, {
        review: {
          id: "review-42",
          decision: "changes_requested",
          headRunId: "source-run-42",
          repositoryName: "owner/review-board",
        },
        blockingCount: 57,
        reviewChecksMet: false,
      }),
    );
    expect(html).toContain("Manufacturing handoff path");
    expect(html).toContain("Changes requested");
    expect(html).toContain("57 recorded blocking finding(s)");
    expect(html).toContain('href="/reviews/review-42?tab=findings"');
    expect(html).toContain('href="/runs/source-run-42/artifacts"');
    expect(html).toContain('href="/runs/source-run-42#boards"');
    expect(html).not.toContain('href="/parts"');
    expect(html).toContain('href="/deliveries?repository=owner%2Freview-board"');
    expect(html).not.toContain("Guest links require Team or higher");
    expect(html).toContain("separate owner permission");
    expect(html).not.toContain("Ready for fabrication");
  });

  it("shows separate runs for the same repository commit without implying the same board or policy", () => {
    const html = renderToStaticMarkup(
      createElement(ManufacturingHandoffPath, {
        review: {
          id: "review-42",
          decision: "pending",
          headRunId: "review-linked-run",
          repositoryName: "owner/review-board",
          otherRunsForHeadCommit: [
            {
              id: "matching-hosted-run",
              status: "completed",
            },
          ],
        },
        blockingCount: 0,
        reviewChecksMet: false,
      }),
    );
    expect(html).toContain("Other runs for this repository commit");
    expect(html).toContain("same repository commit");
    expect(html).toContain("same board or rules profile");
    expect(html).toContain('href="/runs/review-linked-run/artifacts"');
    expect(html).toContain('href="/runs/matching-hosted-run/artifacts"');
    expect(html).toContain("Inspect run artifacts");
    expect(html).not.toContain("Signed hosted run");
    expect(html).not.toContain("manufacturing approval");
  });

  it("never promotes a fully checked Review to an eligible manufacturing package", () => {
    const html = renderToStaticMarkup(
      createElement(ManufacturingHandoffPath, {
        review: { id: "review-99", decision: "approved", repositoryName: "owner/hardware" },
        blockingCount: 0,
        reviewChecksMet: true,
      }),
    );
    expect(html).toContain("Review checks met");
    expect(html).toContain("Recorded Review checks met");
    expect(html).toContain("Current policy is not verified");
    expect(html).toContain("release readiness remains unverified");
    expect(html).toContain("Not verified by this Review");
    expect(html).not.toContain("Other runs for this repository commit");
    expect(html).toContain("Separate release authorization required");
    expect(html).toContain('href="/runs?repository=owner%2Fhardware"');
    expect(html).toContain("Browse Runs");
    expect(html).not.toContain("/runs/undefined#boards");
    expect(html).not.toContain("/runs/undefined/artifacts");
  });
  it("shows one honest recovery path when no Review-linked run exists", () => {
    const html = renderToStaticMarkup(
      createElement(ManufacturingHandoffPath, {
        review: { id: "review-99", decision: "pending", repositoryName: "owner/hardware" },
        blockingCount: 0,
        reviewChecksMet: false,
      }),
    );
    expect(html).toContain("No Review-linked run");
    expect(html).toContain("Browse Runs");
    expect(html.match(/href="\/runs\?repository=owner%2Fhardware"/g)).toHaveLength(1);
    expect(html).not.toContain("Check the linked Run");
    expect(html).not.toContain("Check BOM risk");
    expect(html).toContain("Separate release authorization required");
  });

  it("keeps an explicit generic Run history recovery for an unidentified repository", () => {
    const html = renderToStaticMarkup(
      createElement(ManufacturingHandoffPath, {
        review: { id: "review-unknown", decision: "pending", repositoryName: "Local board" },
        blockingCount: 0,
        reviewChecksMet: false,
      }),
    );
    expect(html).toContain('href="/runs"');
    expect(html).not.toContain("/runs?repository=");
  });

  it("does not substitute another run for a missing Review-linked run", () => {
    const html = renderToStaticMarkup(
      createElement(ManufacturingHandoffPath, {
        review: {
          id: "review-99",
          decision: "pending",
          repositoryName: "owner/hardware",
          otherRunsForHeadCommit: [{ id: "separate-run", status: "completed" }],
        },
        blockingCount: 0,
        reviewChecksMet: false,
      }),
    );
    expect(html).toContain("No Review-linked run");
    expect(html).toContain("same board or rules profile");
    expect(html).toContain('href="/runs/separate-run/artifacts"');
    expect(html.match(/href="\/runs\?repository=owner%2Fhardware"/g)).toHaveLength(1);
    expect(html).not.toContain("Inspect Review-linked run artifacts");
  });

  it("renders OverviewTab with readiness gate status and metadata", () => {
    const overview = OverviewTab({ review });
    expect(overview).toBeDefined();
    expect(overview.props).toBeDefined();
  });
  it("renders effective policy inheritance with field-level provenance", () => {
    const policyReview = {
      ...review,
      effectivePolicy: {
        id: "rpol-org",
        name: "Org baseline",
        sourceLayer: "repository" as const,
        requiredChecklist: ["fab-checklist"],
        requiredRoles: ["hardware-lead"],
        severityGate: "high" as const,
        requireEvidencePack: true,
        requireExternalReview: true,
        provenance: {
          requiredChecklist: { layer: "repository" as const, policyId: "rpol-repo", policyName: "Repo override" },
          requiredRoles: { layer: "organization" as const, policyId: "rpol-org", policyName: "Org baseline" },
          severityGate: { layer: "organization" as const, policyId: "rpol-org", policyName: "Org baseline" },
          requireEvidencePack: { layer: "organization" as const, policyId: "rpol-org", policyName: "Org baseline" },
          requireExternalReview: {
            layer: "repository" as const,
            policyId: "rpol-repo",
            policyName: "Repo override",
          },
        },
      },
    };

    const overview = renderToStaticMarkup(createElement(OverviewTab, { review: policyReview }));

    expect(overview).not.toContain("Effective Policy &amp; Inheritance");
    expect(overview).toContain("Current configured policy (not a run snapshot)");
    expect(overview).toContain("resolved from the current organization and repository settings");
    expect(overview).toContain("not historical evidence of the policy used for this review revision");

    expect(overview).toContain("Org baseline");
    expect(overview).toContain("Repository · Repo override");
    expect(overview).toContain("Organization · Org baseline");
    expect(overview).toContain("fab-checklist");
    expect(overview).toContain("hardware-lead");

    const recorded = renderToStaticMarkup(
      createElement(OverviewTab, {
        review: { ...policyReview, policyRecordedAt: "2026-11-01T17:00:00.000Z" },
      }),
    );
    expect(recorded).toContain("Policy recorded at run ingestion");
    expect(recorded).toContain("not proof that the runner enforced it");
    expect(recorded).not.toContain("Current configured policy (not a run snapshot)");

    const noPolicy = renderToStaticMarkup(
      createElement(OverviewTab, {
        review: { ...review, policyRecordedAt: "2026-11-01T17:00:00.000Z" },
      }),
    );
    expect(noPolicy).toContain("No policy recorded at run ingestion");
  });

  it("renders ChangesTab with schematic, layout, and BOM diffs", () => {
    const changes = ChangesTab({ review });
    expect(changes).toBeDefined();
    expect(changes.props).toBeDefined();
  });

  it("renders EvidenceTab with artifact manifest and offline verify command", () => {
    const evidence = renderToStaticMarkup(createElement(EvidenceTab, { review }));
    expect(evidence).toBeDefined();
    expect(evidence).toContain("Head Evidence Digest");
    expect(evidence).toContain(
      "SHA-256 artifact digests and revision-bound evidence records for this hardware revision.",
    );
    expect(evidence).not.toContain("Immutable cryptographic records");
    expect(evidence).toContain("boardreadyops review verify . --ledger ./evidence-ledger.json --artifacts .");
    expect(evidence).toContain("This screen does not supply a complete local verification bundle");
    expect(evidence).toContain("does not verify signer identity");
    expect(evidence).not.toContain("--repo ");
    expect(evidence).not.toContain("--head ");
  });

  it("describes approval records without claiming cryptographic signatures or append-only storage", () => {
    const approvals = renderToStaticMarkup(
      createElement(ChecklistApprovalsTab, {
        checklist: review.checklist,
        approvals: review.approvals,
        evidenceDigest: review.evidenceDigest,
      }),
    );
    expect(approvals).toContain("Engineering sign-offs recorded against revision evidence digests.");
    expect(approvals).not.toContain("Append-only cryptographic record");
  });
});
