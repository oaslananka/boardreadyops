import { afterEach, describe, expect, it, vi } from "vitest";
import { resetOperatorRateLimitForTests } from "../../../apps/web/lib/operator-rate-limit.js";
import {
  handleRepositorySetupCreatePrForActor,
  handleRepositorySetupGet,
  handleRepositorySetupPost,
  handleRepositorySetupProbeForActor,
  type RepositorySetupRouteDependencies,
} from "../../../apps/web/lib/repository-setup-routes.js";
import { SetupFileConflictError } from "../../../packages/cloud-core/src/github-mutation-service.js";
import { currentWorkflowVersion } from "../../../packages/cloud-core/src/repository-setup.js";
import type { RepositorySetupStore } from "../../../packages/db/src/repository-setup-store.js";

const token = "operator-token-".padEnd(48, "x");
const installationId = "installation-1";
const repositoryId = "repository-1";
const executor = { query: vi.fn() };
const current = {
  id: "11111111-1111-4111-8111-111111111111",
  installationId,
  repositoryId,
  revision: 1,
  preset: "production" as const,
  presetVersion: 1,
  source: "operator" as const,
  actorId: "operator.primary",
  requestId: "select-1",
  workflowPath: "readiness-runner.yml" as const,
  workflowStatus: "unknown" as const,
  configStatus: "unknown" as const,
  diagnostics: [],
  createdAt: "2026-07-30T06:00:00.000Z",
};
const context = {
  installationId,
  githubInstallationId: 123,
  repositoryId,
  githubRepositoryId: 456,
  owner: "octo",
  name: "board",
  private: true,
  defaultBranch: "main",
  current,
};

afterEach(() => {
  resetOperatorRateLimitForTests();
});

function store(overrides: Partial<RepositorySetupStore> = {}): RepositorySetupStore {
  return {
    getContext: vi.fn(async () => context),
    listRevisions: vi.fn(async () => [current]),
    applyRevision: vi.fn<RepositorySetupStore["applyRevision"]>(async () => ({
      outcome: "applied",
      revisionId: current.id,
      revision: 1,
    })),
    createProbe: vi.fn<RepositorySetupStore["createProbe"]>(async () => ({
      outcome: "created",
      probeId: "22222222-2222-4222-8222-222222222222",
      setupRevisionId: current.id,
    })),
    getProbe: vi.fn(async () => undefined),
    markProbeDispatched: vi.fn(async () => "applied"),
    failProbe: vi.fn(async () => "applied"),
    completeProbe: vi.fn(async () => ({ outcome: "completed" })),
    ...overrides,
  };
}

function dependencies(
  setupStore = store(),
  githubOverrides: Record<string, unknown> = {},
  environmentOverrides: Readonly<Record<string, string | undefined>> = {},
): RepositorySetupRouteDependencies {
  return {
    environment: {
      BOARDREADYOPS_OPERATOR_API_TOKEN: token,
      BOARDREADYOPS_OPERATOR_ACTOR_ID: "operator.primary",
      DATABASE_URL: "postgresql://example.invalid/database",
      ...environmentOverrides,
    },
    queryExecutor: vi.fn(() => executor),
    createStore: vi.fn(() => setupStore),
    githubClient: vi.fn(() => ({
      inspect: vi.fn(async () => ({ actionsEnabled: true, workflowStatus: "probe_required" as const, workflowId: 5 })),
      dispatchProbe: vi.fn(async () => ({
        workflowRunId: "987",
        workflowRunUrl: "https://github.test/actions/runs/987",
      })),
      ...githubOverrides,
    })),
    now: () => new Date("2026-07-30T06:00:00.000Z"),
  } as RepositorySetupRouteDependencies;
}

function request(method: string, body?: unknown, authorization = `Bearer ${token}`): Request {
  return new Request("https://boardreadyops.test/setup", {
    method,
    headers: { authorization, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

describe("repository setup operator routes", () => {
  it("moves an installed workflow to the current version without touching the settings", async () => {
    const setupStore = store({ getContext: vi.fn(async () => ({ ...context, current: undefined })) });
    const deps = dependencies(setupStore);
    const execute = vi.fn(async () => ({
      outcome: "created" as const,
      branchName: "boardreadyops/workflow",
      commitSha: "commit-sha",
      pullRequestNumber: 18,
      pullRequestUrl: "https://github.test/octo/board/pull/18",
    }));
    deps.mutationService = vi.fn(() => ({ execute }));

    const response = await handleRepositorySetupCreatePrForActor(
      {
        actorId: "github-user:1",
        installationId,
        repositoryId,
        updateExistingSetup: true,
        workflowOnly: true,
        requestId: "workflow-update",
      },
      deps,
    );

    expect(response.status, await response.clone().text()).toBe(201);
    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({
        intent: "setup-update",
        branchName: `boardreadyops/workflow-v${currentWorkflowVersion}`,
        files: [expect.objectContaining({ path: ".github/workflows/readiness-runner.yml" })],
      }),
    );
    expect(setupStore.applyRevision).not.toHaveBeenCalled();
  });

  it("returns presets, least-privilege instructions, history and GitHub readiness", async () => {
    const response = await handleRepositorySetupGet(request("GET"), installationId, repositoryId, dependencies());
    expect(response.status).toBe(200);
    const payload = (await response.json()) as Record<string, unknown>;
    expect(payload).toMatchObject({
      ok: true,
      repository: { fullName: "octo/board", private: true, defaultBranch: "main" },
      current: { preset: "production" },
      github: { workflowStatus: "probe_required" },
      permissions: { repository: { contents: "write", actions: "write", checks: "write" } },
      assistedInstallation: { available: true, explicitOptInRequired: false },
    });
    expect(payload.presets as unknown[]).toHaveLength(3);
    expect(JSON.stringify(payload)).not.toContain("installation-token");
  });

  it("creates a setup pull request and records setup revision", async () => {
    const setupStore = store();
    const executeMock = vi.fn(async () => ({
      outcome: "created" as const,
      branchName: "boardreadyops/setup",
      commitSha: "commit-sha-777",
      pullRequestNumber: 15,
      pullRequestUrl: "https://github.test/octo/board/pull/15",
    }));

    const deps = dependencies(setupStore);
    deps.mutationService = vi.fn(() => ({
      execute: executeMock,
    }));

    const response = await handleRepositorySetupPost(
      request("POST", { action: "create_pr", preset: "production", requestId: "req-setup-pr-1" }),
      installationId,
      repositoryId,
      deps,
    );

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body).toMatchObject({
      ok: true,
      outcome: "created",
      pullRequestNumber: 15,
      pullRequestUrl: "https://github.test/octo/board/pull/15",
      setupRevision: 1,
    });

    expect(executeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        intent: "setup",
        branchName: "boardreadyops/setup",
        files: expect.arrayContaining([
          expect.objectContaining({ path: "boardreadyops.yml" }),
          expect.objectContaining({ path: ".github/workflows/readiness-runner.yml" }),
        ]),
      }),
    );

    expect(setupStore.applyRevision).toHaveBeenCalledWith(
      expect.objectContaining({
        source: "operator",
        diagnostics: [expect.stringContaining("Setup PR #15")],
      }),
    );
  });

  it("returns 409 without recording setup revision when a custom first-setup file conflicts", async () => {
    const setupStore = store({ getContext: vi.fn(async () => ({ ...context, current: undefined })) });
    const deps = dependencies(setupStore);
    const execute = vi.fn(async () => {
      throw new SetupFileConflictError(".github/workflows/readiness-runner.yml");
    });
    deps.mutationService = vi.fn(() => ({ execute }));
    const response = await handleRepositorySetupPost(
      request("POST", { action: "create_pr", requestId: "setup-conflict" }),
      installationId,
      repositoryId,
      deps,
    );
    expect(response.status, await response.clone().text()).toBe(409);
    expect(JSON.stringify(await response.json())).toContain("existing repository file");
    expect(setupStore.applyRevision).not.toHaveBeenCalled();
  });

  it("requires a persisted setup revision and explicit opt-in before overwriting a custom setup file", async () => {
    const setupStore = store({ getContext: vi.fn(async () => ({ ...context, current: undefined })) });
    const deps = dependencies(setupStore);
    const execute = vi.fn();
    deps.mutationService = vi.fn(() => ({ execute }));
    const response = await handleRepositorySetupPost(
      request("POST", { action: "create_pr", requestId: "unsafe-update", updateExistingSetup: true }),
      installationId,
      repositoryId,
      deps,
    );
    expect(response.status, await response.clone().text()).toBe(409);
    expect(execute).not.toHaveBeenCalled();
    expect(setupStore.applyRevision).not.toHaveBeenCalled();
  });

  it("uses explicit setup-update intent only after a persisted revision exists", async () => {
    const deps = dependencies();
    const execute = vi.fn(async () => ({
      outcome: "created" as const,
      branchName: "boardreadyops/setup",
      commitSha: "commit-123",
      pullRequestNumber: 16,
      pullRequestUrl: "https://github.test/octo/board/pull/16",
    }));
    deps.mutationService = vi.fn(() => ({ execute }));
    const response = await handleRepositorySetupPost(
      request("POST", { action: "create_pr", requestId: "confirmed-update", updateExistingSetup: true }),
      installationId,
      repositoryId,
      deps,
    );
    expect(response.status).toBe(201);
    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({
        intent: "setup-update",
        prTitle: expect.stringContaining("update BoardReadyOps release readiness"),
        prBody: expect.stringContaining("Existing files may be replaced"),
      }),
    );
  });

  it("forwards explicit update and the configured cloud origin from the authenticated dashboard", async () => {
    const deps = dependencies(store(), {}, { BOARDREADYOPS_PUBLIC_URL: "https://cloud.example" });
    const execute = vi.fn(async () => ({
      outcome: "created" as const,
      branchName: "boardreadyops/setup",
      commitSha: "commit-sha",
      pullRequestNumber: 17,
      pullRequestUrl: "https://github.test/octo/board/pull/17",
    }));
    deps.mutationService = vi.fn(() => ({ execute }));
    const response = await handleRepositorySetupCreatePrForActor(
      {
        actorId: "actor-1",
        installationId,
        repositoryId,
        preset: "production",
        updateExistingSetup: true,
        requestId: "dashboard-explicit-update",
      },
      deps,
    );
    expect(response.status).toBe(201);
    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({
        intent: "setup-update",
        prTitle: expect.stringContaining("update BoardReadyOps release readiness"),
        prBody: expect.stringContaining("Existing files may be replaced"),
        files: expect.arrayContaining([
          expect.objectContaining({
            path: ".github/workflows/readiness-runner.yml",
            content: expect.stringContaining("CLOUD_ORIGIN: https://cloud.example"),
          }),
        ]),
      }),
    );
  });

  it("emits one scoped setup PR metric only after newly created and persisted setup", async () => {
    const emitted = vi.fn();
    const deps = dependencies();
    deps.emitTelemetry = emitted;
    deps.mutationService = vi.fn(() => ({
      execute: vi.fn(async () => ({
        outcome: "created" as const,
        branchName: "boardreadyops/setup",
        commitSha: "commit-123",
        pullRequestNumber: 15,
        pullRequestUrl: "https://github.test/octo/board/pull/15",
      })),
    }));

    const response = await handleRepositorySetupPost(
      request("POST", { action: "create_pr", requestId: "metric-created" }),
      installationId,
      repositoryId,
      deps,
    );
    expect(response.status).toBe(201);
    expect(emitted).toHaveBeenCalledExactlyOnceWith({
      event: "setup_pr_opened",
      installationId: 123,
      repositoryId: 456,
      latencyMs: expect.any(Number),
    });
    expect(emitted.mock.calls[0]?.[0].latencyMs).toBeGreaterThanOrEqual(0);
    expect(JSON.stringify(emitted.mock.calls)).not.toContain("boardreadyops/setup");
    expect(JSON.stringify(emitted.mock.calls)).not.toContain("github.test");
  });

  it("does not emit setup PR metrics on replay, failed persistence, or failed mutation", async () => {
    const metric = vi.fn();
    const cases = [
      {
        outcome: "replayed" as const,
        store: store(),
        successStatus: 200,
      },
      {
        outcome: "created" as const,
        store: store({
          applyRevision: vi.fn(async () => {
            throw new Error("failed to persist");
          }),
        }),
        successStatus: 502,
      },
    ];
    for (const [index, testCase] of cases.entries()) {
      const deps = dependencies(testCase.store);
      deps.emitTelemetry = metric;
      deps.mutationService = vi.fn(() => ({
        execute: vi.fn(async () => ({
          outcome: testCase.outcome,
          branchName: "boardreadyops/setup",
          commitSha: "commit-123",
          pullRequestNumber: 15,
          pullRequestUrl: "https://github.test/octo/board/pull/15",
        })),
      }));
      const response = await handleRepositorySetupPost(
        request("POST", { action: "create_pr", requestId: `metric-replay-${index}` }),
        installationId,
        repositoryId,
        deps,
      );
      expect(response.status, await response.clone().text()).toBe(testCase.successStatus);
    }
    const deps = dependencies();
    deps.emitTelemetry = metric;
    deps.mutationService = vi.fn(() => ({
      execute: vi.fn(async () => {
        throw new Error("provider failure");
      }),
    }));
    expect(
      (
        await handleRepositorySetupPost(
          request("POST", { action: "create_pr", requestId: "metric-failure" }),
          installationId,
          repositoryId,
          deps,
        )
      ).status,
    ).toBe(502);
    expect(metric).not.toHaveBeenCalled();
  });

  it("does not fail successful setup when the optional metric sink throws", async () => {
    const deps = dependencies();
    deps.emitTelemetry = () => {
      throw new Error("telemetry is unavailable");
    };
    deps.mutationService = vi.fn(() => ({
      execute: vi.fn(async () => ({
        outcome: "created" as const,
        branchName: "boardreadyops/setup",
        commitSha: "commit-123",
        pullRequestNumber: 15,
        pullRequestUrl: "https://github.test/octo/board/pull/15",
      })),
    }));
    const response = await handleRepositorySetupPost(
      request("POST", { action: "create_pr", requestId: "metric-sink-failed" }),
      installationId,
      repositoryId,
      deps,
    );
    expect(response.status).toBe(201);
  });

  it("selects a versioned preset idempotently", async () => {
    const setupStore = store();
    const response = await handleRepositorySetupPost(
      request("POST", { action: "select_preset", preset: "prototype", requestId: "select-2" }),
      installationId,
      repositoryId,
      dependencies(setupStore),
    );
    expect(response.status).toBe(201);
    expect(setupStore.applyRevision).toHaveBeenCalledWith(
      expect.objectContaining({
        preset: "prototype",
        presetVersion: 1,
        actorId: "operator.primary",
        workflowStatus: "unknown",
        configStatus: "unknown",
      }),
    );
  });

  it("records unavailable readiness with a bounded namespaced request id", async () => {
    const setupStore = store();
    const requestId = `r${"x".repeat(127)}`;
    const response = await handleRepositorySetupPost(
      request("POST", { action: "probe", requestId }),
      installationId,
      repositoryId,
      dependencies(setupStore, {
        inspect: vi.fn(async () => ({ actionsEnabled: false, workflowStatus: "actions_disabled" })),
      }),
    );
    expect(response.status, await response.clone().text()).toBe(409);
    expect(await response.json()).toMatchObject({
      error: expect.stringContaining("confirm the App has Actions read/write permission"),
    });
    const applied = vi.mocked(setupStore.applyRevision).mock.calls[0]?.[0];
    expect(applied?.requestId).toMatch(/^readiness:[0-9a-f]{64}$/u);
    expect(applied?.requestId.length).toBeLessThanOrEqual(128);
  });

  it.each([
    ["completed", 200],
    ["expired", 410],
    ["failed", 409],
  ] as const)("reports replayed %s probes truthfully", async (status, expectedStatus) => {
    const setupStore = store({
      createProbe: vi.fn<RepositorySetupStore["createProbe"]>(async () => ({
        outcome: "replayed",
        probeId: "22222222-2222-4222-8222-222222222222",
        setupRevisionId: current.id,
      })),
      getProbe: vi.fn<RepositorySetupStore["getProbe"]>(async () => ({
        probeId: "22222222-2222-4222-8222-222222222222",
        installationId,
        githubInstallationId: 123,
        repositoryId,
        githubRepositoryId: 456,
        owner: "octo",
        name: "board",
        defaultBranch: "main",
        preset: "production",
        presetVersion: 1,
        status,
        expiresAt: "2026-07-30T07:00:00.000Z",
      })),
    });
    const response = await handleRepositorySetupPost(
      request("POST", { action: "probe", requestId: `replay-${status}` }),
      installationId,
      repositoryId,
      dependencies(setupStore),
    );
    expect(response.status).toBe(expectedStatus);
    if (status === "completed") {
      expect(await response.json()).toMatchObject({ outcome: "replayed", status: "completed" });
    }
  });

  it("dispatches a setup probe and persists the workflow run id", async () => {
    const setupStore = store();
    const response = await handleRepositorySetupPost(
      request("POST", { action: "probe", requestId: "probe-1" }),
      installationId,
      repositoryId,
      dependencies(setupStore),
    );
    expect(response.status).toBe(202);
    expect(await response.json()).toMatchObject({ outcome: "dispatched", workflowRunId: "987" });
    expect(setupStore.createProbe).toHaveBeenCalledWith(
      expect.objectContaining({
        installationId,
        repositoryId,
        requestedBy: "operator.primary",
        expiresAt: new Date("2026-07-30T06:15:00.000Z"),
      }),
    );
    expect(setupStore.markProbeDispatched).toHaveBeenCalledWith({
      probeId: "22222222-2222-4222-8222-222222222222",
      workflowRunId: "987",
    });
  });

  it("converges when the setup callback completes before dispatch persistence", async () => {
    const setupStore = store({
      markProbeDispatched: vi.fn(async () => "stale"),
      getProbe: vi.fn<RepositorySetupStore["getProbe"]>(async () => ({
        probeId: "22222222-2222-4222-8222-222222222222",
        installationId,
        githubInstallationId: 123,
        repositoryId,
        githubRepositoryId: 456,
        owner: "octo",
        name: "board",
        defaultBranch: "main",
        preset: "production",
        presetVersion: 1,
        status: "completed",
        expiresAt: "2026-07-30T07:00:00.000Z",
      })),
    });
    const response = await handleRepositorySetupPost(
      request("POST", { action: "probe", requestId: "probe-race" }),
      installationId,
      repositoryId,
      dependencies(setupStore),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ outcome: "completed", workflowRunId: "987" });
  });

  it("fails closed for unavailable workflows and dispatch failures", async () => {
    const unavailableStore = store();
    const unavailable = await handleRepositorySetupPost(
      request("POST", { action: "probe", requestId: "probe-2" }),
      installationId,
      repositoryId,
      dependencies(unavailableStore, {
        inspect: vi.fn(async () => ({ actionsEnabled: false, workflowStatus: "actions_disabled" })),
      }),
    );
    expect(unavailable.status).toBe(409);
    expect(unavailableStore.applyRevision).toHaveBeenCalledWith(
      expect.objectContaining({ workflowStatus: "actions_disabled" }),
    );

    const failedStore = store();
    const failed = await handleRepositorySetupPost(
      request("POST", { action: "probe", requestId: "probe-3" }),
      installationId,
      repositoryId,
      dependencies(failedStore, {
        dispatchProbe: vi.fn(async () => {
          throw new Error("dispatch fixture failure marker");
        }),
      }),
    );
    expect(failed.status).toBe(502);
    expect(failedStore.failProbe).toHaveBeenCalledWith(expect.objectContaining({ failureCode: "dispatch_failed" }));
    expect(JSON.stringify(await failed.json())).not.toContain("authorization");
  });

  it("dispatches a setup probe for an already-authorized dashboard actor on the caller executor", async () => {
    const setupStore = store();
    const callerExecutor = { query: vi.fn() };
    const deps = dependencies(setupStore);
    deps.queryExecutor = vi.fn(() => {
      throw new Error("dashboard probe should reuse the caller executor");
    });

    const response = await handleRepositorySetupProbeForActor(
      {
        actorId: "viewer-1",
        installationId,
        repositoryId,
        requestId: "ui-probe-1",
        executor: callerExecutor,
      },
      deps,
    );

    expect(response.status).toBe(202);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      outcome: "dispatched",
      workflowRunId: "987",
    });
    expect(setupStore.createProbe).toHaveBeenCalledWith(
      expect.objectContaining({
        installationId,
        repositoryId,
        requestedBy: "viewer-1",
        requestId: "ui-probe-1",
      }),
    );
  });

  it("returns 429 with Retry-After after repeated operator authentication failures", async () => {
    const deps = dependencies(store(), {}, { BOARDREADYOPS_OPERATOR_RATE_LIMIT_PER_MINUTE: "1" });

    const first = await handleRepositorySetupGet(
      request("GET", undefined, "Bearer invalid"),
      installationId,
      repositoryId,
      deps,
    );
    expect(first.status).toBe(401);
    const limited = await handleRepositorySetupGet(
      request("GET", undefined, "Bearer invalid"),
      installationId,
      repositoryId,
      deps,
    );
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(deps.queryExecutor).not.toHaveBeenCalled();
  });

  it("rejects oversized setup bodies before database access", async () => {
    const deps = dependencies();
    const oversized = new Request("https://boardreadyops.test/setup", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ action: "select_preset", padding: "x".repeat(33 * 1024) }),
    });
    expect((await handleRepositorySetupPost(oversized, installationId, repositoryId, deps)).status).toBe(400);
    expect(deps.queryExecutor).not.toHaveBeenCalled();
  });

  it("rejects the legacy contract-design preset for new setup selections", async () => {
    const setupStore = store();
    const response = await handleRepositorySetupPost(
      request("POST", { action: "select_preset", preset: "contract-design", requestId: "legacy-contract" }),
      installationId,
      repositoryId,
      dependencies(setupStore),
    );
    expect(response.status).toBe(400);
    expect(setupStore.applyRevision).not.toHaveBeenCalled();
  });

  it("rejects unauthorized and malformed operations before database access", async () => {
    const deps = dependencies();
    const unauthorized = await handleRepositorySetupGet(
      request("GET", undefined, "Bearer invalid"),
      installationId,
      repositoryId,
      deps,
    );
    expect(unauthorized.status).toBe(401);
    expect(deps.queryExecutor).not.toHaveBeenCalled();
    const invalid = await handleRepositorySetupPost(
      request("POST", { action: "select_preset", preset: "unknown", requestId: "x" }),
      installationId,
      repositoryId,
      deps,
    );
    expect(invalid.status).toBe(400);
  });
});
