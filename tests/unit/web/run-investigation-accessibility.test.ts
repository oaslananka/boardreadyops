import { Window } from "happy-dom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RunDesignView } from "../../../apps/web/components/run-design-view.js";
import {
  ArtifactsView,
  AttemptsView,
  AuditView,
  FindingsView,
  PublicationView,
  RunPageFrame,
  RunUnavailable,
  reviewPublishCommand,
  SummaryView,
} from "../../../apps/web/components/run-investigation.js";
import type { RunDetail } from "../../../apps/web/lib/run-dashboard.js";

const domGlobalKeys = ["window", "document", "Node", "Element", "Document", "HTMLElement", "SVGElement"] as const;
type DomGlobalKey = (typeof domGlobalKeys)[number];
type DomGlobalSnapshot = Record<DomGlobalKey, unknown>;

function installDomGlobals(window: Window): DomGlobalSnapshot {
  const globalObject = globalThis as unknown as Record<string, unknown>;
  const previous = Object.fromEntries(domGlobalKeys.map((key) => [key, globalObject[key]])) as DomGlobalSnapshot;
  Object.assign(globalObject, {
    window,
    document: window.document,
    Node: window.Node,
    Element: window.Element,
    Document: window.Document,
    HTMLElement: window.HTMLElement,
    SVGElement: window.SVGElement,
  });
  return previous;
}

function restoreDomGlobals(previous: DomGlobalSnapshot): void {
  const globalObject = globalThis as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) Reflect.deleteProperty(globalObject, key);
    else Reflect.set(globalObject, key, value);
  }
}

function sampleRun(): RunDetail {
  return {
    id: "run-accessible",
    status: "completed",
    decision: "pass",
    commitSha: "0123456789abcdef0123456789abcdef01234567",
    ref: "refs/heads/main",
    pullRequestNumber: 221,
    triggerKind: "pull_request",
    startedAt: "2026-07-30T00:00:00.000Z",
    completedAt: "2026-07-30T00:02:00.000Z",
    durationMs: 120_000,
    boardReadyOpsVersion: "1.22.0",
    kicadVersion: "10.0",
    githubCheckRunId: "123456",
    readinessScore: 96,
    resultContractVersion: 1,
    conclusion: "success",
    metrics: { readinessScore: 96 },
    reportLinks: [],
    lastPublicationAttemptAt: "2026-07-30T00:02:00.000Z",
    githubCheckPublishedAt: "2026-07-30T00:02:01.000Z",
    githubCommentPublishedAt: undefined,
    lastPublicationError: undefined,
    repository: "oaslananka/boardreadyops",
    repositoryId: "repo-accessible",
    repositoryPrivate: false,
    trustMode: "safe",
    safeModeReasons: ["private-repository"],
    investigationState: "completed",
    reconciliationCount: 0,
    deadLetterCount: 0,
    lastActivityAt: "2026-07-30T00:02:00.000Z",
    findings: [
      {
        id: "finding-1",
        ruleId: "bom.missing-mpn",
        severity: "high",
        message: "A populated component has no manufacturer part number.",
        path: "hardware/main.kicad_sch",
        kind: "bom",
        waivedAt: undefined,
      },
    ],
    findingsPage: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
    categoryBreakdown: [
      { category: "sourcing", total: 1, critical: 0, high: 1, medium: 0, low: 0, info: 0 },
      { category: "electrical", total: 0, critical: 0, high: 0, medium: 0, low: 0, info: 0 },
    ],
    artifacts: [
      {
        id: "artifact-1",
        kind: "report",
        name: "boardreadyops.report.html",
        sha256: "a".repeat(64),
        bytes: 2048,
        role: "primary",
        contentType: "text/html",
        executionAttemptId: undefined,
        uploadedAt: "2026-07-30T00:02:00.000Z",
        downloadUrl: "https://boardreadyops.example/runs/run-accessible/artifacts/artifact-1",
        availability: "available",
        retention: "no-automatic-expiry",
        retentionUntil: undefined,
      },
    ],
    artifactsPage: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
    artifactLifecycle: { deleted: 1, missing: 1, pendingDeletion: 1, failedDeletion: 0 },
    attempts: [],
    transitions: [],
    productionBatches: [
      {
        id: "batch-1",
        externalBatchId: "PILOT-42",
        manufacturer: "Acme EMS",
        manufacturedOn: "2026-07-28",
        quantity: 750,
        firstPassYieldBps: 9875,
        reworkCount: 6,
        scrapCount: 2,
        notes: "Design-partner pilot",
        correctiveAction: "Tighten paste inspection on U3",
        sourceKind: "csv",
        sourceName: "pilot-outcomes.csv",
        sourceSha256: "c".repeat(64),
        importedAt: "2026-07-30T00:03:00.000Z",
        defects: [{ category: "aoi", code: "QFN_BRIDGE", count: 3, notes: "U3" }],
      },
    ],
    productionSummary: {
      batchCount: 3,
      quantity: 2000,
      firstPassYieldBps: 9850,
      reworkCount: 11,
      scrapCount: 3,
      defectCount: 7,
    },
    productionBaseline: {
      runId: "run-previous",
      commitSha: "f".repeat(40),
      completedAt: "2026-06-30T00:02:00.000Z",
      batchCount: 2,
      quantity: 1000,
      firstPassYieldBps: 9700,
      reworkCount: 18,
      scrapCount: 5,
      defectCount: 9,
    },
    boards: [
      {
        boardId: "7b000000-0000-4000-8000-0000000000b1",
        project: "hardware/mainboard/mainboard.kicad_pro",
        displayName: "mainboard",
        capturedAt: "2026-07-10T16:05:00.000Z",
        componentCount: 3,
        identifiedComponentCount: 2,
        unidentifiedComponentCount: 1,
        riskyLifecycleCount: 1,
      },
    ],
  };
}

function viewMarkup(view: "artifacts" | "attempts" | "findings" | "summary"): string {
  const run = sampleRun();
  const children =
    view === "summary"
      ? createElement(SummaryView, { run })
      : view === "attempts"
        ? createElement(AttemptsView, { run })
        : view === "findings"
          ? createElement(FindingsView, { run, signedIn: true, searchParameters: { findingGroup: "severity" } })
          : createElement(ArtifactsView, { run, searchParameters: {} });
  return renderToStaticMarkup(createElement(RunPageFrame, { run, active: view, signedIn: true, children }));
}

async function axeViolations(markup: string, path: string): Promise<string[]> {
  const window = new Window({ url: `https://boardreadyops.example${path}` });
  window.document.write(
    `<!doctype html><html lang="en"><head><title>Run investigation</title></head><body>${markup}</body></html>`,
  );
  const previous = installDomGlobals(window);
  try {
    const axe = (await import("axe-core")).default;
    const result = await axe.run(window.document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] },
    });
    return result.violations.map((violation) => `${violation.id}: ${violation.help}`);
  } finally {
    restoreDomGlobals(previous);
    await window.close();
  }
}

describe("run investigation accessibility", () => {
  beforeEach(() => {
    vi.stubEnv("BOARDREADYOPS_RELEASE_REPOSITORIES", "all");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(["summary", "findings", "design", "attempts", "artifacts", "publication", "audit"] as const)(
    "keeps signed-out %s evidence readable and replaces unavailable Run actions with contextual sign-in",
    (active) => {
      const run = sampleRun();
      const markup = renderToStaticMarkup(
        createElement(RunPageFrame, { run, active, signedIn: false }, "Recorded evidence"),
      );
      expect(markup).toContain("Recorded evidence");
      expect(markup).toContain("Readiness checks passed");
      expect(markup).not.toContain("Re-run readiness");
      expect(markup).not.toContain("Queue release preview");
      expect(markup).toContain("Sign in to manage this run");
      expect(markup).toContain("Repository access is required");
      const suffix = active === "summary" ? "" : `/${active}`;
      expect(markup).toContain(
        `href="/api/auth/github/login?return_to=${encodeURIComponent(`/runs/${run.id}${suffix}`)}"`,
      );
    },
  );

  it("does not imply that signing in enables actions on a branch-only run", () => {
    const run = sampleRun();
    run.pullRequestNumber = undefined;
    const markup = renderToStaticMarkup(
      createElement(RunPageFrame, { run, active: "summary", signedIn: false }, "Recorded evidence"),
    );
    expect(markup).toContain("Open a pull request");
    expect(markup).not.toContain("Sign in to manage this run");
    expect(markup).not.toContain("Re-run readiness");
    expect(markup).not.toContain("Queue release preview");
  });

  it("keeps signed-out finding evidence and grouping while offering one contextual sign-in instead of exception actions", async () => {
    const run = sampleRun();
    const finding = run.findings[0];
    if (!finding) throw new Error("Missing test finding");
    run.findings = [finding, { ...finding, id: "finding-2" }];
    run.findingsPage = { ...run.findingsPage, total: 2 };
    const markup = renderToStaticMarkup(
      createElement(FindingsView, { run, signedIn: false, searchParameters: { findingGroup: "rule" } }),
    );
    expect(markup).toContain("2 matching findings");
    expect(markup).toContain("Show 1 more findings for bom.missing-mpn on this page");
    expect(markup).toContain("A populated component has no manufacturer part number.");
    expect(markup).not.toContain("Request exception");
    expect(markup.match(/Sign in to request an exception/g)).toHaveLength(1);
    expect(markup).toContain('href="/api/auth/github/login?return_to=%2Fruns%2Frun-accessible%2Ffindings"');
    expect(await axeViolations(markup, "/runs/run-accessible/findings")).toEqual([]);
  });

  it("lets mobile design viewers reach source-bound evidence before optional metadata and actions", async () => {
    const run = sampleRun();
    const markup = renderToStaticMarkup(
      createElement(
        RunPageFrame,
        { run, active: "design", signedIn: true },
        createElement("section", { id: "design-evidence" }, "Design view"),
      ),
    );
    expect(markup).toContain('<details class="rounded-md border border-border bg-card lg:hidden">');
    expect(markup).toContain("Run details and actions");
    expect(markup).toContain('class="hidden lg:block"');
    expect(markup).toContain("overflow-x-auto border-b border-border");
    expect(markup.indexOf("Run details and actions")).toBeLessThan(markup.indexOf("Readiness checks passed"));
    expect(markup.indexOf("Readiness checks passed")).toBeLessThan(markup.indexOf('id="design-evidence"'));
    expect(await axeViolations(markup, `/runs/${run.id}/design`)).toEqual([]);
  });

  it("keeps unsigned-run evidence accessible without repeating a full warning panel before the mobile design", async () => {
    const run = sampleRun();
    run.investigationState = "partial_data";
    run.readinessScore = undefined;
    const markup = renderToStaticMarkup(
      createElement(
        RunPageFrame,
        { run, active: "design", signedIn: true },
        createElement("section", { id: "design-evidence" }, "Source-bound design"),
      ),
    );
    expect(markup).toContain("Readiness not verified");
    expect(markup).toContain("Inspect evidence");
    expect(markup).toContain("No accepted signed result");
    expect(markup).not.toContain(
      "A stored decision cannot confirm fabrication readiness; check the execution and publication record.",
    );
    expect(markup).toContain("Additional evidence limitations");
    expect(markup).toContain("<details");
    expect(markup.indexOf("Additional evidence limitations")).toBeLessThan(markup.indexOf('id="design-evidence"'));
    expect(markup).toContain("No GitHub Actions run is linked to this record");
    expect(markup).toContain('href="/runs/run-accessible/publication"');
    expect(await axeViolations(markup, "/runs/run-accessible/design")).toEqual([]);

    const summary = renderToStaticMarkup(
      createElement(
        RunPageFrame,
        { run, active: "summary", signedIn: true },
        createElement("section", null, "Summary"),
      ),
    );
    expect(summary).toContain("This run has partial data · why</summary>");
    expect(summary).toContain("Inspect missing result");
    expect(summary).not.toContain("Additional evidence limitations");
    expect(await axeViolations(summary, "/runs/run-accessible")).toEqual([]);
  });

  it("shows honest unavailable run feedback without inventing result data", async () => {
    const markup = renderToStaticMarkup(createElement(RunUnavailable, { runId: "missing-run-42" }));
    expect(markup).toContain("Run details temporarily unavailable");
    expect(markup).toContain("missing-run-42");
    expect(markup).toContain("No run data was inferred or cached");
    expect(markup).toContain("GitHub issue");
    expect(await axeViolations(markup, "/runs/missing-run-42/design")).toEqual([]);
  });

  it("makes the user-facing finding the first task, before metadata and optional execution evidence", async () => {
    const summary = viewMarkup("summary");
    const findings = viewMarkup("findings");
    const art = viewMarkup("artifacts");

    for (const markup of [summary, findings, art]) {
      expect(markup).toContain('<details class="rounded-md border border-border bg-card lg:hidden">');
      expect(markup).toContain("Run details and actions");
      const nav = markup.slice(markup.indexOf('aria-label="Run investigation"'));
      expect(nav.indexOf(">Overview</a>")).toBeLessThan(nav.indexOf(">Findings</a>"));
      expect(nav.indexOf(">Findings</a>")).toBeLessThan(nav.indexOf(">PCB / Schematic</a>"));
      expect(nav).toContain("More evidence");
      expect(nav).toContain(">Publication</a>");
    }

    expect(summary.indexOf("1 matching finding")).toBeLessThan(summary.indexOf("Source and runtime"));
    expect(findings).toContain('id="finding-results"');
    expect(findings).toContain("Search, filter and sort findings");
    expect(findings).toContain(
      'href="/runs/run-accessible/findings?findingState=active&amp;findingSort=severity#finding-results"',
    );
    expect(findings.indexOf('id="finding-results"')).toBeLessThan(findings.indexOf("A populated component"));
    expect(await axeViolations(findings, "/runs/run-accessible/findings")).toEqual([]);
  });

  it("gives no-snapshot reviews a direct route to recorded evidence without claiming artwork exists", () => {
    const markup = renderToStaticMarkup(
      createElement(RunDesignView, { runId: "run-accessible", snapshots: [], totalFindings: 19 }),
    );
    expect(markup).toContain("No PCB or schematic preview published for this run");
    expect(markup).toContain("Investigate 19 recorded findings");
    expect(markup).toContain('href="/runs/run-accessible/findings#finding-results"');
    expect(markup).toContain("Publish source-derived PCB and schematic views");
    expect(markup).not.toContain("PCB geometry verified");
  });

  it("keeps the run header stacked through tablet widths and wraps long source identities", () => {
    const html = viewMarkup("findings");
    expect(html).toContain("lg:flex-row lg:items-start lg:justify-between");
    expect(html).toContain('class="min-w-0"');
    expect(html).toContain("break-words text-xl font-bold");
    expect(html).toContain("min-w-0 break-all");
    expect(html).not.toContain("sm:flex-row sm:items-start sm:justify-between");
  });

  it("distinguishes an unfiltered empty run from filters that matched no artifacts", () => {
    const run = sampleRun();
    run.artifacts = [];
    run.artifactsPage = { page: 1, pageSize: 25, total: 0, totalPages: 1 };

    const empty = renderToStaticMarkup(createElement(ArtifactsView, { run, searchParameters: {} }));
    expect(empty).toContain("No stored artifacts for this run");
    expect(empty).toContain("A passing readiness check does not automatically produce a manufacturing package");
    expect(empty).not.toContain("No matching artifacts");

    const filtered = renderToStaticMarkup(
      createElement(ArtifactsView, { run, searchParameters: { artifactRole: "manufacturing" } }),
    );
    expect(filtered).toContain("No matching artifacts");
    expect(filtered).toContain("No current artifact metadata matches these filters");
    expect(filtered).not.toContain("No stored artifacts for this run");
  });

  it("does not pretend an unsigned historical run has a Check Run, metrics or GitHub workflow logs", async () => {
    const run = sampleRun();
    run.investigationState = "partial_data";
    run.resultContractVersion = undefined;
    run.metrics = {};
    run.githubCheckRunId = undefined;
    run.githubCheckPublishedAt = undefined;
    run.lastPublicationAttemptAt = undefined;

    const markup = renderToStaticMarkup(
      createElement(
        RunPageFrame,
        { run, active: "publication", signedIn: true },
        createElement(PublicationView, { run }),
      ),
    );

    expect(markup).toContain("No signed result arrived, so numeric metrics cannot be verified");
    expect(markup).toContain("No signed result or report links were received");
    expect(markup).toContain("No published Check Run is recorded");
    expect(markup).toContain("No GitHub Actions run is linked to this record");
    expect(markup).toContain('href="/runs/run-accessible/attempts"');
    expect(markup).toContain("Inspect recorded attempts");
    expect(markup).not.toContain("The Check Run and the workflow logs in your repository have the full detail.");
    expect(markup).not.toContain("workflow logs in GitHub are the record to trust");
    expect(markup).toContain(
      "No GitHub Actions run is linked to this record, so workflow logs cannot be assumed to exist.",
    );
    expect(markup).not.toContain("Open linked GitHub Actions run");
    expect(await axeViolations(markup, "/runs/run-accessible/publication")).toEqual([]);
  });

  it("links a recorded workflow run without claiming its logs or report files are present", () => {
    const run = sampleRun();
    run.investigationState = "partial_data";
    run.resultContractVersion = undefined;
    run.githubCheckPublishedAt = undefined;
    run.githubCheckRunId = undefined;
    run.reportLinks = [];
    run.attempts = [
      {
        id: "attempt-1",
        attemptNumber: 1,
        status: "failed",
        createdAt: run.startedAt,
        dispatchRequestedAt: run.startedAt,
        dispatchedAt: run.startedAt,
        startedAt: run.startedAt,
        heartbeatAt: undefined,
        completedAt: run.completedAt,
        retryAfterAt: undefined,
        workflowDispatchId: "456789",
        workflowRunUrl: "https://github.com/oaslananka/boardreadyops/actions/runs/456789",
        failureClass: "publication_missing",
        failureMessage: undefined,
        resultDigest: undefined,
      },
    ];
    const markup = renderToStaticMarkup(createElement(PublicationView, { run }));

    expect(markup).toContain("A GitHub Actions run is linked to this record");
    const summary = renderToStaticMarkup(
      createElement(RunPageFrame, { run, active: "summary", signedIn: true }, createElement(SummaryView, { run })),
    );
    expect(summary).toContain("workflow logs do not replace a signed result");
    expect(summary).not.toContain("workflow logs in GitHub are the record to trust");
    expect(markup).toContain('href="https://github.com/oaslananka/boardreadyops/actions/runs/456789"');
    expect(markup).toContain("Open linked GitHub Actions run");
    expect(markup).toContain("No published Check Run is recorded");
    expect(markup).not.toContain("have the full detail");
  });

  it("recognizes a published Check Run without inventing accepted report links", () => {
    const run = sampleRun();
    run.reportLinks = [];
    run.attempts = [];
    const markup = renderToStaticMarkup(createElement(PublicationView, { run }));

    expect(markup).toContain("No report links were recorded for this run");
    expect(markup).toContain("A published Check Run is recorded");
    expect(markup).toContain("No GitHub Actions run is linked to this record");
    expect(markup).not.toContain("Open linked GitHub Actions run");
  });

  it("links GitHub Actions logs and repository-owned artifacts from the authoritative workflow run", () => {
    const run = sampleRun();
    run.attempts = [
      {
        id: "attempt-1",
        attemptNumber: 1,
        status: "completed",
        createdAt: run.startedAt,
        dispatchRequestedAt: run.startedAt,
        dispatchedAt: run.startedAt,
        startedAt: run.startedAt,
        heartbeatAt: run.completedAt,
        completedAt: run.completedAt,
        retryAfterAt: undefined,
        workflowDispatchId: "456789",
        workflowRunUrl: "https://github.com/oaslananka/boardreadyops/actions/runs/456789",
        failureClass: undefined,
        failureMessage: undefined,
        resultDigest: "b".repeat(64),
      },
    ];

    const summary = renderToStaticMarkup(createElement(SummaryView, { run }));
    const attempts = renderToStaticMarkup(createElement(AttemptsView, { run }));
    const artifacts = renderToStaticMarkup(createElement(ArtifactsView, { run, searchParameters: {} }));

    for (const markup of [summary, attempts, artifacts]) {
      expect(markup).toContain("https://github.com/oaslananka/boardreadyops/actions/runs/456789");
    }
    expect(summary).toContain("Open GitHub Actions run");
    expect(attempts).toContain("Open workflow logs and artifacts");
    expect(artifacts).toContain("Open repository-owned GitHub Actions artifacts");
  });

  it("explains missing managed artifacts without hiding a linked GitHub Actions report run", async () => {
    const run = sampleRun();
    run.artifacts = [];
    run.artifactsPage = { page: 1, pageSize: 25, total: 0, totalPages: 0 };
    run.attempts = [
      {
        id: "attempt-1",
        attemptNumber: 1,
        status: "completed",
        createdAt: run.startedAt,
        dispatchRequestedAt: run.startedAt,
        dispatchedAt: run.startedAt,
        startedAt: run.startedAt,
        heartbeatAt: run.completedAt,
        completedAt: run.completedAt,
        retryAfterAt: undefined,
        workflowDispatchId: "456789",
        workflowRunUrl: "https://github.com/oaslananka/boardreadyops/actions/runs/456789",
        failureClass: undefined,
        failureMessage: undefined,
        resultDigest: "b".repeat(64),
      },
    ];

    const summary = renderToStaticMarkup(createElement(SummaryView, { run }));
    const artifacts = renderToStaticMarkup(createElement(ArtifactsView, { run, searchParameters: {} }));
    for (const markup of [summary, artifacts]) {
      expect(markup).toContain("GitHub Actions report uploads are separate");
      expect(markup).toContain("They are not a signed manufacturing package");
      expect(markup).toContain("Inspect GitHub Actions reports");
      expect(markup).toContain('href="https://github.com/oaslananka/boardreadyops/actions/runs/456789"');
      expect(markup).not.toContain("Signed manufacturing package available");
    }
    expect(artifacts).toContain("No BoardReadyOps-managed artifacts");
    expect(await axeViolations(summary, "/runs/run-accessible")).toEqual([]);
  });

  it("does not invent a GitHub report link when no workflow run was recorded", () => {
    const run = sampleRun();
    run.artifacts = [];
    run.artifactsPage = { page: 1, pageSize: 25, total: 0, totalPages: 0 };
    run.attempts = [];
    for (const markup of [
      renderToStaticMarkup(createElement(SummaryView, { run })),
      renderToStaticMarkup(createElement(ArtifactsView, { run, searchParameters: {} })),
    ]) {
      expect(markup).not.toContain("Inspect GitHub Actions reports");
      expect(markup).not.toContain("GitHub Actions report uploads are separate");
    }
  });

  it("shows a compact rule-first triage for a real run with many repeated KiCad violations", async () => {
    const run = sampleRun();
    const finding = run.findings[0];
    if (!finding) throw new Error("Missing fixture finding");
    run.findings = Array.from({ length: 25 }, (_, index) => ({
      ...finding,
      id: `finding-${index}`,
      ruleId: index === 24 ? "drc.unconnected_items" : "drc.copper_edge_clearance",
      message: index === 24 ? "Unconnected pad" : "Board edge clearance violation",
    }));
    run.findingsPage = { page: 1, pageSize: 25, total: 326, totalPages: 14 };

    const markup = renderToStaticMarkup(createElement(FindingsView, { run, signedIn: true, searchParameters: {} }));
    expect(markup).toContain("326 matching findings");
    expect(markup).toContain("Show 23 more findings for drc.copper_edge_clearance on this page");
    expect(markup).toContain("drc.unconnected_items");
    expect(markup).toContain("24 on this page");
    expect(markup.match(/Request exception/g)).toHaveLength(25);
    expect(await axeViolations(markup, "/runs/run-accessible/findings")).toEqual([]);
  });

  it("preserves all individual finding rows when the user explicitly disables grouping", () => {
    const run = sampleRun();
    const finding = run.findings[0];
    if (!finding) throw new Error("Missing fixture finding");
    run.findings = Array.from({ length: 25 }, (_, index) => ({
      ...finding,
      id: `finding-${index}`,
      ruleId: "drc.copper_edge_clearance",
    }));
    run.findingsPage = { page: 1, pageSize: 25, total: 326, totalPages: 14 };
    const markup = renderToStaticMarkup(
      createElement(FindingsView, { run, signedIn: true, searchParameters: { findingGroup: "none" } }),
    );
    expect(markup).not.toContain("Show 24 more findings");
    expect(markup.match(/Request exception/g)).toHaveLength(25);
  });
  it("puts decision and evidence identity ahead of secondary metadata", () => {
    const markup = viewMarkup("summary");
    expect(markup).toContain("Release readiness");
    expect(markup).toContain("Readiness score");
    expect(markup).toContain("run-identity-meta");
    expect(markup).toContain("run-readiness-signature");
    expect(markup).toContain("Open this run in GitHub");

    // The verdict is the answer somebody came for, so it comes before the evidence that
    // supports it. Asserting the order rather than mere presence is the point of this test's
    // name; the identity header above it only says which run this is.
    expect(markup).toContain("Readiness checks passed");
    expect(markup.indexOf("Readiness checks passed")).toBeLessThan(markup.indexOf('aria-label="Run investigation"'));
    expect(markup.indexOf('aria-label="Run investigation"')).toBeLessThan(markup.indexOf("Source and runtime"));
    expect(markup.indexOf("Readiness checks passed")).toBeLessThan(markup.indexOf("Open this run in GitHub"));

    // The header states which run this is; the verdict states the outcome. Repeating the
    // outcome in both is what made the page read as a status dump.
    expect(markup).not.toContain("Decision: Pass");
  });

  it("does not present an absent score or safe execution mode as a fabrication pass", () => {
    const run = sampleRun();
    run.readinessScore = undefined;
    const children = createElement(SummaryView, { run });
    const markup = renderToStaticMarkup(
      createElement(RunPageFrame, { run, active: "summary", signedIn: true, children }),
    );
    expect(markup).toContain("Not reported");
    expect(markup).toContain("Readiness score unavailable");
    expect(markup).toContain("Safe (restricted execution)");
    expect(markup).toContain("Trust mode describes execution permissions, not whether fabrication checks passed.");
    expect(markup).toContain("Readiness checks passed");
  });

  it("does not show a fabrication-ready headline when a passed run lacks a signed result", () => {
    const run = sampleRun();
    run.investigationState = "partial_data";
    const html = renderToStaticMarkup(
      createElement(RunPageFrame, { run, active: "summary", signedIn: true }, createElement(SummaryView, { run })),
    );
    expect(html).toContain("Readiness not verified");
    expect(html).toContain("This run has partial data");
    expect(html).toContain("Inspect missing result");
    expect(html).not.toContain("Readiness checks passed");
  });

  it("keeps private run identifiers out of public issue-reporting guidance", () => {
    const run = sampleRun();
    run.repositoryPrivate = true;
    const markup = renderToStaticMarkup(createElement(AuditView, { run }));
    const unavailable = renderToStaticMarkup(createElement(RunUnavailable, { runId: run.id }));
    for (const html of [markup, unavailable]) {
      expect(html).toContain("Do not post run IDs");
      expect(html).toContain("private support channel");
      expect(html).not.toContain("https://github.com/oaslananka/boardreadyops/issues/new");
    }
  });

  it("renders storage-neutral release lineage with explicit missing governance context", () => {
    const run = sampleRun();
    run.reviewId = "review-123";
    run.setupPreset = "production";
    run.setupPresetVersion = 3;
    run.setupRevision = 7;

    const markup = renderToStaticMarkup(createElement(AuditView, { run }));

    expect(markup).toContain("Release evidence graph");
    expect(markup).toContain("Backward context");
    expect(markup).toContain("Forward outcomes");
    expect(markup).toContain("Production Batch");
    expect(markup).toContain("Acme EMS · PILOT-42");
    expect(markup).toContain("production · v3 · revision 7");
    expect(markup).toContain("Approval evidence was not loaded for this investigation.");
    expect(markup).toContain("Waiver/decision history was not loaded for this investigation.");
    expect(markup).toContain("does not expand the operator audit export");
  });

  it("provides an explicit source-bound path from Run findings to a separately published Review", () => {
    const run = sampleRun();
    const markup = renderToStaticMarkup(createElement(SummaryView, { run }));
    expect(markup).toContain("Run → Triage → Review");
    expect(markup).toContain('href="/runs/run-accessible/findings"');
    expect(markup).toContain("0123456789abcdef0123456789abcdef01234567");
    expect(markup).toContain("git rev-parse HEAD");
    expect(markup).toContain("boardreadyops review publish . --repo oaslananka/boardreadyops --pr 221");
    expect(markup).toContain("creates a separate run/review record");
    expect(markup).not.toContain("Open review for this run");
    expect(markup).not.toContain("Approve review");
  });

  it("does not tell users to repair a completed passing run with no findings", () => {
    const run = sampleRun();
    run.findings = [];
    run.findingsPage = { page: 1, pageSize: 25, total: 0, totalPages: 1 };
    const markup = renderToStaticMarkup(createElement(SummaryView, { run }));
    expect(markup).toContain("This readiness run passed for the recorded commit");
    expect(markup).toContain("No source fix is required by this result");
    expect(markup).not.toContain("Fix the source locally");
    expect(markup).toContain("boardreadyops review publish");
    expect(markup).not.toContain("Manufacturing approved");
  });

  it("retains source-fix instructions for a failed readiness run", () => {
    const run = { ...sampleRun(), status: "failed", decision: "fail", investigationState: "failed" as const };
    const markup = renderToStaticMarkup(createElement(SummaryView, { run }));
    expect(markup).toContain("Fix the source locally");
    expect(markup).not.toContain("No source fix is required");
  });

  it("does not ask for repairs before a dispatched run has a result", () => {
    const run = { ...sampleRun(), status: "dispatched", decision: undefined, investigationState: "current" as const };
    const markup = renderToStaticMarkup(createElement(SummaryView, { run }));
    expect(markup).toContain("Check the readiness result and findings when this run finishes");
    expect(markup).not.toContain("Fix the source locally");
    expect(markup).not.toContain("No source fix is required");
  });
  it("links only an explicitly associated published review without suggesting re-publication", () => {
    const run = { ...sampleRun(), reviewId: "review-42" };
    const markup = renderToStaticMarkup(createElement(SummaryView, { run }));
    expect(markup).toContain('href="/reviews/review-42"');
    expect(markup).toContain("Open review for this run");
    expect(markup).not.toContain("boardreadyops review publish");
  });

  it("generates no command from untrusted repository identities or invalid PR numbers", () => {
    expect(reviewPublishCommand({ repository: "org/board", pullRequestNumber: undefined })).toBe(
      "boardreadyops review publish . --repo org/board",
    );
    expect(reviewPublishCommand({ repository: "org/board", pullRequestNumber: 42 })).toBe(
      "boardreadyops review publish . --repo org/board --pr 42",
    );
    expect(reviewPublishCommand({ repository: "org/board;echo unsafe", pullRequestNumber: 42 })).toBeUndefined();
    expect(reviewPublishCommand({ repository: "org/board\nunsafe", pullRequestNumber: 42 })).toBeUndefined();
    expect(reviewPublishCommand({ repository: "org/board", pullRequestNumber: -1 })).toBeUndefined();
    expect(reviewPublishCommand({ repository: "org/board", pullRequestNumber: 1.5 })).toBeUndefined();
    const markup = renderToStaticMarkup(
      createElement(SummaryView, { run: { ...sampleRun(), repository: "org/board;echo unsafe" } }),
    );
    expect(markup).toContain("Use");
    expect(markup).not.toContain("boardreadyops review publish . --repo org/board;");
  });

  it("renders release-linked production evidence without claiming causality", () => {
    const markup = renderToStaticMarkup(createElement(SummaryView, { run: sampleRun() }));

    expect(markup).toContain("Production outcomes");
    expect(markup).toContain("PILOT-42");
    expect(markup).toContain("98.75%");
    expect(markup).toContain("98.5%");
    expect(markup).toContain("3");
    expect(markup).toContain("2000");
    expect(markup).toContain("QFN_BRIDGE");
    expect(markup).toContain("pilot-outcomes.csv");
    expect(markup).toContain("Previous release fffffff");
    expect(markup).toContain('href="/runs/run-previous"');
    expect(markup).toContain("Yield change");
    expect(markup).toContain("+1.5 pp");
    expect(markup).toContain("correlation alone does not prove a release caused a manufacturing change");
  });

  it("weights visible batches only as a fixture fallback when no server aggregate is supplied", () => {
    const run = sampleRun();
    run.productionSummary = undefined;
    run.productionBatches = [
      ...run.productionBatches,
      {
        id: "batch-2",
        externalBatchId: "PILOT-43",
        manufacturer: "Acme EMS",
        manufacturedOn: "2026-07-29",
        quantity: 250,
        firstPassYieldBps: 9500,
        reworkCount: 4,
        scrapCount: 1,
        notes: undefined,
        correctiveAction: undefined,
        sourceKind: "csv",
        sourceName: "pilot-outcomes-2.csv",
        sourceSha256: "d".repeat(64),
        importedAt: "2026-07-30T00:04:00.000Z",
        defects: [{ category: "functional_test", code: "BOOT_FAIL", count: 1, notes: undefined }],
      },
    ];

    const markup = renderToStaticMarkup(createElement(SummaryView, { run }));

    expect(markup).toContain("97.81%");
    expect(markup).toContain("+0.81 pp");
    expect(markup).toContain("10 now · 18 previous");
    expect(markup).toContain("4 now · 9 previous");
  });

  it("explains when there is no earlier production-linked release to compare", () => {
    const run = sampleRun();
    run.productionBaseline = undefined;

    const markup = renderToStaticMarkup(createElement(SummaryView, { run }));

    expect(markup).toContain("No earlier production-linked release");
    expect(markup).not.toContain("Previous release fffffff");
  });

  it("links an unreviewed run to persistent review publishing guidance", () => {
    const run = sampleRun();
    const markup = renderToStaticMarkup(createElement(SummaryView, { run }));

    expect(markup).toContain("Run → Triage → Review");
    expect(markup).toContain('href="/reviews#publish-review"');
    expect(markup).toContain("Review publishing requirements");
  });

  it("links a reviewed run directly to its hardware review", () => {
    const run = sampleRun();
    run.reviewId = "review-123";
    const markup = renderToStaticMarkup(createElement(SummaryView, { run }));

    expect(markup).toContain('href="/reviews/review-123"');
    expect(markup).toContain("Open review for this run");
    expect(markup).not.toContain('href="/reviews#publish-review"');
  });

  it("renders a per-domain findings breakdown on the summary view, independent of the findings table", () => {
    const markup = viewMarkup("summary");
    expect(markup).toContain("Findings by domain");
    expect(markup).toContain("Sourcing / BOM");
    expect(markup).toContain("Electrical");
  });

  it("renders no domain breakdown section for a run with no recorded category data", () => {
    const run = sampleRun();
    run.categoryBreakdown = [];
    const markup = renderToStaticMarkup(createElement(SummaryView, { run }));
    expect(markup).not.toContain("Findings by domain");
  });

  it("preserves bounded evidence controls while changing presentation", () => {
    const findings = viewMarkup("findings");
    const artifacts = viewMarkup("artifacts");
    expect(findings).toContain('name="findingSearch"');
    expect(findings).toContain('name="findingSeverity"');
    expect(findings).toContain('name="findingGroup"');
    expect(artifacts).toContain('name="artifactSearch"');
    expect(artifacts).toContain("Download signed copy");
  });

  it("provides rule-aware, correctly scoped help without suggesting the same commit proves a source fix", () => {
    const markup = viewMarkup("findings");
    expect(markup).toContain("How to resolve");
    expect(markup).toContain("manufacturer part number");
    expect(markup).toContain("against the new commit");
    expect(markup).toContain("Request exception");
    expect(markup).not.toContain("Update the source design file");
    expect(markup).not.toContain("Rerun required to verify");
  });

  it("does not tell users to edit or commit CAD source when KiCad CLI was unavailable", () => {
    const run = sampleRun();
    run.findings = ["drc.kicad-cli-unavailable", "erc.kicad-cli-unavailable"].map((ruleId) => ({
      id: ruleId,
      ruleId,
      severity: "info" as const,
      message: "kicad-cli not available, skipped check.",
      path: ".",
      kind: "electrical",
      waivedAt: undefined,
    }));
    const markup = renderToStaticMarkup(createElement(FindingsView, { run, signedIn: true, searchParameters: {} }));
    expect(markup.match(/Restore the check/gu)).toHaveLength(2);
    expect(markup.match(/missing execution evidence/gu)).toHaveLength(2);
    expect(markup).toContain("require-kicad: true");
    expect(markup).toContain("same source commit");
    expect(markup).not.toContain("Commit the correction");
    expect(markup).not.toContain("correct the relevant board geometry");
  });

  it("renders a board-revision correction for changelog diagnostics when no PCB revision exists", () => {
    const run = sampleRun();
    run.findings = [
      {
        id: "missing-board-revision",
        ruleId: "release.changelog-present",
        severity: "medium",
        message: "CHANGELOG.md cannot be matched because no board revision is set.",
        path: ".",
        kind: "manifest",
        waivedAt: undefined,
      },
    ];
    const markup = renderToStaticMarkup(createElement(FindingsView, { run, signedIn: true, searchParameters: {} }));
    expect(markup).toContain("Set the PCB title-block revision first");
    expect(markup).toContain("CHANGELOG.md");
    expect(markup).toContain("Repository-level finding");
    expect(markup).not.toContain("Update the source design file");
  });

  it("distinguishes captured per-board BOMs from multi-board manufacturing release", () => {
    const run = sampleRun();
    run.boards.push({
      boardId: "board-sensor-2",
      displayName: "sensor",
      project: "hardware/sensor/sensor.kicad_pro",
      componentCount: 2,
      identifiedComponentCount: 1,
      unidentifiedComponentCount: 1,
      riskyLifecycleCount: 0,
      capturedAt: "2026-07-10T16:06:00.000Z",
    });
    const markup = renderToStaticMarkup(createElement(SummaryView, { run }));
    expect(markup).toContain("Board BOM evidence");
    expect(markup).toContain("Board record");
    expect(markup).toContain("board-sensor-2");
    expect(markup).toContain(
      'href="https://github.com/oaslananka/boardreadyops/blob/0123456789abcdef0123456789abcdef01234567/hardware/sensor/sensor.kicad_pro"',
    );
    expect(markup).toContain("not proof of shipment or fabrication approval");
    expect(markup).toContain("Review decisions are not automatically assigned per board");
    expect(markup).not.toContain("these boards shipped with");
  });

  it.each([false, true])(
    "explains an empty recorded board BOM without assuming absent source components (mixed=%s)",
    (mixed) => {
      const run = sampleRun();
      const firstBoard = run.boards[0];
      if (!firstBoard) throw new Error("sample board missing");
      const empty = {
        ...firstBoard,
        boardId: "empty-board",
        displayName: "empty snapshot",
        componentCount: 0,
        identifiedComponentCount: 0,
        unidentifiedComponentCount: 0,
        riskyLifecycleCount: 0,
      };
      run.boards = mixed ? [...run.boards, empty] : [empty];
      const markup = renderToStaticMarkup(createElement(SummaryView, { run }));
      const dom = new Window();
      dom.document.body.innerHTML = markup;
      const cards = [...dom.document.querySelectorAll("#boards li")];
      const card = cards.find((item) => item.textContent.includes("empty snapshot"));
      expect(card?.textContent).toContain("No components were captured for this board.");
      expect(card?.textContent).toContain("does not prove that the source board has no components or BOM");
      expect(card?.textContent).toContain("Check the recorded project and BOM extraction");
      expect(card?.querySelector('a[href="/runs/run-accessible/artifacts"]')).not.toBeNull();
      expect(markup).not.toContain("Add a BOM to each board");
      if (mixed) expect(cards[0]?.textContent).not.toContain("No components were captured for this board.");
      void dom.happyDOM.close();
    },
  );

  it("does not invent board identity or a source link without an actual BOM snapshot", () => {
    const run = sampleRun();
    run.boards = [];
    const markup = renderToStaticMarkup(createElement(SummaryView, { run }));
    expect(markup).toContain("No per-board BOM snapshots were captured");
    expect(markup).toContain("does not establish that the repository has no");
    expect(markup).toContain("The Review and visual evidence cannot substitute");
    expect(markup).toContain('href="/runs/run-accessible/artifacts"');
    expect(markup).toContain(
      'href="https://github.com/oaslananka/boardreadyops/tree/0123456789abcdef0123456789abcdef01234567"',
    );
    expect(markup).not.toContain("Board record:");
    run.boards = [
      {
        boardId: "not-safe-path",
        displayName: "unresolved",
        project: "../secrets/private.kicad_pro",
        componentCount: 0,
        identifiedComponentCount: 0,
        unidentifiedComponentCount: 0,
        riskyLifecycleCount: 0,
        capturedAt: "2026-07-10T16:05:00.000Z",
      },
    ];
    const unsafe = renderToStaticMarkup(createElement(SummaryView, { run }));
    expect(unsafe).not.toContain("View project at this exact commit");
  });

  it("renders stable investigation flow snapshots", () => {
    expect({
      summary: viewMarkup("summary"),
      attempts: viewMarkup("attempts"),
      findings: viewMarkup("findings"),
      artifacts: viewMarkup("artifacts"),
    }).toMatchSnapshot();
  });

  it.each([
    ["summary", "/runs/run-accessible"],
    ["attempts", "/runs/run-accessible/attempts"],
    ["findings", "/runs/run-accessible/findings"],
    ["artifacts", "/runs/run-accessible/artifacts"],
  ] as const)("has no WCAG A/AA axe violations in the %s flow", async (view, path) => {
    await expect(axeViolations(viewMarkup(view), path)).resolves.toEqual([]);
  });
});

describe("run overview direct manufacturing archive handoff", () => {
  const archiveUrl =
    "https://boardreadyops.example/api/v1/runs/run-accessible/artifacts/artifact-manufacturing/download?exp=1990000000&sig=example";

  function withManufacturingArchive(overrides: Partial<RunDetail["artifacts"][number]> = {}): RunDetail {
    const run = sampleRun();
    run.artifacts.push({
      id: "artifact-manufacturing",
      kind: "archive",
      name: "signed-manufacturing-export.tar.gz",
      sha256: "b".repeat(64),
      bytes: 9325,
      role: "manufacturing",
      contentType: "application/gzip",
      executionAttemptId: "attempt-123",
      uploadedAt: "2026-11-14T06:26:37.000Z",
      downloadUrl: archiveUrl,
      availability: "available",
      retention: "no-automatic-expiry",
      retentionUntil: undefined,
      ...overrides,
    });
    run.artifactsPage.total = run.artifacts.length;
    return run;
  }

  it("offers an optional local package preview only for source-bound manufacturing archives", () => {
    const matching = renderToStaticMarkup(
      createElement(ArtifactsView, { run: withManufacturingArchive(), searchParameters: {} }),
    );
    expect(matching).toContain("Preview verified BOM and fabrication files");
    expect(matching).toContain("The browser checks");
    expect(matching).toContain("Select the downloaded ZIP directly");
    expect(matching).toContain("Open the GitHub artifact ZIP");

    const expired = renderToStaticMarkup(
      createElement(ArtifactsView, {
        run: withManufacturingArchive({ availability: "expired", downloadUrl: undefined }),
        searchParameters: {},
      }),
    );
    expect(expired).toContain("already downloaded copy can still be checked");

    const unsupported = renderToStaticMarkup(
      createElement(ArtifactsView, {
        run: withManufacturingArchive({ role: "report" }),
        searchParameters: {},
      }),
    );
    expect(unsupported).not.toContain("Preview your downloaded BOM");
  });

  it("preserves accessible archive selection and source-bound evidence labels", async () => {
    const markup = renderToStaticMarkup(
      createElement(ArtifactsView, { run: withManufacturingArchive(), searchParameters: {} }),
    );
    await expect(axeViolations(markup, "/runs/run-accessible/artifacts")).resolves.toEqual([]);
    expect(markup).toContain("aria-describedby");
    expect(markup).toContain("Source-bound manufacturing package");
  });

  it("offers an immediately accessible existing signed download for a verified manufacturing archive", () => {
    const markup = renderToStaticMarkup(createElement(SummaryView, { run: withManufacturingArchive() }));
    expect(markup).toContain("Download signed manufacturing archive");
    expect(markup).toContain(`href="${archiveUrl.replaceAll("&", "&amp;")}"`);
    expect(markup).toContain("min-h-11");
    expect(markup).toContain("SHA-256");
    expect(markup).toContain("Download is not fabrication approval");
    expect(markup).toContain('href="/runs/run-accessible/artifacts"');
  });

  it("does not offer a download for an expired, temporary, or linkless manufacturing artifact", () => {
    const unavailable = [
      { availability: "expired" as const },
      { availability: "temporary" as const },
      { downloadUrl: undefined },
      { downloadUrl: "#" },
    ];
    for (const override of unavailable) {
      const markup = renderToStaticMarkup(createElement(SummaryView, { run: withManufacturingArchive(override) }));
      expect(markup).not.toContain("Download signed manufacturing archive");
      expect(markup).not.toContain(archiveUrl);
      expect(markup).toContain('href="/runs/run-accessible/artifacts"');
    }
  });

  it("keeps the direct archive handoff accessible to keyboard and assistive-technology users", async () => {
    const markup = renderToStaticMarkup(createElement(SummaryView, { run: withManufacturingArchive() }));
    expect(await axeViolations(markup, "/runs/run-accessible")).toEqual([]);
  });

  it("keeps the package one click away even when more than five other artifacts are recorded", () => {
    const run = withManufacturingArchive();
    const archive = run.artifacts.pop();
    const ordinary = run.artifacts[0];
    if (!archive || !ordinary) throw new Error("Expected manufacturing and report fixture artifacts");
    for (let index = 0; index < 6; index++) {
      run.artifacts.unshift({ ...ordinary, id: `report-${index}` });
    }
    run.artifacts.push(archive);
    run.artifactsPage.total = run.artifacts.length;
    const markup = renderToStaticMarkup(createElement(SummaryView, { run }));
    expect(markup).toContain("Download signed manufacturing archive");
    expect(markup).toContain(archiveUrl.replaceAll("&", "&amp;"));
  });

  it("does not mislabel unrelated available artifacts as signed manufacturing packages", () => {
    const run = sampleRun();
    const markup = renderToStaticMarkup(createElement(SummaryView, { run }));
    expect(markup).not.toContain("Download signed manufacturing archive");

    const wrongRole = withManufacturingArchive({ role: "evidence" });
    const wrongKind = withManufacturingArchive({ kind: "report" });
    for (const candidate of [wrongRole, wrongKind]) {
      const view = renderToStaticMarkup(createElement(SummaryView, { run: candidate }));
      expect(view).not.toContain("Download signed manufacturing archive");
    }
  });
});
