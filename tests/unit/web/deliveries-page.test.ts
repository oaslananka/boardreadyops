/**
 * @vitest-environment happy-dom
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DeliverySignoffCard } from "../../../apps/web/components/delivery-signoff-card.js";

vi.mock("../../../apps/web/lib/viewer-authorization.js", () => ({
  viewerAuthorization: vi.fn(async () => ({ session: { login: "octocat", installationIds: [] } })),
}));

// The page reads the request origin so the copied guest link is a URL, not a bare path.
vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Map([["host", "boardreadyops.test"]])),
}));

vi.mock("../../../apps/web/components/deliveries/manufacturing-share-authorization-form.js", () => ({
  ManufacturingShareAuthorizationForm: () => null,
}));

// The server-page tests only need to know whether the action is offered. The
// separately tested client form uses useActionState and cannot render via static SSR.
vi.mock("../../../apps/web/components/deliveries/validated-revision-register-form.js", () => ({
  ValidatedRevisionRegisterForm: () => createElement("span", null, "Run-backed revision registration"),
}));
vi.mock("../../../apps/web/components/deliveries/delivery-create-form.js", () => ({
  DeliveryCreateForm: () => createElement("span", null, "Create guest link"),
}));

const loadViewerRuns = vi.hoisted(() => vi.fn(async () => ({ state: "ok" as const, runs: [], next: undefined })));
vi.mock("../../../apps/web/lib/run-listing.js", () => ({
  loadViewerRuns,
}));

const loadWorkspaceDeliveries = vi.hoisted(() => vi.fn());
vi.mock("../../../apps/web/lib/delivery-listing.js", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadWorkspaceDeliveries,
}));

const { default: DeliveriesListPage } = await import("../../../apps/web/app/deliveries/page.js");

describe("DeliverySignoffCard", () => {
  type TestElement = {
    textContent: string | null;
    getAttribute(name: string): string | null;
  };
  type TestContainer = {
    querySelector(selector: string): TestElement | null;
    remove(): void;
  };
  type TestRuntime = {
    document: { body: { append(child: unknown): void }; createElement(tag: string): unknown };
  };

  let container: TestContainer;
  let root: Root;
  const runtime = globalThis as unknown as TestRuntime & { IS_REACT_ACT_ENVIRONMENT?: boolean };

  beforeEach(() => {
    container = runtime.document.createElement("div") as TestContainer;
    runtime.document.body.append(container);
    root = createRoot(container as unknown as Parameters<typeof createRoot>[0]);
    runtime.IS_REACT_ACT_ENVIRONMENT = true;
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    delete runtime.IS_REACT_ACT_ENVIRONMENT;
  });

  it("renders cryptographic revision digest SHA-256 and readiness verdict", async () => {
    await act(async () => {
      root.render(
        createElement(DeliverySignoffCard, {
          revisionId: "rev_20260905_a1",
          bundleSha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
          readinessVerdict: "pass",
          readinessScore: 95,
          waiverCount: 1,
          signedArchiveUrl: "https://storage.boardreadyops.com/bundles/release-v2.zip",
          signedBy: "Jane Doe (Lead Hardware Engineer)",
          signedAt: "2026-09-05T01:00:00Z",
          expiresAt: "2026-10-05T01:00:00Z",
        }),
      );
    });

    const text = container.querySelector(".delivery-signoff-card")?.textContent;
    expect(text).toContain("rev_20260905_a1");
    expect(text).toContain("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(text).toContain("PASS");
    expect(text).toContain("1 active waiver");
    expect(text).toContain("Jane Doe (Lead Hardware Engineer)");
  });

  it("does not certify a delivery without review and sign-off evidence", async () => {
    await act(async () => {
      root.render(
        createElement(DeliverySignoffCard, {
          revisionId: "rev_unverified",
          signedArchiveUrl: "https://example.com/package.zip",
          expiresAt: "2026-10-05T01:00:00Z",
        }),
      );
    });
    const text = container.querySelector(".delivery-signoff-card")?.textContent;
    expect(text).toContain("UNVERIFIED");
    expect(text).toContain("Sign-off not recorded");
    expect(text).toContain("Waivers not evaluated");
    expect(text).not.toContain("Verified Manufacturing Package");
    expect(text).not.toContain("Engineering Auto-Verified");
    expect(text).not.toContain("Sealed Package");
  });

  it("does not treat a passed readiness result as an engineering signature or sealed package", async () => {
    await act(async () => {
      root.render(
        createElement(DeliverySignoffCard, {
          revisionId: "rev_pass_no_signoff",
          readinessVerdict: "pass",
          signedArchiveUrl: "/api/v2/deliveries/test-token/archive",
          expiresAt: "2026-12-05T01:00:00Z",
        }),
      );
    });

    const text = container.querySelector(".delivery-signoff-card")?.textContent;
    expect(text).toContain("Readiness result recorded");
    expect(text).toContain("PASS");
    expect(text).toContain("Sign-off not recorded");
    expect(text).not.toContain("Verified Manufacturing Package");
    expect(text).not.toContain("Engineering Auto-Verified");
    expect(text).not.toContain("Sealed Package");
  });

  it("does not claim that a first-party download is a ZIP regardless of its stored file format", async () => {
    await act(async () => {
      root.render(
        createElement(DeliverySignoffCard, {
          revisionId: "rev_archive",
          signedArchiveUrl: "/api/v2/deliveries/test-token/archive",
          expiresAt: "2026-12-05T01:00:00Z",
        }),
      );
    });

    const link = container.querySelector(".download-bundle-button");
    expect(link?.getAttribute("href")).toBe("/api/v2/deliveries/test-token/archive");
    expect(link?.textContent).toBe("Download package");
    expect(link?.getAttribute("download")).toBeDefined();
  });

  it("provides a sender-supplied package link without certifying its contents", async () => {
    await act(async () => {
      root.render(
        createElement(DeliverySignoffCard, {
          revisionId: "rev_20260905_a1",
          bundleSha256: "abc123sha256",
          signedArchiveUrl: "https://storage.boardreadyops.com/bundles/release-v2.zip",
          expiresAt: "2026-10-05T01:00:00Z",
        }),
      );
    });

    const downloadLink = container.querySelector(".download-bundle-button");
    expect(downloadLink).not.toBeNull();
    expect(downloadLink?.getAttribute("href")).toBe("https://storage.boardreadyops.com/bundles/release-v2.zip");
    expect(downloadLink?.getAttribute("download")).toBeDefined();
  });
});

/**
 * The page is an async server component now, so it is awaited rather than rendered synchronously.
 * What is worth asserting is the shape of each state: a guest link is a public URL, so "there are
 * none" and "you cannot see any" must never be the same screen.
 */
describe("DeliveriesListPage", () => {
  async function render(): Promise<string> {
    return renderToStaticMarkup(await DeliveriesListPage({ searchParams: Promise.resolve({}) }));
  }

  const workspace = {
    id: "ws_a",
    name: "Acme Hardware",
    slug: "acme",
    planTier: "team" as const,
    createdAt: "2026-09-01T00:00:00.000Z",
    role: "owner" as const,
  };

  it("directs an owner with no linked CAD project to repository linking, not a fake package", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      workspaces: [workspace],
      selected: workspace,
      projects: [],
      revisions: [],
      revisionCandidates: [],
      deliveries: [],
    });
    const markup = await render();
    expect(markup).toContain("Link a repository to a project");
    expect(markup).toContain('href="/projects?workspace=ws_a#add-project"');
    expect(markup).not.toContain("Check repository setup");
    expect(markup).not.toContain("Create guest link");
  });

  it("offers the correct project-link handoff for a signed archive from a different authorized repository", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      workspaces: [workspace],
      selected: workspace,
      projects: [{ id: "prj-1", githubRepoFullName: "owner/hardware" }],
      revisions: [],
      revisionCandidates: [],
      deliveries: [],
    });
    loadViewerRuns.mockResolvedValueOnce({
      state: "ok",
      runs: [
        { id: "run-1", repository: "owner/signed-board", decision: "pass", commitSha: "a".repeat(40) },
        { id: "run-2", repository: "OWNER/SIGNED-BOARD", decision: "pass", commitSha: "b".repeat(40) },
      ],
      next: undefined,
    });
    const markup = await render();
    expect(markup).toContain("Signed Run archives are not linked to this workspace");
    expect(markup).toContain("owner/signed-board");
    expect(markup).toContain('href="/projects?workspace=ws_a&amp;repository=owner%2Fsigned-board#add-project"');
    expect(markup.match(/Link owner\/signed-board to a project/gu)).toHaveLength(1);
    expect(markup).toContain("still requires verified, persistent manufacturing evidence");
    expect(markup).not.toContain("Register an eligible Run");
  });

  it("never offers repository-link edits to viewers or for an already-linked signed Run", async () => {
    const archive = {
      state: "ok",
      runs: [{ id: "run-1", repository: "owner/signed-board", decision: "pass", commitSha: "a".repeat(40) }],
      next: undefined,
    };
    loadWorkspaceDeliveries.mockResolvedValueOnce({
      state: "ok",
      workspaces: [{ ...workspace, role: "viewer" }],
      selected: { ...workspace, role: "viewer" },
      projects: [{ id: "prj-1", githubRepoFullName: "owner/hardware" }],
      revisions: [],
      revisionCandidates: [],
      deliveries: [],
    });
    loadViewerRuns.mockResolvedValueOnce(archive);
    expect(await render()).not.toContain("Link owner/signed-board to a project");

    loadWorkspaceDeliveries.mockResolvedValueOnce({
      state: "ok",
      workspaces: [workspace],
      selected: workspace,
      projects: [{ id: "prj-1", githubRepoFullName: "OWNER/SIGNED-BOARD" }],
      revisions: [],
      revisionCandidates: [],
      deliveries: [],
    });
    loadViewerRuns.mockResolvedValueOnce(archive);
    expect(await render()).not.toContain("Signed Run archives are not linked to this workspace");
  });

  it("directs an already linked owner to setup and persistent storage, never repeats the link step", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      workspaces: [workspace],
      selected: workspace,
      projects: [{ id: "prj-1", githubRepoFullName: "owner/board" }],
      revisions: [],
      revisionCandidates: [],
      deliveries: [],
    });
    const markup = await render();
    expect(markup).toContain("Check repository setup");
    expect(markup).toContain('href="/setup?repository=owner%2Fboard"');
    expect(markup).toContain("no currently stored, signed manufacturing archive is eligible yet");
    expect(markup).toContain("Temporary GitHub Actions artifacts remain inspect-only");
    expect(markup).not.toContain("Link a repository to a project");
    expect(markup).not.toContain("Create guest link");
  });

  it("keeps a linked workspace viewer read-only with a truthful next step", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      workspaces: [{ ...workspace, role: "viewer" }],
      selected: { ...workspace, role: "viewer" },
      projects: [{ id: "prj-1", githubRepoFullName: "owner/board" }],
      revisions: [],
      revisionCandidates: [],
      deliveries: [],
    });
    const markup = await render();
    expect(markup).toContain("View repository setup");
    expect(markup).toContain("Ask a workspace owner to check repository setup");
    expect(markup).not.toContain("Check repository setup");
    expect(markup).not.toContain("Create guest link");
  });

  it.each([
    { projects: [], label: "no linked project" },
    { projects: [{ id: "prj-other", githubRepoFullName: "owner/other" }], label: "another linked project" },
  ])("keeps the empty revision linking action on the requested board ($label)", async ({ projects }) => {
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      workspaces: [workspace],
      selected: workspace,
      projects,
      revisions: [],
      revisionCandidates: [],
      deliveries: [],
    });
    loadViewerRuns.mockResolvedValueOnce({ state: "ok", runs: [], next: undefined });
    const markup = renderToStaticMarkup(
      await DeliveriesListPage({ searchParams: Promise.resolve({ repository: "OWNER/HARDWARE" }) }),
    );
    expect(markup).toContain('href="/projects?workspace=ws_a&amp;repository=owner%2Fhardware#add-project"');
    expect(markup).toContain("Link the requested repository to a project");
    expect(markup).not.toContain('href="/setup?repository=owner%2Fother"');
    expect(markup).not.toContain("A project is already linked to a GitHub repository, but");
  });

  it("opens setup for the requested linked board even when multiple repositories are linked", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      workspaces: [workspace],
      selected: workspace,
      projects: [
        { id: "prj-1", githubRepoFullName: "OWNER/HARDWARE" },
        { id: "prj-2", githubRepoFullName: "owner/other" },
      ],
      revisions: [],
      revisionCandidates: [],
      deliveries: [],
    });
    loadViewerRuns.mockResolvedValueOnce({ state: "ok", runs: [], next: undefined });
    const markup = renderToStaticMarkup(
      await DeliveriesListPage({ searchParams: Promise.resolve({ repository: "owner/hardware" }) }),
    );
    expect(markup).toContain('href="/setup?repository=owner%2Fhardware"');
    expect(markup).toContain("The requested repository is linked to a project");
    expect(markup).not.toContain("Link the requested repository to a project");
  });

  it("offers a read-only viewer the requested board's Reviews instead of another board's Setup", async () => {
    const viewerWorkspace = { ...workspace, role: "viewer" };
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      workspaces: [viewerWorkspace],
      selected: viewerWorkspace,
      projects: [{ id: "prj-other", githubRepoFullName: "owner/other" }],
      revisions: [],
      revisionCandidates: [],
      deliveries: [],
    });
    loadViewerRuns.mockResolvedValueOnce({ state: "ok", runs: [], next: undefined });
    const markup = renderToStaticMarkup(
      await DeliveriesListPage({ searchParams: Promise.resolve({ repository: "owner/hardware" }) }),
    );
    expect(markup).toContain('href="/reviews?repository=owner%2Fhardware">Review boards</a>');
    expect(markup).toContain('href="/runs?repository=owner%2Fhardware">Inspect runs</a>');
    expect(markup).toContain("The requested repository is not linked to a project");
    expect(markup).not.toContain('href="/setup?repository=owner%2Fother"');
    expect(markup).not.toContain("Link the requested repository to a project");
  });

  it("keeps linked-board setup read-only for a viewer in a multi-repository workspace", async () => {
    const viewerWorkspace = { ...workspace, role: "viewer" };
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      workspaces: [viewerWorkspace],
      selected: viewerWorkspace,
      projects: [
        { id: "prj-1", githubRepoFullName: "OWNER/HARDWARE" },
        { id: "prj-2", githubRepoFullName: "owner/other" },
      ],
      revisions: [],
      revisionCandidates: [],
      deliveries: [],
    });
    loadViewerRuns.mockResolvedValueOnce({ state: "ok", runs: [], next: undefined });
    const markup = renderToStaticMarkup(
      await DeliveriesListPage({ searchParams: Promise.resolve({ repository: "owner/hardware" }) }),
    );
    expect(markup).toContain('href="/setup?repository=owner%2Fhardware"');
    expect(markup).toContain("View repository setup");
    expect(markup).toContain("Ask a workspace owner to check repository setup");
    expect(markup).not.toContain("Link the requested repository to a project");
  });

  it("keeps workspace-wide registration available when a different repository has an eligible candidate", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      workspaces: [workspace],
      selected: workspace,
      projects: [{ id: "prj-other", githubRepoFullName: "owner/other" }],
      revisions: [],
      revisionCandidates: [{ projectId: "prj-other", runId: "run-other", artifactId: "archive-other" }],
      deliveries: [],
    });
    loadViewerRuns.mockResolvedValueOnce({ state: "ok", runs: [], next: undefined });
    const markup = renderToStaticMarkup(
      await DeliveriesListPage({ searchParams: Promise.resolve({ repository: "owner/hardware" }) }),
    );
    expect(markup).toContain("A run-backed archive candidate is available in this workspace");
    expect(markup).toContain('href="#register-run-backed-revision"');
    expect(markup).toContain("Package revisions and guest links below belong to the selected workspace");
    expect(markup).not.toContain("The requested repository is linked to a project");
  });

  it("passes an authorized repository filter into the signed Run query instead of showing unrelated archives", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      projects: [],
      workspaces: [workspace],
      selected: workspace,
      revisionCandidates: [],
      revisions: [],
      deliveries: [],
    });
    loadViewerRuns.mockClear();
    loadViewerRuns.mockResolvedValueOnce({
      state: "ok",
      runs: [
        {
          id: "run-selected",
          repositoryId: "repo-selected",
          repository: "owner/hardware",
          status: "completed",
          decision: "pass",
          commitSha: "a".repeat(40),
          ref: "refs/heads/main",
          startedAt: "2026-11-17T08:00:00.000Z",
        },
      ],
      next: undefined,
    });
    const markup = renderToStaticMarkup(
      await DeliveriesListPage({ searchParams: Promise.resolve({ repository: "OWNER/HARDWARE" }) }),
    );
    expect(loadViewerRuns).toHaveBeenCalledWith(
      expect.anything(),
      { limit: 3, signedManufacturingOnly: true, repository: "owner/hardware" },
      process.env,
    );
    expect(markup).toContain("Signed Run archives for owner/hardware");
    expect(markup).toContain('href="/runs/run-selected/artifacts"');
    expect(markup).toContain("Package revisions and guest links below belong to the selected workspace");
    expect(markup).toContain('href="/deliveries"');
  });

  it.each([
    { repository: "OWNER/HARDWARE", scope: "owner%2Fhardware", valid: true },
    { repository: "../../other", scope: "invalid", valid: false },
    { repository: "", scope: "invalid", valid: false },
  ])(
    "keeps the repository evidence scope across workspace and page navigation ($repository)",
    async ({ repository, scope, valid }) => {
      const otherWorkspace = { ...workspace, id: "ws_b", name: "Other Hardware" };
      loadWorkspaceDeliveries.mockResolvedValue({
        state: "ok",
        projects: [],
        workspaces: [workspace, otherWorkspace],
        selected: workspace,
        revisionCandidates: [],
        revisions: [],
        deliveries: [],
        page: 2,
        totalPages: 3,
      });
      loadViewerRuns.mockClear();
      loadViewerRuns.mockResolvedValue({ state: "ok", runs: [], next: undefined });
      const markup = renderToStaticMarkup(
        await DeliveriesListPage({ searchParams: Promise.resolve({ repository, workspace: "ws_a", page: "2" }) }),
      );
      if (valid) {
        expect(loadViewerRuns).toHaveBeenCalledWith(
          expect.anything(),
          { limit: 3, signedManufacturingOnly: true, repository: "owner/hardware" },
          process.env,
        );
      } else {
        expect(loadViewerRuns).not.toHaveBeenCalled();
        expect(markup).toContain("Invalid repository filter");
      }
      expect(markup).toContain(`href="/deliveries?workspace=ws_b&amp;repository=${scope}"`);
      expect(markup).toContain(`href="/deliveries?workspace=ws_a&amp;repository=${scope}&amp;page=3"`);
      expect(markup).toContain('href="/deliveries"');
    },
  );

  it("keeps intentionally unfiltered navigation unfiltered across workspaces", async () => {
    const otherWorkspace = { ...workspace, id: "ws_b", name: "Other Hardware" };
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      projects: [],
      workspaces: [workspace, otherWorkspace],
      selected: workspace,
      revisionCandidates: [],
      revisions: [],
      deliveries: [],
      page: 2,
      totalPages: 3,
    });
    loadViewerRuns.mockClear();
    loadViewerRuns.mockResolvedValueOnce({ state: "ok", runs: [], next: undefined });
    const markup = renderToStaticMarkup(
      await DeliveriesListPage({ searchParams: Promise.resolve({ workspace: "ws_a", page: "2" }) }),
    );
    expect(loadViewerRuns).toHaveBeenCalledWith(
      expect.anything(),
      { limit: 3, signedManufacturingOnly: true },
      process.env,
    );
    expect(markup).toContain('href="/deliveries?workspace=ws_b"');
    expect(markup).toContain('href="/deliveries?workspace=ws_a&amp;page=3"');
  });

  it("shows a useful repository-scoped empty state without implying the board is manufacturing-ready", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      projects: [],
      workspaces: [workspace],
      selected: workspace,
      revisionCandidates: [],
      revisions: [],
      deliveries: [],
    });
    loadViewerRuns.mockClear();
    loadViewerRuns.mockResolvedValueOnce({ state: "ok", runs: [], next: undefined });
    const markup = renderToStaticMarkup(
      await DeliveriesListPage({ searchParams: Promise.resolve({ repository: "owner/hardware" }) }),
    );
    expect(markup).toContain("No signed manufacturing archive for owner/hardware");
    expect(markup).toContain('href="/runs?repository=owner%2Fhardware">Browse repository runs</a>');
    expect(markup).toContain('href="/runs?repository=owner%2Fhardware">Inspect runs</a>');
    expect(markup).toContain('href="/reviews?repository=owner%2Fhardware"');
    expect(markup).toContain("not evidence that the board is ready for fabrication");
    expect(markup).not.toContain("No signed manufacturing archives for all repositories");
  });

  it("rejects malformed repository scope instead of silently returning unfiltered evidence", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      projects: [],
      workspaces: [workspace],
      selected: workspace,
      revisionCandidates: [],
      revisions: [],
      deliveries: [],
    });
    loadViewerRuns.mockClear();
    const markup = renderToStaticMarkup(
      await DeliveriesListPage({ searchParams: Promise.resolve({ repository: "../../other" }) }),
    );
    expect(loadViewerRuns).not.toHaveBeenCalled();
    expect(markup).toContain("Invalid repository filter");
    expect(markup).not.toContain("Signed Run archives ? not deliveries");
  });

  it("lists a live link with what it points at", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      projects: [],
      workspaces: [workspace],
      selected: workspace,
      authorizedRevisionIds: ["rev_a"],
      revisionCandidates: [],
      revisions: [{ id: "rev_a", projectName: "Gateway board", revisionLabel: "rev C" }],
      deliveries: [
        {
          id: "del_a",
          revisionId: "rev_a",
          revisionLabel: "rev C",
          projectId: "prj_a",
          projectName: "Gateway board",
          expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
          signedArchiveUrl: "https://storage.example.com/gateway.zip",
          recipientNotes: "Panelised, 2oz copper",
          createdAt: "2026-09-07T00:00:00.000Z",
        },
      ],
    });

    const markup = await render();
    expect(markup).toContain("Release Deliveries");
    expect(markup).toContain("gateway.zip");
    expect(markup).toContain("Panelised, 2oz copper");
    expect(markup).toContain("Live");
  });

  it("labels the guest-link list rather than displaying only the workspace name as a heading", async () => {
    const namedWorkspace = { ...workspace, name: "test" };
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      projects: [],
      workspaces: [namedWorkspace],
      selected: namedWorkspace,
      revisionCandidates: [],
      revisions: [],
      deliveries: [],
    });

    const markup = await render();
    expect(markup).toContain(">Guest links</");
    expect(markup).toContain("Shared from workspace test");
    expect(markup).toContain("No guest links yet");
  });

  it("does not show an unexpired delivery as Live after sharing authorization is revoked", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      projects: [],
      workspaces: [workspace],
      selected: workspace,
      authorizedRevisionIds: [],
      revisionCandidates: [],
      revisions: [],
      deliveries: [
        {
          id: "del_revoked",
          revisionId: "rev_revoked",
          revisionLabel: "rev D",
          projectId: "prj_revoked",
          projectName: "Gateway board",
          expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
          createdAt: "2026-10-20T00:00:00.000Z",
        },
      ],
    });
    const markup = await render();
    expect(markup).toContain("Sharing not authorized");
    expect(markup).not.toContain(">Live<");
  });

  it("renders first-party artifact status for deliveries without a legacy external URL", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      projects: [],
      workspaces: [workspace],
      selected: workspace,
      revisionCandidates: [],
      revisions: [],
      deliveries: [
        {
          id: "del_first_party",
          revisionId: "rev_ready",
          revisionLabel: "rev C",
          projectId: "prj_ready",
          projectName: "Gateway board",
          expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
          createdAt: "2026-09-07T00:00:00.000Z",
        },
      ],
    });
    const markup = await render();
    expect(markup).toContain("First-party artifact");
    expect(markup).not.toContain("https://storage.example.com");
  });

  it("marks a link whose window has closed rather than showing it as live", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      projects: [],
      workspaces: [workspace],
      selected: workspace,
      revisionCandidates: [],
      revisions: [],
      deliveries: [
        {
          id: "del_old",
          revisionId: "rev_a",
          revisionLabel: "rev C",
          projectId: "prj_a",
          projectName: "Gateway board",
          expiresAt: new Date(Date.now() - 86_400_000).toISOString(),
          signedArchiveUrl: "https://storage.example.com/old.zip",
          createdAt: "2026-09-01T00:00:00.000Z",
        },
      ],
    });

    const markup = await render();
    expect(markup).toContain("Expired");
  });

  it("says why there is nothing to share instead of offering an empty picker", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      projects: [],
      workspaces: [workspace],
      selected: workspace,
      revisionCandidates: [],
      revisions: [],
      deliveries: [],
    });

    const markup = await render();
    expect(markup).toContain("No run-backed revisions to share yet");
    expect(markup).toContain("No manufacturing package revision is registered in this workspace");
    expect(markup).toContain('href="/reviews"');
    expect(markup).not.toContain("Register an eligible Run");
    expect(markup).toContain('href="/runs"');
    expect(markup).toContain("Inspect runs");
    expect(markup).toContain("A passing readiness run or runner-generated draft archive cannot be shared directly.");
    expect(markup).toContain("an accepted runner result and a stored archive");
    expect(markup).not.toContain(
      "Run BoardReadyOps on a connected GitHub project until it completes with a passing manufacturing archive",
    );
    // The form would be a control that cannot succeed, so it is absent rather than disabled.
    expect(markup).not.toContain("Create guest link");
  });

  it("links an eligible run candidate to registration without implying fabrication approval", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      projects: [],
      workspaces: [workspace],
      selected: workspace,
      revisionCandidates: [{ runId: "run_a", artifactId: "artifact_a" }],
      revisions: [],
      deliveries: [],
    });
    const markup = await render();
    expect(markup).toContain('href="#register-run-backed-revision"');
    expect(markup).toContain('id="register-run-backed-revision"');
    expect(markup).toContain("Register an eligible Run");
    expect(markup).toContain("this does not approve fabrication");
    expect(markup).not.toContain("Create guest link");
  });
  it("links an editor with a validated revision to the authorized share form", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      projects: [],
      workspaces: [workspace],
      selected: workspace,
      revisionCandidates: [],
      revisions: [
        {
          id: "rev_ready",
          projectName: "Gateway board",
          revisionLabel: "rev C",
          sourceKind: "github_commit",
          bundleSha256: "a".repeat(64),
          validationRunId: "run_good",
          validationArtifactId: "artifact_good",
          sourceBinding: "source-bound-verified",
        },
      ],
      deliveries: [],
      authorizedRevisionIds: ["rev_ready"],
    });

    const markup = await render();
    expect(markup).toContain('href="#share-package"');
    expect(markup).toContain('id="share-package"');
    expect(markup).toContain("Create a guest link");
  });

  it("does not imply independent source attestation from runner-backed archive metadata", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      projects: [],
      workspaces: [workspace],
      selected: workspace,
      revisionCandidates: [],
      revisions: [
        {
          id: "rev_runner",
          projectName: "Gateway board",
          revisionLabel: "rev C",
          sourceKind: "github_commit",
          bundleSha256: "b".repeat(64),
          validationRunId: "run_accepted",
          validationArtifactId: "archive_persisted",
        },
      ],
      authorizedRevisionIds: [],
      deliveries: [],
    });

    const markup = await render();
    expect(markup).toContain("Not delivery-eligible");
    expect(markup).toContain("do not independently attest source-to-export provenance");
    expect(markup).not.toContain(">Validated</");
    expect(markup).not.toContain("independently validated manufacturing archive");
    expect(markup).not.toContain("Explicit permission to share");
  });

  it("explains the Community plan limit instead of showing a guest link form that the server rejects", async () => {
    const communityWorkspace = { ...workspace, planTier: "community" as const };
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      projects: [],
      workspaces: [communityWorkspace],
      selected: communityWorkspace,
      revisionCandidates: [],
      revisions: [
        {
          id: "rev_a",
          projectName: "Gateway board",
          revisionLabel: "rev C",
          validationRunId: "run_a",
          validationArtifactId: "artifact_a",
          sourceKind: "github_commit",
          bundleSha256: "a".repeat(64),
          sourceBinding: "source-bound-verified",
        },
      ],
      deliveries: [],
      authorizedRevisionIds: ["rev_a"],
    });

    const markup = await render();
    expect(markup).toContain("Guest links require Team or higher");
    expect(markup).toContain("No guest links yet");
    expect(markup).not.toContain("Create guest link");

    vi.stubEnv("BILLING_MODE", "beta_free");
    try {
      const freeBetaMarkup = await render();
      expect(freeBetaMarkup).toContain("Guest links are unavailable during free beta");
      expect(freeBetaMarkup).toContain("Review signed Run archives");
      expect(freeBetaMarkup).toContain('href="/runs"');
      expect(freeBetaMarkup).not.toContain("Guest links require Team or higher");
      expect(freeBetaMarkup).not.toContain("Create guest link");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it.each(["team", "business", "pilot"] as const)(
    "still offers the validated guest link form on the %s plan",
    async (planTier) => {
      const paidWorkspace = { ...workspace, planTier };
      loadWorkspaceDeliveries.mockResolvedValue({
        state: "ok",
        projects: [],
        workspaces: [paidWorkspace],
        selected: paidWorkspace,
        revisionCandidates: [],
        revisions: [
          {
            id: "rev_a",
            projectName: "Gateway board",
            revisionLabel: "rev C",
            validationRunId: "run_a",
            validationArtifactId: "artifact_a",
            sourceKind: "github_commit",
            bundleSha256: "a".repeat(64),
            sourceBinding: "source-bound-verified",
          },
        ],
        deliveries: [],
        authorizedRevisionIds: ["rev_a"],
      });

      const markup = await render();
      expect(markup).toContain("Create guest link");
      expect(markup).not.toContain("Guest links require Team or higher");
    },
  );

  it("offers no create form to a viewer, who is refused server-side anyway", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      projects: [],
      workspaces: [{ ...workspace, role: "viewer" as const }],
      selected: { ...workspace, role: "viewer" as const },
      revisionCandidates: [],
      revisions: [{ id: "rev_a", projectName: "Gateway board", revisionLabel: "rev C" }],
      deliveries: [],
    });

    const markup = await render();
    expect(markup).not.toContain("Share a package");
    expect(markup).not.toContain('href="#share-package"');
  });

  it("distinguishes signed out from empty", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({ state: "signed-out" });
    const markup = await render();

    expect(markup).toContain("Sign in to see your delivery links");
    expect(markup).not.toContain("No guest links yet");
  });

  it("offers a review path and an optional workspace path without inventing a delivery", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({ state: "no-workspaces" });
    const markup = await render();

    expect(markup).toContain("Review your boards");
    expect(markup).toContain("Prepare a manufacturing delivery");
    expect(markup).toContain("A Review is not a");
    expect(markup).toContain("accepted passing runner result");
    expect(markup).toContain("Creating a workspace or running readiness checks does not approve fabrication");
    expect(markup).toContain('href="/reviews"');
    expect(markup).toContain('href="/runs"');
    expect(markup).toContain('href="/projects"');
    expect(markup).not.toContain("Create guest link");
    expect(markup).not.toContain("Create a workspace first");
    expect(markup).not.toContain("Sign in with GitHub");
  });

  it.each(["OWNER/Hardware", "../../other", ""])(
    "preserves scoped first-use evidence navigation without a workspace (%s)",
    async (repository) => {
      loadWorkspaceDeliveries.mockResolvedValue({ state: "no-workspaces" });
      loadViewerRuns.mockClear();
      loadViewerRuns.mockResolvedValue({ state: "ok", runs: [], next: undefined });
      const markup = renderToStaticMarkup(await DeliveriesListPage({ searchParams: Promise.resolve({ repository }) }));
      const main = markup.match(/<main\b[\s\S]*?<\/main>/u)?.[0] ?? "";
      const scope = repository === "OWNER/Hardware" ? "owner%2Fhardware" : "invalid";
      expect(main).toContain(`href="/reviews?repository=${scope}">Open Reviews</a>`);
      expect(main).toContain(`href="/runs?repository=${scope}">Browse runs</a>`);
      expect(main).not.toContain('href="/reviews"');
      expect(main).not.toContain('href="/runs"');
      expect(main).toContain("A Review is not a signed");
      expect(main).not.toContain("Create guest link");
      expect(main).not.toContain("../../other");
      if (scope === "invalid") expect(loadViewerRuns).not.toHaveBeenCalled();
    },
  );

  it("keeps the free-beta evidence fallback in the requested repository", async () => {
    const community = { ...workspace, planTier: "community" };
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      projects: [],
      workspaces: [community],
      selected: community,
      revisionCandidates: [],
      revisions: [],
      deliveries: [],
    });
    vi.stubEnv("BILLING_MODE", "beta_free");
    try {
      const markup = renderToStaticMarkup(
        await DeliveriesListPage({ searchParams: Promise.resolve({ repository: "OWNER/Hardware" }) }),
      );
      expect(markup).toContain("Guest links are unavailable during free beta");
      expect(markup).toContain('href="/runs?repository=owner%2Fhardware">Review signed Run archives</a>');
      expect(markup).not.toContain("Create guest link");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("says the deployment has no database rather than implying nothing was shared", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({ state: "not-configured" });
    const markup = await render();

    expect(markup).toContain("Deliveries are not configured");
  });
  it("reveals an authorized signed Run archive without implying delivery eligibility or guest sharing", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      projects: [],
      workspaces: [workspace],
      selected: workspace,
      revisions: [],
      revisionCandidates: [],
      deliveries: [],
    });
    loadViewerRuns.mockResolvedValueOnce({
      state: "ok",
      runs: [
        {
          id: "signed-run-123",
          repositoryId: "repo-other",
          repository: "other-owner/verified-board",
          status: "completed",
          decision: "pass",
          commitSha: "a".repeat(40),
          ref: "refs/heads/main",
          pullRequestNumber: 17,
          startedAt: "2026-11-15T10:00:00.000Z",
        },
      ],
      next: undefined,
    });

    const markup = await render();
    expect(markup).toContain("Signed Run archives — not deliveries");
    expect(markup).toContain("other-owner/verified-board");
    expect(markup).toContain('href="/runs/signed-run-123/artifacts"');
    expect(markup).toContain('href="/runs/signed-run-123/design"');
    expect(markup).toContain('href="/reviews?repository=other-owner%2Fverified-board"');
    expect(markup).toContain("Inspect BOM and Gerber files");
    expect(markup).toContain("No package revisions yet");
    expect(markup).toContain("No guest links yet");
    expect(markup).not.toContain("Ready for fabrication");
    expect(loadViewerRuns).toHaveBeenCalledWith(
      expect.objectContaining({ login: "octocat" }),
      { limit: 3, signedManufacturingOnly: true },
      expect.anything(),
    );
  });

  it("does not invent a signed archive or a cross-tenant delivery when grants cannot be verified", async () => {
    loadWorkspaceDeliveries.mockResolvedValue({
      state: "ok",
      projects: [],
      workspaces: [workspace],
      selected: workspace,
      revisions: [],
      revisionCandidates: [],
      deliveries: [],
    });
    loadViewerRuns.mockResolvedValueOnce({ state: "access-unavailable" });
    const markup = await render();
    expect(markup).not.toContain("Signed Run archives — not deliveries");
    expect(markup).not.toContain("Inspect BOM and Gerber files");
    expect(markup).toContain("No package revisions yet");
  });

  it("does not query signed Runs when the viewer is signed out or deliveries are not configured", async () => {
    loadViewerRuns.mockClear();
    loadWorkspaceDeliveries.mockResolvedValueOnce({ state: "signed-out" });
    expect(await render()).toContain("Sign in to see your delivery links");
    loadWorkspaceDeliveries.mockResolvedValueOnce({ state: "not-configured" });
    expect(await render()).toContain("Deliveries are not configured");
    expect(loadViewerRuns).not.toHaveBeenCalled();
  });
  it("lets a repository user discover signed Runs before creating any CAD workspace", async () => {
    loadWorkspaceDeliveries.mockResolvedValueOnce({ state: "no-workspaces" });
    loadViewerRuns.mockResolvedValueOnce({
      state: "ok",
      runs: [
        {
          id: "signed-run-first-use",
          repositoryId: "repo-first-use",
          repository: "first-owner/first-board",
          status: "completed",
          decision: "pass",
          commitSha: "d".repeat(40),
          ref: "refs/heads/main",
          pullRequestNumber: 7,
          startedAt: "2026-11-15T10:00:00.000Z",
        },
      ],
      next: undefined,
    });
    const markup = await render();
    expect(markup).toContain("Signed Run archives — not deliveries");
    expect(markup).toContain('href="/runs/signed-run-first-use/artifacts"');
    expect(markup).toContain("Prepare a manufacturing delivery");
    expect(markup).not.toContain("Create guest link");
  });
});
