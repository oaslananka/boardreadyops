import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const workspace = {
  id: "ws_a",
  name: "Hardware Team",
  slug: "hardware",
  role: "member",
  planTier: "team",
  createdAt: "2026-09-01T00:00:00Z",
};
const otherWorkspace = { ...workspace, id: "ws_b", name: "Other Team" };

const loadWorkspaceProjects = vi.hoisted(() => vi.fn());
const loadViewerRepositoryResult = vi.hoisted(() => vi.fn());
vi.mock("../../../apps/web/lib/project-listing.js", () => ({ loadWorkspaceProjects }));
vi.mock("../../../apps/web/lib/repository-dashboard.js", () => ({
  loadViewerRepositoryResult,
  loadViewerDesignEvidence: vi.fn(),
}));
vi.mock("../../../apps/web/lib/viewer-authorization.js", () => ({
  viewerAuthorization: async () => ({ session: { login: "octocat", installationIds: [1] } }),
}));
vi.mock("../../../apps/web/components/projects/workspace-forms.js", () => ({
  CreateProjectForm: ({ initialRepository }: { initialRepository?: string }) =>
    createElement("span", null, initialRepository ?? "No repository selected"),
  CreateWorkspaceForm: () => null,
}));

const { default: ProjectsPage } = await import("../../../apps/web/app/projects/page.js");

describe("Projects navigation from a repository handoff", () => {
  beforeEach(() => {
    loadWorkspaceProjects.mockResolvedValue({
      state: "ok",
      workspaces: [workspace, otherWorkspace],
      selected: workspace,
      projects: [],
      impact: { workspace: { projects: 51, revisions: 0, deliveries: 0 }, byProject: {} },
      total: 51,
      page: 2,
      totalPages: 3,
    });
    loadViewerRepositoryResult.mockResolvedValue({
      state: "ok",
      groups: [{ repositories: [{ owner: "Owner", name: "Hardware", private: true }] }],
    });
  });

  async function render(repository?: string) {
    return renderToStaticMarkup(
      await ProjectsPage({
        searchParams: Promise.resolve({ workspace: "ws_a", page: "2", repository }),
      }),
    );
  }

  it("preserves the authorized repository and workspace on navigation from an empty page", async () => {
    const markup = await render("owner/hardware");
    expect(markup).toContain('href="/projects?workspace=ws_b&amp;repository=Owner%2FHardware"');
    expect(markup).toContain('href="/projects?workspace=ws_a&amp;repository=Owner%2FHardware&amp;page=3"');
    expect(markup).toContain(
      'href="/projects?workspace=ws_a&amp;repository=Owner%2FHardware">Return to your projects</a>',
    );
    expect(markup).toContain("Owner/Hardware");
    expect(markup).toContain("Add a project in Hardware Team");
  });

  it("explains when a requested repository is not available rather than silently creating an unlinked project", async () => {
    const markup = await render("unrelated/private-board");
    expect(markup).toContain("The requested repository is not available to link");
    expect(markup).toContain("No repository selected");
    expect(markup).not.toContain("unrelated/private-board");
    expect(markup).toContain('href="/projects?workspace=ws_b"');
  });

  it("keeps the workspace on empty-page recovery without a repository hint", async () => {
    const markup = await render();
    expect(markup).toContain('href="/projects?workspace=ws_a">Return to your projects</a>');
    expect(markup).not.toContain("The requested repository is not available to link");
  });
});
