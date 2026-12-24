import { createHash } from "node:crypto";
import { declaredPermissionRecord } from "@boardreadyops/cloud-core/github-capabilities";
import {
  createGitHubMutationService,
  type GitHubMutationApiClient,
  type GitHubMutationService,
} from "@boardreadyops/cloud-core/github-mutation-service";
import {
  generateSetupPrPlan,
  generateWorkflowUpdatePrPlan,
  isSelectableRepositorySetupPresetId,
  repositorySetupPresets,
  repositorySetupPresetVersion,
} from "@boardreadyops/cloud-core/repository-setup";
import { emitTelemetryEvent, type TelemetryEvent } from "@boardreadyops/cloud-core/telemetry";
import type { SqlQueryExecutor } from "@boardreadyops/db/lifecycle-store";
import { createPgQueryExecutor } from "@boardreadyops/db/pg-executor";
import {
  createSqlRepositorySetupStore,
  type RepositorySetupContext,
  type RepositorySetupStore,
} from "@boardreadyops/db/repository-setup-store";
import { createAppAuth } from "@octokit/auth-app";
import { readBoundedRequestBody } from "./bounded-request-body.js";
import { authenticateControlPlaneOperator } from "./control-plane-operator-auth.js";
import { controlPlaneJsonError, controlPlaneJsonResponse } from "./control-plane-operator-response.js";
import { createRepositorySetupGitHubClient, type RepositorySetupGitHubClient } from "./repository-setup-github.js";

const identifierPattern = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/u;
const maximumBodyBytes = 32 * 1024;
const probeLifetimeMs = 15 * 60 * 1000;

export type RepositorySetupRouteDependencies = {
  environment: Readonly<Record<string, string | undefined>>;
  queryExecutor(): SqlQueryExecutor | undefined;
  createStore(executor: SqlQueryExecutor): RepositorySetupStore;
  githubClient(): RepositorySetupGitHubClient;
  mutationService?(githubInstallationId: number): GitHubMutationService;
  now(): Date;
  emitTelemetry?(event: TelemetryEvent): void;
};

function createRepositorySetupRouteDependencies(
  environment: Readonly<Record<string, string | undefined>> = process.env,
): RepositorySetupRouteDependencies {
  return {
    environment,
    queryExecutor() {
      const connectionString = environment.DATABASE_URL;
      if (!connectionString) return undefined;
      return createPgQueryExecutor({ connectionString, max: Number(environment.DATABASE_POOL_MAX ?? 5) });
    },
    createStore: createSqlRepositorySetupStore,
    githubClient: () => createRepositorySetupGitHubClient({ environment }),
    mutationService(githubInstallationId: number) {
      const appId = environment.GITHUB_APP_ID?.trim();
      const privateKey = environment.GITHUB_APP_PRIVATE_KEY?.replaceAll(String.raw`\n`, "\n").trim();
      const apiBaseUrl = (environment.GITHUB_API_BASE_URL?.trim() || "https://api.github.com").replace(/\/$/u, "");
      if (!appId || !privateKey) {
        throw new Error("GitHub App credentials are not configured");
      }
      const authenticate = createAppAuth({ appId, privateKey, installationId: githubInstallationId });

      const client: GitHubMutationApiClient = {
        async request<T>(path: string, init?: RequestInit) {
          const auth = await authenticate({ type: "installation" });
          const response = await fetch(`${apiBaseUrl}${path}`, {
            ...init,
            headers: {
              accept: "application/vnd.github+json",
              authorization: `Bearer ${auth.token}`,
              "content-type": "application/json",
              "x-github-api-version": "2022-11-28",
              ...init?.headers,
            },
          });
          const data = (await response.json().catch(() => ({}))) as T;
          return { status: response.status, ok: response.ok, data };
        },
      };

      return createGitHubMutationService({ client });
    },
    now: () => new Date(),
  };
}

function validIdentifier(value: string): boolean {
  return identifierPattern.test(value);
}

function readinessRequestId(requestId: string): string {
  return `readiness:${createHash("sha256").update(requestId).digest("hex")}`;
}

function workflowRemediation(
  status: Awaited<ReturnType<RepositorySetupGitHubClient["inspect"]>>["workflowStatus"],
): string {
  switch (status) {
    case "actions_disabled":
      return "enable GitHub Actions and confirm the App has Actions read/write permission, then retry the probe";
    case "disabled":
      return "enable .github/workflows/readiness-runner.yml on the default branch, then retry the probe";
    case "incompatible":
      return "replace .github/workflows/readiness-runner.yml with the reviewed canonical v1 workflow";
    case "missing":
      return "add .github/workflows/readiness-runner.yml to the default branch and confirm the App has Actions read/write permission";
    default:
      return "retry after GitHub workflow metadata becomes available";
  }
}

function authentication(
  request: Request,
  dependencies: RepositorySetupRouteDependencies,
): { actorId: string } | Response {
  const result = authenticateControlPlaneOperator(request, dependencies.environment);
  if (result.status === "disabled") return controlPlaneJsonError("operator API is not configured", 503);
  if (result.status === "rate_limited") {
    return controlPlaneJsonError(
      `Too many failed authentication attempts, retry after ${result.retryAfterSeconds}s`,
      429,
      { "retry-after": String(result.retryAfterSeconds) },
    );
  }
  if (result.status === "unauthorized") {
    return controlPlaneJsonError("operator authentication is required", 401, { "www-authenticate": "Bearer" });
  }
  return { actorId: result.actorId };
}

async function requestBody(request: Request): Promise<Record<string, unknown> | undefined> {
  try {
    const parsed = JSON.parse((await readBoundedRequestBody(request, maximumBodyBytes)).toString("utf8")) as unknown;
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

function setupResponseBase() {
  return {
    presets: repositorySetupPresets,
    workflow: {
      path: ".github/workflows/readiness-runner.yml",
      configurationPath: "boardreadyops.yml",
      installation:
        "Merge the reviewed setup PR or copy the workflow and selected boardreadyops.yml to the repository default branch.",
    },
    // Read from the declared profile rather than restated here: this response and the /setup
    // page used to carry two different hand-maintained copies of the permission list.
    permissions: {
      repository: declaredPermissionRecord(),
      organization: "none",
      account: "none",
    },
    assistedInstallation: {
      available: true,
      explicitOptInRequired: false,
      requiredAdditionalPermission: "contents:write",
      reason:
        "Automated setup PR creation generates reviewed branches and pull requests without direct default-branch mutation.",
    },
  } as const;
}

export async function handleRepositorySetupGet(
  request: Request,
  installationId: string,
  repositoryId: string,
  dependencies: RepositorySetupRouteDependencies = createRepositorySetupRouteDependencies(),
): Promise<Response> {
  const authenticated = authentication(request, dependencies);
  if (authenticated instanceof Response) return authenticated;
  if (!validIdentifier(installationId) || !validIdentifier(repositoryId)) {
    return controlPlaneJsonError("repository setup scope is invalid", 400);
  }
  const executor = dependencies.queryExecutor();
  if (!executor) return controlPlaneJsonError("database is not configured", 503);
  const store = dependencies.createStore(executor);
  let context: Awaited<ReturnType<typeof store.getContext>>;
  let history: Awaited<ReturnType<typeof store.listRevisions>>;
  try {
    [context, history] = await Promise.all([
      store.getContext({ installationId, repositoryId }),
      store.listRevisions({ installationId, repositoryId, limit: 50 }),
    ]);
  } catch {
    return controlPlaneJsonError("repository setup state is temporarily unavailable", 503);
  }
  if (!context) return controlPlaneJsonError("repository is unavailable", 404);

  let github:
    | Awaited<ReturnType<RepositorySetupGitHubClient["inspect"]>>
    | { actionsEnabled: false; workflowStatus: "unknown" };
  try {
    github = await dependencies.githubClient().inspect({
      githubInstallationId: context.githubInstallationId,
      owner: context.owner,
      name: context.name,
    });
  } catch {
    github = { actionsEnabled: false, workflowStatus: "unknown" as const };
  }
  return controlPlaneJsonResponse(
    {
      ok: true,
      ...setupResponseBase(),
      repository: {
        id: context.repositoryId,
        fullName: `${context.owner}/${context.name}`,
        private: context.private,
        defaultBranch: context.defaultBranch,
      },
      current: context.current,
      history,
      github,
      ready: context.current?.workflowStatus === "ready" && context.current.configStatus === "ready",
    },
    200,
  );
}

async function selectPreset(
  body: Record<string, unknown>,
  actorId: string,
  installationId: string,
  repositoryId: string,
  store: RepositorySetupStore,
): Promise<Response> {
  const preset = body.preset;
  const requestId = body.requestId;
  if (!isSelectableRepositorySetupPresetId(preset) || typeof requestId !== "string" || !validIdentifier(requestId)) {
    return controlPlaneJsonError("preset and requestId are required", 400);
  }
  const applied = await store.applyRevision({
    installationId,
    repositoryId,
    preset,
    presetVersion: repositorySetupPresetVersion,
    source: "operator",
    actorId,
    requestId,
    workflowStatus: "unknown",
    configStatus: "unknown",
  });
  if (applied.outcome === "not_found") return controlPlaneJsonError("repository is unavailable", 404);
  if (applied.outcome === "conflict")
    return controlPlaneJsonError("requestId conflicts with an existing setup change", 409);
  return controlPlaneJsonResponse({ ok: true, ...applied }, applied.outcome === "applied" ? 201 : 200);
}

type SelectedSetupRevision = NonNullable<RepositorySetupContext["current"]>;
type ProbeReadinessStatus = Exclude<
  Awaited<ReturnType<RepositorySetupGitHubClient["inspect"]>>["workflowStatus"],
  "probe_required"
>;
type ProbeDispatch = Awaited<ReturnType<RepositorySetupGitHubClient["dispatchProbe"]>>;

async function rejectUnavailableProbeReadiness(
  store: RepositorySetupStore,
  context: RepositorySetupContext,
  current: SelectedSetupRevision,
  actorId: string,
  requestId: string,
  workflowStatus: ProbeReadinessStatus,
): Promise<Response> {
  await store.applyRevision({
    installationId: context.installationId,
    repositoryId: context.repositoryId,
    preset: current.preset,
    presetVersion: current.presetVersion,
    source: "operator",
    actorId,
    requestId: readinessRequestId(requestId),
    workflowStatus,
    configStatus: "unknown",
    diagnostics: [`GitHub readiness: ${workflowStatus}`],
  });
  return controlPlaneJsonError(
    `repository workflow readiness is ${workflowStatus}; ${workflowRemediation(workflowStatus)}`,
    409,
  );
}

async function replayedProbeResponse(store: RepositorySetupStore, probeId: string): Promise<Response> {
  const replayed = await store.getProbe(probeId);
  if (!replayed) return controlPlaneJsonError("repository setup probe is unavailable", 404);
  if (replayed.status === "expired") return controlPlaneJsonError("repository setup probe expired", 410);
  if (replayed.status === "failed") {
    return controlPlaneJsonError("repository setup probe previously failed; use a new requestId", 409);
  }
  return controlPlaneJsonResponse({ ok: true, outcome: "replayed", probeId, status: replayed.status }, 200);
}

async function staleProbeDispatchResponse(
  store: RepositorySetupStore,
  probeId: string,
  dispatched: ProbeDispatch,
): Promise<Response> {
  const terminal = await store.getProbe(probeId);
  if (terminal?.status === "completed") {
    return controlPlaneJsonResponse(
      {
        ok: true,
        outcome: "completed",
        probeId,
        workflowRunId: dispatched.workflowRunId,
        ...(dispatched.workflowRunUrl ? { workflowRunUrl: dispatched.workflowRunUrl } : {}),
      },
      200,
    );
  }
  if (terminal?.status === "expired") return controlPlaneJsonError("repository setup probe expired", 410);
  if (terminal?.status === "failed") return controlPlaneJsonError("repository setup probe failed", 409);
  return controlPlaneJsonError("repository setup probe state changed before dispatch completed", 409);
}

async function persistedProbeDispatchResponse(
  store: RepositorySetupStore,
  probeId: string,
  dispatched: ProbeDispatch,
  marked: string,
): Promise<Response> {
  if (marked === "expired") return controlPlaneJsonError("repository setup probe expired", 410);
  if (marked === "not_found") return controlPlaneJsonError("repository setup probe is unavailable", 404);
  if (marked === "stale") return staleProbeDispatchResponse(store, probeId, dispatched);
  if (marked !== "applied" && marked !== "replayed") {
    return controlPlaneJsonError("repository setup probe state could not be persisted", 503);
  }
  return controlPlaneJsonResponse(
    {
      ok: true,
      outcome: "dispatched",
      probeId,
      workflowRunId: dispatched.workflowRunId,
      ...(dispatched.workflowRunUrl ? { workflowRunUrl: dispatched.workflowRunUrl } : {}),
    },
    202,
  );
}

async function dispatchSetupProbe(
  store: RepositorySetupStore,
  githubClient: RepositorySetupGitHubClient,
  context: RepositorySetupContext,
  probeId: string,
): Promise<Response> {
  try {
    const dispatched = await githubClient.dispatchProbe({
      githubInstallationId: context.githubInstallationId,
      owner: context.owner,
      name: context.name,
      defaultBranch: context.defaultBranch,
      probeId,
    });
    const marked = await store.markProbeDispatched({ probeId, workflowRunId: dispatched.workflowRunId });
    return persistedProbeDispatchResponse(store, probeId, dispatched, marked);
  } catch {
    await store.failProbe({ probeId, failureCode: "dispatch_failed" });
    return controlPlaneJsonError("repository setup probe dispatch failed", 502);
  }
}

async function createProbe(
  body: Record<string, unknown>,
  actorId: string,
  installationId: string,
  repositoryId: string,
  store: RepositorySetupStore,
  dependencies: RepositorySetupRouteDependencies,
): Promise<Response> {
  const requestId = body.requestId;
  if (typeof requestId !== "string" || !validIdentifier(requestId)) {
    return controlPlaneJsonError("requestId is required", 400);
  }
  const context = await store.getContext({ installationId, repositoryId });
  if (!context) return controlPlaneJsonError("repository is unavailable", 404);
  const current = context.current;
  if (!current) return controlPlaneJsonError("select a policy preset before validating repository readiness", 409);

  const githubClient = dependencies.githubClient();
  let readiness: Awaited<ReturnType<typeof githubClient.inspect>>;
  try {
    readiness = await githubClient.inspect({
      githubInstallationId: context.githubInstallationId,
      owner: context.owner,
      name: context.name,
    });
  } catch {
    return controlPlaneJsonError("GitHub repository readiness is temporarily unavailable", 503);
  }
  if (readiness.workflowStatus !== "probe_required") {
    return rejectUnavailableProbeReadiness(store, context, current, actorId, requestId, readiness.workflowStatus);
  }

  const created = await store.createProbe({
    installationId,
    repositoryId,
    requestedBy: actorId,
    requestId,
    expiresAt: new Date(dependencies.now().valueOf() + probeLifetimeMs),
  });
  if (created.outcome === "not_configured") {
    return controlPlaneJsonError("select a policy preset before validating repository readiness", 409);
  }
  if (created.outcome === "conflict") {
    return controlPlaneJsonError("requestId conflicts with an existing setup probe", 409);
  }
  if (!created.probeId) return controlPlaneJsonError("repository setup probe could not be created", 503);
  if (created.outcome === "replayed") return replayedProbeResponse(store, created.probeId);
  return dispatchSetupProbe(store, githubClient, context, created.probeId);
}

async function createSetupPr(
  body: Record<string, unknown>,
  actorId: string,
  installationId: string,
  repositoryId: string,
  store: RepositorySetupStore,
  dependencies: RepositorySetupRouteDependencies,
): Promise<Response> {
  const requestId = body.requestId;
  if (typeof requestId !== "string" || !validIdentifier(requestId)) {
    return controlPlaneJsonError("requestId is required", 400);
  }

  const context = await store.getContext({ installationId, repositoryId });
  if (!context) return controlPlaneJsonError("repository is unavailable", 404);

  if (body.updateExistingSetup !== undefined && typeof body.updateExistingSetup !== "boolean") {
    return controlPlaneJsonError("updateExistingSetup must be a boolean", 400);
  }
  if (body.workflowOnly !== undefined && typeof body.workflowOnly !== "boolean") {
    return controlPlaneJsonError("workflowOnly must be a boolean", 400);
  }
  const workflowOnly = body.workflowOnly === true;
  if (
    body.updateExistingSetup === true &&
    !workflowOnly &&
    (!context.current || !Number.isSafeInteger(context.current.revision) || context.current.revision <= 0)
  ) {
    return controlPlaneJsonError("an existing setup revision is required for an explicit setup update", 409);
  }

  if (body.preset !== undefined && !isSelectableRepositorySetupPresetId(body.preset)) {
    return controlPlaneJsonError("preset is unavailable for new setup changes", 400);
  }
  const currentPreset = context.current?.preset;
  const presetId = isSelectableRepositorySetupPresetId(body.preset)
    ? body.preset
    : isSelectableRepositorySetupPresetId(currentPreset)
      ? currentPreset
      : currentPreset === "contract-design"
        ? "production"
        : "open-source";

  const cloudOrigin =
    dependencies.environment.BOARDREADYOPS_PUBLIC_URL?.trim() || dependencies.environment.NEXT_PUBLIC_APP_URL?.trim();
  const origin = cloudOrigin ? { cloudOrigin } : {};
  const setupPlan = workflowOnly
    ? undefined
    : generateSetupPrPlan({ presetId, updateExistingSetup: body.updateExistingSetup === true, ...origin });
  const plan = setupPlan ?? generateWorkflowUpdatePrPlan(origin);

  const mutationService = dependencies.mutationService?.(context.githubInstallationId);
  if (!mutationService) {
    return controlPlaneJsonError("GitHub mutation service is not configured", 503);
  }

  const startedAt = performance.now();
  try {
    const result = await mutationService.execute({
      installationId: context.githubInstallationId,
      owner: context.owner,
      repo: context.name,
      defaultBranch: context.defaultBranch,
      intent: body.updateExistingSetup === true || workflowOnly ? "setup-update" : "setup",
      branchName: plan.branchName,
      commitMessage: plan.commitMessage,
      prTitle: plan.prTitle,
      prBody: plan.prBody,
      files: plan.files,
      actorId,
      requestId,
    });

    // A version update leaves the settings as they are, so the verified setup stays verified.
    const setupRevision = setupPlan
      ? await store.applyRevision({
          installationId: context.installationId,
          repositoryId: context.repositoryId,
          preset: setupPlan.preset.id,
          presetVersion: repositorySetupPresetVersion,
          source: "operator",
          actorId,
          requestId: `setup-pr:${createHash("sha256").update(requestId).digest("hex")}`,
          workflowStatus: "unknown",
          configStatus: "unknown",
          diagnostics: [`Setup PR #${result.pullRequestNumber} (${result.outcome}): ${result.pullRequestUrl}`],
        })
      : undefined;

    // Report only a *new* PR with an accepted setup revision. Replays and failed writes
    // are not activations; this elapsed time is setup-PR latency, NOT end-to-end TTFUF.
    if (result.outcome === "created" && setupRevision?.outcome === "applied") {
      try {
        (dependencies.emitTelemetry ?? emitTelemetryEvent)({
          event: "setup_pr_opened",
          installationId: context.githubInstallationId,
          repositoryId: context.githubRepositoryId,
          latencyMs: Math.max(0, performance.now() - startedAt),
        });
      } catch {
        // A telemetry outage must not turn a successfully created PR into a failed request.
      }
    }

    return controlPlaneJsonResponse(
      {
        ok: true,
        outcome: result.outcome,
        pullRequestNumber: result.pullRequestNumber,
        pullRequestUrl: result.pullRequestUrl,
        branchName: result.branchName,
        commitSha: result.commitSha,
        ...(setupRevision?.revision === undefined ? {} : { setupRevision: setupRevision.revision }),
      },
      result.outcome === "created" ? 201 : 200,
    );
  } catch (error) {
    if (error instanceof Error && (error.name === "SetupFileConflictError" || error.name === "NothingToChangeError")) {
      return controlPlaneJsonError(error.message, 409);
    }
    const message = error instanceof Error ? error.message : String(error);
    return controlPlaneJsonError(`failed to create setup pull request: ${message}`, 502);
  }
}

/**
 * Creates the setup pull request for an already-authorized actor.
 *
 * The operator route below authenticates with a bearer token; the dashboard authenticates with
 * the viewer's session and its installation scope. Both end in the same `createSetupPr`, so the
 * branch, the allowlisted files, and the audit revision cannot differ between them.
 */
export async function handleRepositorySetupCreatePrForActor(
  input: Readonly<{
    actorId: string;
    installationId: string;
    repositoryId: string;
    preset?: string;
    updateExistingSetup?: boolean;
    workflowOnly?: boolean;
    requestId: string;
  }>,
  dependencies: RepositorySetupRouteDependencies = createRepositorySetupRouteDependencies(),
): Promise<Response> {
  if (!validIdentifier(input.installationId) || !validIdentifier(input.repositoryId)) {
    return controlPlaneJsonError("repository setup scope is invalid", 400);
  }
  const executor = dependencies.queryExecutor();
  if (!executor) return controlPlaneJsonError("database is not configured", 503);
  const store = dependencies.createStore(executor);
  const body: Record<string, unknown> = { requestId: input.requestId };
  if (input.preset !== undefined) body.preset = input.preset;
  if (input.updateExistingSetup === true) body.updateExistingSetup = true;
  if (input.workflowOnly === true) body.workflowOnly = true;
  try {
    return await createSetupPr(body, input.actorId, input.installationId, input.repositoryId, store, dependencies);
  } catch {
    return controlPlaneJsonError("repository setup operation failed", 503);
  }
}

/**
 * Dispatches the existing repository setup probe for an already-authorized actor.
 *
 * The dashboard owns the executor lifecycle and passes the same viewer-scoped executor it used
 * to resolve the repository. This keeps the browser action on the same persisted probe path as
 * the operator API without opening a second database connection.
 */
export async function handleRepositorySetupProbeForActor(
  input: Readonly<{
    actorId: string;
    installationId: string;
    repositoryId: string;
    requestId: string;
    executor: SqlQueryExecutor;
  }>,
  dependencies: RepositorySetupRouteDependencies = createRepositorySetupRouteDependencies(),
): Promise<Response> {
  if (
    !validIdentifier(input.installationId) ||
    !validIdentifier(input.repositoryId) ||
    !validIdentifier(input.requestId)
  ) {
    return controlPlaneJsonError("repository setup scope is invalid", 400);
  }
  const store = dependencies.createStore(input.executor);
  try {
    return await createProbe(
      { requestId: input.requestId },
      input.actorId,
      input.installationId,
      input.repositoryId,
      store,
      dependencies,
    );
  } catch {
    return controlPlaneJsonError("repository setup operation failed", 503);
  }
}

export async function handleRepositorySetupCreatePr(
  request: Request,
  installationId: string,
  repositoryId: string,
  dependencies: RepositorySetupRouteDependencies = createRepositorySetupRouteDependencies(),
): Promise<Response> {
  const authenticated = authentication(request, dependencies);
  if (authenticated instanceof Response) return authenticated;
  if (!validIdentifier(installationId) || !validIdentifier(repositoryId)) {
    return controlPlaneJsonError("repository setup scope is invalid", 400);
  }
  const body = (await requestBody(request)) ?? {};
  const executor = dependencies.queryExecutor();
  if (!executor) return controlPlaneJsonError("database is not configured", 503);
  const store = dependencies.createStore(executor);
  try {
    return await createSetupPr(body, authenticated.actorId, installationId, repositoryId, store, dependencies);
  } catch {
    return controlPlaneJsonError("repository setup operation failed", 503);
  }
}

export async function handleRepositorySetupPost(
  request: Request,
  installationId: string,
  repositoryId: string,
  dependencies: RepositorySetupRouteDependencies = createRepositorySetupRouteDependencies(),
): Promise<Response> {
  const authenticated = authentication(request, dependencies);
  if (authenticated instanceof Response) return authenticated;
  if (!validIdentifier(installationId) || !validIdentifier(repositoryId)) {
    return controlPlaneJsonError("repository setup scope is invalid", 400);
  }
  const body = await requestBody(request);
  if (!body) return controlPlaneJsonError("repository setup request is invalid", 400);
  const executor = dependencies.queryExecutor();
  if (!executor) return controlPlaneJsonError("database is not configured", 503);
  const store = dependencies.createStore(executor);
  try {
    if (body.action === "select_preset") {
      return await selectPreset(body, authenticated.actorId, installationId, repositoryId, store);
    }
    if (body.action === "probe") {
      return await createProbe(body, authenticated.actorId, installationId, repositoryId, store, dependencies);
    }
    if (body.action === "create_pr" || body.action === "create_setup_pr") {
      return await createSetupPr(body, authenticated.actorId, installationId, repositoryId, store, dependencies);
    }
    return controlPlaneJsonError("repository setup action is unsupported", 400);
  } catch {
    return controlPlaneJsonError("repository setup operation failed", 503);
  }
}
