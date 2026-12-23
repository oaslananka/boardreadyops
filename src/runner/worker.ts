import { createHash } from "node:crypto";
import { lstat, readdir, realpath, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  cloudFindingEvidenceMetadata,
  cloudFindingMetadata,
  legacyLibraryFindingIdentityPayload,
  type ReleaseRunResult,
  type RunnerArtifactCapabilityRequest,
  type RunnerClaimedJob,
  type RunnerLeaseHeartbeatRequest,
  type RunnerLeaseRelinquishRequest,
  type RunnerTerminalResultRequest,
  releaseRunResultSchema,
} from "../../packages/contracts/src/index.js";
import { loadRunnerPrivateKey, RunnerControlPlaneClient } from "./client.js";
import { persistCustomerRunnerArtifacts } from "./customer-artifacts.js";
import { createManufacturingDraftReceiptArtifact } from "./draft-attestation.js";
import { type LoadedRunnerIdentity, loadRunnerIdentity } from "./identity.js";
import { assertRunnerWorkspaceDirectories, checkoutRunnerSource } from "./source.js";

type RunnerArtifactMode = "control-plane" | "metadata-only" | "customer-managed";

export type RunnerWorkerOptions = {
  identityFile: string;
  runnerVersion: string;
  workspaceRoot?: string;
  repositoryMirrorRoot?: string;
  heartbeatSeconds?: number;
  pollSeconds?: number;
  requireKicad?: boolean;
  keepWorkspace?: boolean;
  artifactMode?: RunnerArtifactMode;
  manufacturingDraftUpload?: boolean;
  customerArtifactRoot?: string;
  signal?: AbortSignal;
};

export type RunnerWorkerResult =
  | { status: "empty"; retryAfterSeconds: number }
  | { status: "completed"; runId: string; executionAttemptId: string; decision: "pass" | "fail" | "error" };

type RunnerWorkerLog = (event: string, fields?: Readonly<Record<string, unknown>>) => void;

export type RunnerExecutionArtifact = {
  kind: string;
  name: string;
  role: string;
  filePath: string;
  bytes: number;
  sha256: string;
  contentType?: string;
};

type RunnerExecutionReport = {
  summary?: {
    total: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
    info: number;
  };
  readiness?: NonNullable<ReleaseRunResult["readiness"]>;
  waivers?: NonNullable<ReleaseRunResult["waivers"]>;
  hardwareImpact?: NonNullable<ReleaseRunResult["hardwareImpact"]>;
  boms?: NonNullable<ReleaseRunResult["boms"]>;
  firmware?: NonNullable<ReleaseRunResult["firmware"]>;
  notChecked?: NonNullable<ReleaseRunResult["notChecked"]>;
  ruleProfile?: NonNullable<ReleaseRunResult["ruleProfile"]>;
  findings: Array<{
    ruleId: string;
    severity: "critical" | "high" | "medium" | "low" | "info";
    message: string;
    project?: string;
    resource: { path?: string };
    fingerprint: string;
    startLine?: number;
    endLine?: number;
    startColumn?: number;
    endColumn?: number;
  }>;
};

export type RunnerExecutionOutput = {
  exitCode: number;
  report?: RunnerExecutionReport;
  artifacts: RunnerExecutionArtifact[];
};

export type RunnerWorkerClient = Pick<
  RunnerControlPlaneClient,
  "claim" | "heartbeat" | "relinquish" | "issueArtifactCapabilities" | "uploadArtifact" | "publishTerminalResult"
>;

export type RunnerWorkerDependencies = {
  loadIdentity: typeof loadRunnerIdentity;
  loadPrivateKey: typeof loadRunnerPrivateKey;
  createClient: (
    identity: LoadedRunnerIdentity,
    privateKey: Awaited<ReturnType<typeof loadRunnerPrivateKey>>,
    runnerVersion: string,
  ) => RunnerWorkerClient;
  checkoutSource: typeof checkoutRunnerSource;
  executePipeline: (
    workspace: string,
    job: RunnerClaimedJob,
    options: { requireKicad: boolean; manufacturingDraftUpload?: boolean; signal?: AbortSignal },
  ) => Promise<RunnerExecutionOutput>;
  removeWorkspace: (workspace: string) => Promise<void>;
  recoverCrashWorkspaces: (workspaceRoot: string, runnerId: string) => Promise<number>;
  sleep: (milliseconds: number, signal?: AbortSignal) => Promise<void>;
  log: RunnerWorkerLog;
};

const defaultDependencies: RunnerWorkerDependencies = {
  loadIdentity: loadRunnerIdentity,
  loadPrivateKey: loadRunnerPrivateKey,
  createClient: (identity, privateKey, runnerVersion) =>
    new RunnerControlPlaneClient({
      baseUrl: identity.controlPlaneUrl,
      runnerId: identity.runnerId,
      runnerVersion,
      privateKey,
    }),
  checkoutSource: checkoutRunnerSource,
  executePipeline: async () => {
    throw new Error("runner execution pipeline adapter is not configured");
  },
  removeWorkspace: async (workspace) => await rm(workspace, { recursive: true, force: true }),
  recoverCrashWorkspaces: recoverRunnerCrashWorkspaces,
  sleep: abortableSleep,
  log: () => undefined,
};

function validateManufacturingDraftWorkerOptions(options: RunnerWorkerOptions): void {
  if (!options.manufacturingDraftUpload) return;
  if ((options.artifactMode ?? "control-plane") !== "control-plane" || options.requireKicad === false) {
    throw new Error("Manufacturing draft upload requires control-plane artifacts and KiCad enforcement");
  }
}

async function validateManufacturingDraftJob(
  client: RunnerWorkerClient,
  job: RunnerClaimedJob,
  enabled: boolean | undefined,
): Promise<void> {
  if (!enabled || (!job.safeMode.enabled && !job.repository.private)) return;
  await bestEffortRelinquish(client, job, "job_error", "Draft cloud upload is refused for private or safe-mode jobs.");
  throw new Error("Manufacturing draft upload is refused for private or safe-mode jobs");
}

export function defaultRunnerWorkspaceRoot(): string {
  return path.join(os.homedir(), ".cache", "boardreadyops", "runner-workspaces");
}

export async function runRunnerWorkerOnce(
  options: RunnerWorkerOptions,
  overrides: Partial<RunnerWorkerDependencies> = {},
): Promise<RunnerWorkerResult> {
  const dependencies = { ...defaultDependencies, ...overrides };
  validateManufacturingDraftWorkerOptions(options);
  if ((options.artifactMode === "customer-managed") !== (options.customerArtifactRoot !== undefined)) {
    throw new Error(
      "customer-managed artifact mode requires --customer-artifact-root, which cannot be used with other modes",
    );
  }
  const identity = await dependencies.loadIdentity(options.identityFile);
  const privateKey = await dependencies.loadPrivateKey(identity.privateKeyPath);
  const client = dependencies.createClient(identity, privateKey, options.runnerVersion);
  const heartbeatSeconds = boundedSeconds(options.heartbeatSeconds ?? 30, "heartbeatSeconds", 5, 300);
  const workspaceRoot = runnerActiveWorkspaceRoot(
    path.resolve(options.workspaceRoot ?? defaultRunnerWorkspaceRoot()),
    identity.runnerId,
  );
  const claim = await client.claim({
    protocolVersion: 1,
    workerClass: "self_hosted",
    capabilities: identity.capabilities,
    labels: identity.labels,
  });
  if (claim.status === "empty") {
    dependencies.log("runner.claim.empty", { retry_after_seconds: claim.retryAfterSeconds });
    return { status: "empty", retryAfterSeconds: claim.retryAfterSeconds };
  }

  const job = claim.job;
  dependencies.log("runner.claim.accepted", {
    run_id: job.runId,
    execution_attempt_id: job.executionAttemptId,
    repository: `${job.repository.owner}/${job.repository.name}`,
    private: job.repository.private,
    source_mode: job.sourceMode,
  });

  await validateClaimedRunnerJob(client, job, options.signal);
  await validateManufacturingDraftJob(client, job, options.manufacturingDraftUpload);

  let workspace: string | undefined;
  let terminalPublished = false;
  const heartbeat = createHeartbeatController(client, job, heartbeatSeconds, dependencies.log);
  try {
    heartbeat.setStage("preparing_source");
    await heartbeat.pulse();
    heartbeat.assertLeaseActive();
    workspace = await dependencies.checkoutSource({
      job,
      workspaceRoot,
      ...(options.repositoryMirrorRoot === undefined ? {} : { repositoryMirrorRoot: options.repositoryMirrorRoot }),
      ...(options.signal ? { signal: options.signal } : {}),
    });
    if (options.signal?.aborted) throw new RunnerShutdownError();

    heartbeat.setStage("running");
    await heartbeat.pulse();
    heartbeat.assertLeaseActive();
    heartbeat.start();
    const execution = await dependencies.executePipeline(workspace, job, {
      requireKicad: options.requireKicad ?? true,
      ...(options.manufacturingDraftUpload ? { manufacturingDraftUpload: true } : {}),
      ...(options.signal ? { signal: options.signal } : {}),
    });
    if (options.signal?.aborted) throw new RunnerShutdownError();
    heartbeat.assertLeaseActive();

    // A detached runner claim, NOT a fabricated-goods approval.
    const drafts = execution.artifacts.filter(
      (artifact) => artifact.kind === "archive" && artifact.role === "draft-manufacturing",
    );
    if (drafts.length > 0) {
      if (
        !options.manufacturingDraftUpload ||
        execution.exitCode !== 0 ||
        execution.report?.readiness?.status !== "ready" ||
        drafts.length !== 1
      ) {
        throw new Error("draft receipt requires one explicitly enabled, passing KiCad readiness result");
      }
      const draft = drafts[0];
      if (!draft) throw new Error("draft archive was not found");
      execution.artifacts.push(
        await createManufacturingDraftReceiptArtifact({
          workspace,
          job,
          runnerId: identity.runnerId,
          privateKey,
          archive: draft,
        }),
      );
    }

    const artifactMode = options.artifactMode ?? "control-plane";
    const customerStored =
      execution.report && artifactMode === "customer-managed"
        ? await persistCustomerRunnerArtifacts({
            root: options.customerArtifactRoot ?? "",
            workspace,
            job,
            artifacts: execution.artifacts,
            ...(options.signal ? { signal: options.signal } : {}),
          })
        : 0;
    if (artifactMode === "customer-managed") {
      dependencies.log("runner.artifacts.customer_stored", {
        run_id: job.runId,
        execution_attempt_id: job.executionAttemptId,
        artifacts: customerStored,
      });
    }
    // Without a valid result report, even a zero exit code cannot authorize
    // uploading generated artifacts or publishing a successful release verdict.
    const uploadedArtifacts = execution.report
      ? await resolveExecutionArtifacts(dependencies, client, job, execution, artifactMode, heartbeat, workspace)
      : [];

    heartbeat.setStage("reporting");
    await heartbeat.pulse();
    heartbeat.assertLeaseActive();
    const result = terminalResultFromExecution(job, execution, uploadedArtifacts, artifactMode, customerStored);
    const request: RunnerTerminalResultRequest = {
      protocolVersion: 1,
      runId: job.runId,
      executionAttemptId: job.executionAttemptId,
      leaseId: job.leaseId,
      leaseToken: job.leaseToken,
      result,
    };
    await client.publishTerminalResult(request);
    terminalPublished = true;
    dependencies.log("runner.result.published", {
      run_id: job.runId,
      execution_attempt_id: job.executionAttemptId,
      decision: result.decision,
      artifacts: result.artifacts.length,
      findings: result.findings.length,
    });
    return {
      status: "completed",
      runId: job.runId,
      executionAttemptId: job.executionAttemptId,
      decision: result.decision ?? "error",
    };
  } catch (error) {
    throw await handleRunnerExecutionFailure(client, job, error, options.signal, terminalPublished);
  } finally {
    await heartbeat.stop();
    await cleanupRunnerWorkspace(dependencies, job, workspace, options.keepWorkspace);
  }
}

async function validateClaimedRunnerJob(
  client: RunnerWorkerClient,
  job: RunnerClaimedJob,
  signal?: AbortSignal,
): Promise<void> {
  if (job.sourceMode !== "customer_checkout") {
    await bestEffortRelinquish(
      client,
      job,
      "job_error",
      "Self-hosted runner refused a non-customer checkout assignment.",
    );
    throw new Error("self-hosted runner received a source assignment that would cross the managed source boundary");
  }
  if (signal?.aborted) {
    await bestEffortRelinquish(client, job, "shutdown", "Runner stopped before source checkout.");
    throw new Error("runner shutdown requested before job execution");
  }
}

async function resolveExecutionArtifacts(
  dependencies: RunnerWorkerDependencies,
  client: RunnerWorkerClient,
  job: RunnerClaimedJob,
  execution: RunnerExecutionOutput,
  artifactMode: RunnerArtifactMode,
  heartbeat: ReturnType<typeof createHeartbeatController>,
  workspace: string,
): Promise<ReleaseRunResult["artifacts"]> {
  if (job.safeMode.enabled || artifactMode !== "control-plane") {
    if (execution.artifacts.length > 0) {
      dependencies.log("runner.artifacts.suppressed", {
        run_id: job.runId,
        execution_attempt_id: job.executionAttemptId,
        artifacts: execution.artifacts.length,
        artifact_mode: artifactMode,
        safe_mode_reasons: [...job.safeMode.reasons],
      });
    }
    return [];
  }

  heartbeat.setStage("uploading_artifacts");
  await heartbeat.pulse();
  heartbeat.assertLeaseActive();
  const uploadedArtifacts = await publishArtifacts(client, job, execution.artifacts, workspace);
  heartbeat.assertLeaseActive();
  return uploadedArtifacts;
}

async function handleRunnerExecutionFailure(
  client: RunnerWorkerClient,
  job: RunnerClaimedJob,
  error: unknown,
  signal: AbortSignal | undefined,
  terminalPublished: boolean,
): Promise<unknown> {
  const shutdown = error instanceof RunnerShutdownError || signal?.aborted === true;
  const reportedError = shutdown && !(error instanceof RunnerShutdownError) ? new RunnerShutdownError() : error;
  if (!terminalPublished) {
    // Unexpected local errors can include customer paths, Git diagnostics or credentials.
    // Keep the original error on the runner; send only a bounded, actionable status.
    await bestEffortRelinquish(
      client,
      job,
      shutdown ? "shutdown" : "job_error",
      shutdown ? "runner shutdown requested" : "Runner job failed. Inspect the customer runner locally.",
    );
  }
  return reportedError;
}

async function cleanupRunnerWorkspace(
  dependencies: RunnerWorkerDependencies,
  job: RunnerClaimedJob,
  workspace: string | undefined,
  keepWorkspace: boolean | undefined,
): Promise<void> {
  if (!workspace || (!job.safeMode.enabled && keepWorkspace === true)) return;
  if (job.safeMode.enabled && keepWorkspace === true) {
    dependencies.log("runner.workspace.retention_overridden", {
      run_id: job.runId,
      execution_attempt_id: job.executionAttemptId,
      safe_mode_reasons: [...job.safeMode.reasons],
    });
  }
  await dependencies.removeWorkspace(workspace);
}

export async function serveRunnerWorker(
  options: RunnerWorkerOptions,
  overrides: Partial<RunnerWorkerDependencies> = {},
): Promise<void> {
  const dependencies = { ...defaultDependencies, ...overrides };
  const pollSeconds = boundedSeconds(options.pollSeconds ?? 15, "pollSeconds", 1, 300);
  const identity = await dependencies.loadIdentity(options.identityFile);
  if (options.signal?.aborted) return;
  const recovered = await dependencies.recoverCrashWorkspaces(
    path.resolve(options.workspaceRoot ?? defaultRunnerWorkspaceRoot()),
    identity.runnerId,
  );
  if (recovered > 0) {
    dependencies.log("runner.workspace.crash_recovery_cleanup", { workspaces_removed: recovered });
  }
  while (!options.signal?.aborted) {
    try {
      const result = await runRunnerWorkerOnce(options, dependencies);
      if (result.status === "empty") {
        await dependencies.sleep(Math.max(pollSeconds, result.retryAfterSeconds) * 1000, options.signal);
      }
    } catch (error) {
      if (options.signal?.aborted || error instanceof RunnerShutdownError) return;
      dependencies.log("runner.loop.error", { error: sanitizedErrorMessage(error) });
      await dependencies.sleep(pollSeconds * 1000, options.signal).catch(() => undefined);
    }
  }
}

function createHeartbeatController(
  client: RunnerWorkerClient,
  job: RunnerClaimedJob,
  heartbeatSeconds: number,
  log: RunnerWorkerLog,
) {
  let stage: RunnerLeaseHeartbeatRequest["stage"] = "claimed";
  let timer: NodeJS.Timeout | undefined;
  let inFlight: Promise<void> = Promise.resolve();
  let leaseLost: string | undefined;

  const pulse = async () => {
    inFlight = inFlight.then(async () => {
      if (leaseLost) return;
      try {
        const response = await client.heartbeat({
          protocolVersion: 1,
          runId: job.runId,
          executionAttemptId: job.executionAttemptId,
          leaseId: job.leaseId,
          leaseToken: job.leaseToken,
          stage,
        });
        if (response.status !== "active") {
          leaseLost = response.status;
          log("runner.lease.closed", { run_id: job.runId, status: response.status });
        }
      } catch (error) {
        log("runner.heartbeat.error", { run_id: job.runId, error: sanitizedErrorMessage(error) });
      }
    });
    await inFlight;
  };

  return {
    setStage(value: RunnerLeaseHeartbeatRequest["stage"]) {
      stage = value;
    },
    pulse,
    start() {
      if (timer) return;
      timer = setInterval(() => void pulse(), heartbeatSeconds * 1000);
      timer.unref?.();
    },
    assertLeaseActive() {
      if (leaseLost) throw new Error(`runner lease is no longer active: ${leaseLost}`);
    },
    async stop() {
      if (timer) clearInterval(timer);
      timer = undefined;
      await inFlight;
    },
  };
}

async function publishArtifacts(
  client: RunnerWorkerClient,
  job: RunnerClaimedJob,
  artifacts: readonly RunnerExecutionArtifact[],
  workspace: string,
): Promise<ReleaseRunResult["artifacts"]> {
  if (artifacts.length === 0) return [];
  // Pipeline output is not an authorization to upload arbitrary local files.
  // Resolve and verify every artifact before requesting any upload capability.
  const workspacePath = await realpath(workspace);
  const validatedArtifacts = await Promise.all(
    artifacts.map(async (artifact) => {
      await assertRunnerWorkspaceDirectories(path.dirname(path.resolve(artifact.filePath)));
      const actualPath = await realpath(artifact.filePath);
      const relative = path.relative(workspacePath, actualPath);
      if (relative === "" || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
        throw new Error("runner cloud artifact escaped the source workspace");
      }
      const info = await lstat(artifact.filePath);
      if (!info.isFile() || info.isSymbolicLink()) {
        throw new Error("runner cloud artifact is not a regular non-symlink file");
      }
      return { ...artifact, filePath: actualPath };
    }),
  );
  const request: RunnerArtifactCapabilityRequest = {
    protocolVersion: 1,
    runId: job.runId,
    executionAttemptId: job.executionAttemptId,
    leaseId: job.leaseId,
    leaseToken: job.leaseToken,
    artifacts: validatedArtifacts.map((artifact) => ({
      kind: artifact.kind,
      name: artifact.name,
      role: artifact.role,
      bytes: artifact.bytes,
      sha256: artifact.sha256,
      contentType: artifact.contentType ?? "application/octet-stream",
    })),
  };
  const capabilities = await client.issueArtifactCapabilities(request);
  if (capabilities.uploads.length !== artifacts.length) {
    throw new Error("artifact capability response did not match the artifact declaration count");
  }
  const published: ReleaseRunResult["artifacts"] = [];
  for (const [index, artifact] of validatedArtifacts.entries()) {
    const capability = capabilities.uploads[index];
    if (capability?.maximumBytes !== artifact.bytes) {
      throw new Error("artifact capability did not match the declared artifact size");
    }
    await client.uploadArtifact(capability.uploadUrl, artifact.filePath, capability.maximumBytes, artifact.sha256);
    published.push({
      kind: artifact.kind,
      name: artifact.name,
      role: artifact.role,
      bytes: artifact.bytes,
      sha256: artifact.sha256,
      contentType: artifact.contentType ?? "application/octet-stream",
      storagePath: capability.storagePath,
    });
  }
  return published;
}

/**
 * Applies the release-run contract's bounds to reported BOMs.
 *
 * The contract caps boards per run and components per board, and rejects a component whose
 * reference is empty. Trimming here keeps a large workspace from failing the whole callback
 * on a schema violation the runner can resolve itself.
 */
/**
 * Applies the contract's bounds to the reported firmware dependencies.
 *
 * Trimming here rather than failing the callback, for the same reason as boundedBoms: a large
 * tree must not lose an otherwise-complete result to a schema bound the runner can resolve.
 *
 * An identifier is dropped along with `searchable` rather than independently -- the contract
 * refuses a searchable dependency with no identifier, and an unsearchable one that carries one,
 * because the value of the distinction is that the two can never disagree.
 */
function boundedFirmware(
  firmware: NonNullable<ReleaseRunResult["firmware"]>,
): NonNullable<ReleaseRunResult["firmware"]> {
  return {
    dependencies: firmware.dependencies.slice(0, 2000).map((dependency) => ({
      ...dependency,
      name: dependency.name.slice(0, 256),
      manifestPath: dependency.manifestPath.slice(0, 1024),
    })),
    warnings: firmware.warnings.slice(0, 200).map((warning) => warning.slice(0, 1024)),
  };
}

function boundedBoms(boms: NonNullable<ReleaseRunResult["boms"]>): NonNullable<ReleaseRunResult["boms"]> {
  return boms.slice(0, 50).map((bom) => ({
    project: bom.project.slice(0, 1024),
    ...(bom.releaseMode ? { releaseMode: bom.releaseMode } : {}),
    components: bom.components
      .filter((component) => component.reference.trim().length > 0)
      .slice(0, 5000)
      .map((component) => ({
        ...component,
        reference: component.reference.slice(0, 64),
      })),
  }));
}

const wireFindingFingerprintPattern = /^[0-9a-f]{64}$/u;

/**
 * A plugin finding may set an arbitrary custom `fingerprint` (no format constraint in
 * `@boardreadyops/plugin-sdk`), while the wire schema expects the sha256-hex digest
 * `fingerprintFor()` produces. Rather than reject the whole result on a non-conforming
 * value, the fingerprint is silently omitted — the same result as before this field
 * existed on the wire at all, so a plugin with a custom fingerprint keeps working.
 */
function wireFingerprint(fingerprint: string): string | undefined {
  return wireFindingFingerprintPattern.test(fingerprint) ? fingerprint : undefined;
}

function terminalResultFromExecution(
  job: RunnerClaimedJob,
  execution: RunnerExecutionOutput,
  artifacts: ReleaseRunResult["artifacts"],
  artifactMode: RunnerArtifactMode,
  customerStored = 0,
): ReleaseRunResult {
  const completed =
    execution.report !== undefined &&
    (execution.exitCode === 0 || execution.exitCode === 1 || execution.exitCode === 5);
  const decision = execution.report ? decisionFromExitCode(execution.exitCode) : "error";
  const findings = execution.report
    ? execution.report.findings.slice(0, 500).map((finding) => {
        const severity = finding.severity === "critical" ? ("error" as const) : finding.severity;
        const localFingerprint = wireFingerprint(finding.fingerprint);
        const legacyIdentity = localFingerprint
          ? undefined
          : legacyLibraryFindingIdentityPayload(
              finding.ruleId,
              severity,
              finding.message.slice(0, 4000),
              finding.resource.path?.slice(0, 1024),
            );
        const fingerprint =
          localFingerprint ?? (legacyIdentity ? createHash("sha256").update(legacyIdentity).digest("hex") : undefined);
        const metadata = cloudFindingMetadata(finding.ruleId, finding.message, finding.resource.path, finding.project);
        return {
          ruleId: finding.ruleId.slice(0, 256),
          severity,
          message: metadata.message.slice(0, 4000),
          ...(metadata.path ? { path: metadata.path.slice(0, 1024) } : {}),
          ...(metadata.project ? { project: metadata.project.slice(0, 1024) } : {}),
          ...(fingerprint ? { fingerprint } : {}),
          ...(finding.startLine !== undefined ? { startLine: finding.startLine } : {}),
          ...(finding.endLine !== undefined ? { endLine: finding.endLine } : {}),
          ...(finding.startColumn !== undefined ? { startColumn: finding.startColumn } : {}),
          ...(finding.endColumn !== undefined ? { endColumn: finding.endColumn } : {}),
        };
      })
    : [
        {
          ruleId: "runner.execution",
          severity: "error" as const,
          message: `BoardReadyOps runner exited with code ${execution.exitCode} before producing a result report.`,
        },
      ];
  const summary = execution.report?.summary;
  return releaseRunResultSchema.parse({
    version: 1,
    executionAttemptId: job.executionAttemptId,
    status: completed ? "completed" : "failed",
    decision,
    findings,
    artifacts,
    metrics: {
      exit_code: execution.exitCode,
      findings_total: summary?.total ?? findings.length,
      findings_critical: summary?.critical ?? 0,
      findings_high: summary?.high ?? 0,
      findings_medium: summary?.medium ?? 0,
      findings_low: summary?.low ?? 0,
      findings_info: summary?.info ?? 0,
      artifact_mode_metadata_only: artifactMode === "metadata-only" ? 1 : 0,
      ...(artifactMode === "customer-managed"
        ? { artifact_mode_customer_managed: 1, artifacts_customer_stored: customerStored }
        : {}),
      artifacts_generated: execution.artifacts.length,
      artifacts_uploaded: artifacts.length,
      artifacts_suppressed: Math.max(0, execution.artifacts.length - artifacts.length),
      ...(execution.report?.readiness ? { readiness_score: execution.report.readiness.score } : {}),
    },
    ...(execution.report?.ruleProfile ? { ruleProfile: execution.report.ruleProfile } : {}),
    ...(execution.report?.readiness ? { readiness: execution.report.readiness } : {}),
    ...(execution.report?.waivers ? { waivers: execution.report.waivers } : {}),
    ...(execution.report?.hardwareImpact
      ? {
          hardwareImpact: {
            ...execution.report.hardwareImpact,
            evidence: execution.report.hardwareImpact.evidence.map(cloudFindingEvidenceMetadata),
          },
        }
      : {}),
    // Spread an empty object when there is nothing to report so `boms` stays absent rather
    // than becoming [], which would change the terminal result digest for every legacy run.
    ...(execution.report?.boms?.length ? { boms: boundedBoms(execution.report.boms) } : {}),
    // Absent rather than an empty object when the project has no firmware, so the terminal
    // result digest of a hardware-only run is unchanged.
    ...(execution.report?.firmware?.dependencies.length
      ? { firmware: boundedFirmware(execution.report.firmware) }
      : {}),
    reportLinks: [],
  });
}

async function bestEffortRelinquish(
  client: RunnerWorkerClient,
  job: RunnerClaimedJob,
  reason: RunnerLeaseRelinquishRequest["reason"],
  message: string,
): Promise<void> {
  await client
    .relinquish({
      protocolVersion: 1,
      runId: job.runId,
      executionAttemptId: job.executionAttemptId,
      leaseId: job.leaseId,
      leaseToken: job.leaseToken,
      reason,
      message: message.slice(0, 1000),
    })
    .catch(() => undefined);
}

function runnerActiveWorkspaceRoot(workspaceRoot: string, runnerId: string): string {
  return path.join(path.resolve(workspaceRoot), ".boardreadyops-active", runnerId);
}

async function recoverRunnerCrashWorkspaces(workspaceRoot: string, runnerId: string): Promise<number> {
  const root = path.resolve(workspaceRoot);
  // lstat on a nested namespace follows any symlinked ancestor. Reject such
  // roots before enumerating or recursively removing crash leftovers.
  await assertRunnerWorkspaceDirectories(root);
  const namespace = path.join(root, ".boardreadyops-active");
  const namespaceInfo = await lstat(namespace).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return undefined;
    throw error;
  });
  if (!namespaceInfo) return 0;
  if (namespaceInfo.isSymbolicLink() || !namespaceInfo.isDirectory()) {
    throw new Error("runner active workspace namespace is not a regular directory");
  }

  const activeRoot = runnerActiveWorkspaceRoot(root, runnerId);
  const activeInfo = await lstat(activeRoot).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return undefined;
    throw error;
  });
  if (!activeInfo) return 0;
  if (activeInfo.isSymbolicLink() || !activeInfo.isDirectory()) {
    throw new Error("runner identity workspace namespace is not a regular directory");
  }
  const entries = await readdir(activeRoot);
  await rm(activeRoot, { recursive: true, force: true });
  return entries.length;
}

function boundedSeconds(value: number, name: string, minimum: number, maximum: number): number {
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${name} must be an integer from ${minimum} through ${maximum}`);
  }
  return value;
}

function decisionFromExitCode(exitCode: number): "pass" | "fail" | "error" {
  if (exitCode === 0) return "pass";
  if (exitCode === 1 || exitCode === 5) return "fail";
  return "error";
}

function sanitizedErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const sanitized = Array.from(message, (character) => {
    const code = character.codePointAt(0) ?? 0;
    return code < 32 || code === 127 ? " " : character;
  }).join("");
  return sanitized.slice(0, 1000) || "Runner job failed.";
}

async function abortableSleep(milliseconds: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) throw new RunnerShutdownError();
  await new Promise<void>((resolve, reject) => {
    const cleanup = () => signal?.removeEventListener("abort", abort);
    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, milliseconds);
    const abort = () => {
      clearTimeout(timer);
      cleanup();
      reject(new RunnerShutdownError());
    };
    signal?.addEventListener("abort", abort, { once: true });
  });
}

class RunnerShutdownError extends Error {
  constructor() {
    super("runner shutdown requested");
    this.name = "RunnerShutdownError";
  }
}
