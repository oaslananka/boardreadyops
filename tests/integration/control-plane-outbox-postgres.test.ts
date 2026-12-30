import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { processControlPlaneOutboxEffect } from "../../apps/web/lib/control-plane-outbox-worker.js";
import { runClaimedOutboxBatch } from "../../apps/web/lib/neon-production-outbox.js";
import {
  type ControlPlaneOutboxEffectType,
  type ControlPlaneOutboxPayload,
  createSqlControlPlaneOutboxStore,
} from "../../packages/db/src/control-plane-outbox-store.js";
import type { SqlQueryExecutor } from "../../packages/db/src/lifecycle-store.js";
import { createPgQueryExecutor } from "../../packages/db/src/pg-executor.js";
import { getPostgresTestConnectionString } from "../../scripts/postgres-test-contract.mjs";

const connectionString = getPostgresTestConnectionString();
const describeDatabase = connectionString ? describe : describe.skip;
const executor = connectionString ? createPgQueryExecutor({ connectionString, max: 8 }) : undefined;
const testPrefix = `outbox-test-${randomUUID()}`;
const externalIdSeed = Number.parseInt(randomUUID().replaceAll("-", "").slice(0, 12), 16);
let externalIdOffset = 0;

const action = {
  type: "release_run.enqueue" as const,
  installation: { id: 123 },
  repository: {
    id: 456,
    owner: "octo",
    name: "repo",
    fullName: "octo/repo",
    private: false,
    defaultBranch: "main",
  },
  commitSha: "a".repeat(40),
  ref: "refs/pull/1/head",
  pullRequestNumber: 1,
  pullRequestDraft: false,
  pullRequestFromFork: false,
  triggerKind: "pr" as const,
};

function at(offsetSeconds: number): Date {
  return new Date(Date.now() + offsetSeconds * 1000);
}

function database() {
  if (!executor) throw new Error("DATABASE_URL is required");
  return executor;
}

function rows(result: unknown): Record<string, unknown>[] {
  if (typeof result !== "object" || result === null || !("rows" in result)) return [];
  const value = (result as { rows?: unknown }).rows;
  return Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
}

function store(now: Date, leaseSeconds = 60) {
  return createSqlControlPlaneOutboxStore(database(), {
    now: () => now,
    leaseSeconds,
    retryBaseSeconds: 1,
  });
}

function payload(
  effectType: ControlPlaneOutboxEffectType,
  id: string,
  executionAttemptId = randomUUID(),
  commitSha = action.commitSha,
): ControlPlaneOutboxPayload {
  if (effectType === "github.check_run.create") {
    return {
      version: 1,
      type: effectType,
      action,
      runId: `run-${id}`,
      idempotencyKey: `release-${id}`,
    };
  }
  if (effectType === "github.check_run.complete") {
    return {
      version: 1,
      type: effectType,
      input: {
        installationId: 123,
        repositoryOwner: "octo",
        repositoryName: "repo",
        checkRunId: 789,
        runId: `run-${id}`,
        conclusion: "success",
        title: "ready",
        summary: "ready",
      },
    };
  }
  return {
    version: 1,
    type: effectType,
    input: {
      action: { ...action, commitSha },
      runId: `run-${id}`,
      idempotencyKey: `release-${id}`,
      githubCheckRunId: 789,
      executionAttemptId,
    },
  };
}

async function createCheckRunBinding(id: string): Promise<string> {
  externalIdOffset += 2;
  const installationId = `${testPrefix}-installation-${id}`;
  const repositoryId = `${testPrefix}-repository-${id}`;
  const runId = `run-${id}`;
  const now = at(0).toISOString();
  await database().query(
    `insert into installations (
       id, github_installation_id, account_login, account_type, plan_tier
     ) values ($1, $2::bigint, $3, 'Organization', 'enterprise')`,
    [installationId, externalIdSeed + externalIdOffset, `${testPrefix}-${id}`],
  );
  await database().query(
    `insert into repositories (
       id, installation_id, github_repo_id, owner, name, private, default_branch
     ) values ($1, $2, $3::bigint, 'octo', $4, false, 'main')`,
    [repositoryId, installationId, externalIdSeed + externalIdOffset + 1, `repo-${id}`],
  );
  await database().query(
    `insert into release_runs (
       id, repository_id, idempotency_key, commit_sha, ref, trigger_kind,
       status, started_at
     ) values (
       $1, $2, $3, $4, 'refs/heads/main', 'push',
       'queued', $5::timestamptz
     )`,
    [runId, repositoryId, `${testPrefix}:${runId}`, "a".repeat(40), now],
  );
  return runId;
}

async function createWorkflowDispatchBinding(
  id: string,
  executionAttemptId: string,
  existingRepositoryId?: string,
  commitSha = "a".repeat(40),
): Promise<string> {
  externalIdOffset += 2;
  const installationId = `${testPrefix}-installation-${id}`;
  const repositoryId = existingRepositoryId ?? `${testPrefix}-repository-${id}`;
  const runId = `run-${id}`;
  const now = at(0).toISOString();
  if (!existingRepositoryId) {
    await database().query(
      `insert into installations (
         id, github_installation_id, account_login, account_type, plan_tier
       ) values ($1, $2::bigint, $3, 'Organization', 'enterprise')`,
      [installationId, externalIdSeed + externalIdOffset, `${testPrefix}-${id}`],
    );
    await database().query(
      `insert into repositories (
         id, installation_id, github_repo_id, owner, name, private, default_branch
       ) values ($1, $2, $3::bigint, 'octo', $4, false, 'main')`,
      [repositoryId, installationId, externalIdSeed + externalIdOffset + 1, `repo-${id}`],
    );
  }
  await database().query(
    `insert into release_runs (
       id, repository_id, idempotency_key, commit_sha, ref, trigger_kind,
       status, started_at, execution_attempt_id, execution_attempt_started_at
     ) values (
       $1, $2, $3, $4, 'refs/heads/main', 'push',
       'queued', $5::timestamptz, $6, $5::timestamptz
     )`,
    [runId, repositoryId, `${testPrefix}:${runId}`, commitSha, now, executionAttemptId],
  );
  await database().query(
    `insert into release_run_attempts (
       id, run_id, attempt_number, status, created_at, dispatch_requested_at
     ) values ($1, $2, 1, 'dispatching', $3::timestamptz, $3::timestamptz)`,
    [executionAttemptId, runId, now],
  );
  return runId;
}

async function insertEffect(
  input: {
    effectType?: ControlPlaneOutboxEffectType;
    status?: "available" | "leased";
    attemptCount?: number;
    maxAttempts?: number;
    leaseOwner?: string;
    leaseExpiresAt?: Date;
    deliveryStartedAt?: Date;
    availableAt?: Date;
    repositoryId?: string;
    commitSha?: string;
  } = {},
): Promise<string> {
  const id = `${testPrefix}-${randomUUID()}`;
  const effectType = input.effectType ?? "github.check_run.create";
  const status = input.status ?? "available";
  const now = input.availableAt ?? at(0);
  const executionAttemptId = effectType === "github.workflow.dispatch" ? randomUUID() : null;
  let releaseRunId: string | null = null;
  if (executionAttemptId) {
    releaseRunId = await createWorkflowDispatchBinding(id, executionAttemptId, input.repositoryId, input.commitSha);
  } else if (effectType === "github.check_run.create") {
    releaseRunId = await createCheckRunBinding(id);
  }
  await database().query(
    `insert into control_plane_outbox (
       id, release_run_id, execution_attempt_id, effect_type, payload_version,
       idempotency_key, payload, priority, status, available_at, attempt_count,
       max_attempts, lease_owner, lease_expires_at, created_at, delivery_started_at
     ) values (
       $1, $2, $3, $4, 1,
       $5, $6::jsonb, 100, $7, $8::timestamptz, $9,
       $10, $11, $12::timestamptz, $13::timestamptz, $14::timestamptz
     )`,
    [
      id,
      releaseRunId,
      executionAttemptId,
      effectType,
      `${testPrefix}:${id}`,
      JSON.stringify(payload(effectType, id, executionAttemptId ?? undefined, input.commitSha)),
      status,
      now.toISOString(),
      input.attemptCount ?? 0,
      input.maxAttempts ?? 8,
      status === "leased" ? (input.leaseOwner ?? `${testPrefix}-old-worker`) : null,
      status === "leased" ? (input.leaseExpiresAt ?? at(60)).toISOString() : null,
      now.toISOString(),
      input.deliveryStartedAt?.toISOString() ?? null,
    ],
  );
  return id;
}

async function supersedeDispatch(
  outboxId: string,
  now: Date,
  queryExecutor: SqlQueryExecutor = database(),
): Promise<void> {
  const current = rows(
    await queryExecutor.query(
      `select r.id, r.status, r.version, r.execution_attempt_id
       from control_plane_outbox o join release_runs r on r.id = o.release_run_id
      where o.id = $1`,
      [outboxId],
    ),
  )[0];
  const result = rows(
    await queryExecutor.query(
      `select transition_outcome from boardreadyops_supersede_release_run_state(
       $1, $2, $3::bigint, $4, 'newer_commit', $5::timestamptz
     )`,
      [current?.id, current?.status, current?.version, current?.execution_attempt_id, now.toISOString()],
    ),
  )[0];
  expect(result?.transition_outcome).toBe("applied");
}

async function cleanup(): Promise<void> {
  if (!executor) return;
  await executor.query("delete from control_plane_outbox where id like $1", [`${testPrefix}%`]);
  await executor.query("delete from installations where account_login like $1", [`${testPrefix}%`]);
}

beforeEach(cleanup);
afterAll(async () => {
  await cleanup();
  await executor?.close();
});

describeDatabase("control-plane PostgreSQL transactional outbox", () => {
  it("allows only one worker to claim one available effect", async () => {
    const now = at(10);
    const outboxId = await insertEffect({ availableAt: now });

    const [first, second] = await Promise.all([
      store(now).claimEffects({ workerId: `${testPrefix}-worker-a`, limit: 1 }),
      store(now).claimEffects({ workerId: `${testPrefix}-worker-b`, limit: 1 }),
    ]);

    expect([first.length, second.length].sort()).toEqual([0, 1]);
    expect((first[0] ?? second[0])?.outboxId).toBe(outboxId);
  });

  it("recovers an expired idempotent lease and rejects stale completion", async () => {
    const expiredAt = at(20);
    const recoveryAt = new Date(expiredAt.valueOf() + 2000);
    const outboxId = await insertEffect({
      status: "leased",
      attemptCount: 1,
      leaseOwner: `${testPrefix}-expired-worker`,
      leaseExpiresAt: new Date(expiredAt.valueOf() + 1000),
      availableAt: expiredAt,
    });

    const recovered = await store(recoveryAt).claimEffects({ workerId: `${testPrefix}-recovery-worker` });
    expect(recovered).toHaveLength(1);
    expect(recovered[0]).toMatchObject({ outboxId, attemptCount: 2 });
    await expect(
      store(recoveryAt).completeEffect({
        outboxId,
        workerId: `${testPrefix}-expired-worker`,
      }),
    ).resolves.toBe("stale");
    await expect(
      store(recoveryAt).completeEffect({
        outboxId,
        workerId: `${testPrefix}-recovery-worker`,
        externalResult: { githubCheckRunId: 789 },
      }),
    ).resolves.toBe("completed");
  });

  it("quarantines an uncertain workflow dispatch instead of replaying it", async () => {
    const leasedAt = at(30);
    const recoveryAt = new Date(leasedAt.valueOf() + 2000);
    const outboxId = await insertEffect({
      effectType: "github.workflow.dispatch",
      status: "leased",
      attemptCount: 1,
      leaseOwner: `${testPrefix}-dispatch-worker`,
      leaseExpiresAt: new Date(leasedAt.valueOf() + 1000),
      deliveryStartedAt: leasedAt,
      availableAt: leasedAt,
    });

    await expect(store(recoveryAt).claimEffects({ workerId: `${testPrefix}-recovery-worker` })).resolves.toEqual([]);
    const state = rows(
      await database().query(
        "select status, completed_at is not null as terminal from control_plane_outbox where id = $1",
        [outboxId],
      ),
    )[0];
    expect(state).toEqual({ status: "reconciliation_required", terminal: true });
    await expect(store(recoveryAt).replayEffect({ outboxId })).resolves.toBe("not_replayable");
  });

  it("dead-letters at the bounded attempt limit and supports explicit replay", async () => {
    const now = at(40);
    const outboxId = await insertEffect({ maxAttempts: 1, availableAt: now });
    const claimed = await store(now).claimEffects({ workerId: `${testPrefix}-worker` });
    expect(claimed[0]?.attemptCount).toBe(1);

    await expect(
      store(now).failEffect({
        outboxId,
        workerId: `${testPrefix}-worker`,
        attemptCount: 1,
        errorClass: "SyntheticFailure",
        errorMessage: "bounded failure",
      }),
    ).resolves.toBe("dead_letter");
    await expect(store(now).replayEffect({ outboxId })).resolves.toBe("replayed");
    await expect(
      store(new Date(now.valueOf() + 1000)).claimEffects({ workerId: `${testPrefix}-replayed-worker` }),
    ).resolves.toHaveLength(1);
  });

  it.each(["before_claim", "after_claim"] as const)(
    "retires a never-delivered superseded workflow %s without a GitHub request or readiness success",
    async (phase) => {
      const now = at(5);
      const outboxId = await insertEffect({ effectType: "github.workflow.dispatch", availableAt: now });
      const workerId = `${testPrefix}-obsolete-worker`;
      const outbox = store(now);
      if (phase === "before_claim") await supersedeDispatch(outboxId, now);
      const claimed = await outbox.claimEffects({ workerId, limit: 1 });
      expect(claimed).toHaveLength(1);
      if (phase === "after_claim") await supersedeDispatch(outboxId, now);
      const dispatch = vi.fn(async () => ({ workflowDispatchId: "never" }));
      const effect = claimed[0];
      if (!effect) throw new Error("expected exactly one claimed workflow effect");
      const result = await processControlPlaneOutboxEffect(effect, {
        workerId,
        outbox,
        dispatchMode: "github-actions",
        checkRuns: {
          ensurePullRequestCheckRun: async () => ({ id: 789 }),
          completeCheckRun: async () => undefined,
        },
        workflowDispatch: { dispatchReleaseRunWorkflow: dispatch },
      });
      expect(result.status).toBe("stale");
      expect(dispatch).not.toHaveBeenCalled();
      const state = rows(
        await database().query(
          `select o.status as effect_status, o.external_result, o.delivery_started_at,
                o.lease_owner, r.status as run_status, a.status as attempt_status
           from control_plane_outbox o join release_runs r on r.id = o.release_run_id
           join release_run_attempts a on a.id = o.execution_attempt_id
          where o.id = $1`,
          [outboxId],
        ),
      )[0];
      expect(state).toMatchObject({
        effect_status: "completed",
        external_result: { disposition: "skipped_superseded_before_dispatch", deliveryAttempted: false },
        delivery_started_at: null,
        lease_owner: null,
        run_status: "superseded",
        attempt_status: "superseded",
      });
      await expect(outbox.markDeliveryStarted({ outboxId, workerId })).resolves.toBe("stale");
      await expect(outbox.claimEffects({ workerId, limit: 1 })).resolves.toEqual([]);
      await expect(outbox.replayEffect({ outboxId })).resolves.toBe("not_replayable");
    },
  );

  it("does not retire or resend a delivery that crossed the boundary before supersession", async () => {
    const now = at(10);
    const outboxId = await insertEffect({ effectType: "github.workflow.dispatch", availableAt: now });
    const workerId = `${testPrefix}-inflight-worker`;
    const outbox = store(now, 1);
    const [effect] = await outbox.claimEffects({ workerId });
    if (!effect) throw new Error("expected an in-flight workflow effect");
    await expect(outbox.markDeliveryStarted({ outboxId, workerId })).resolves.toBe("started");
    await supersedeDispatch(outboxId, now);
    await expect(outbox.markDeliveryStarted({ outboxId, workerId })).resolves.toBe("stale");
    await expect(
      outbox.completeWorkflowDispatchEffect({
        effect,
        workerId,
        workflowDispatchId: "already-crossed-boundary",
      }),
    ).resolves.toBe("stale");
    const row = rows(
      await database().query(
        "select status, delivery_started_at is not null as started, external_result from control_plane_outbox where id = $1",
        [outboxId],
      ),
    )[0];
    expect(row).toEqual({ status: "leased", started: true, external_result: null });
    const recovery = store(new Date(now.valueOf() + 2000));
    await expect(recovery.claimEffects({ workerId: `${testPrefix}-recovery` })).resolves.toEqual([]);
    expect(
      rows(await database().query("select status from control_plane_outbox where id = $1", [outboxId]))[0],
    ).toEqual({ status: "reconciliation_required" });
  });

  it.each(["supersede_first", "delivery_first"] as const)(
    "serializes concurrent supersession and delivery start (%s)",
    async (order) => {
      const now = at(10),
        workerId = `${testPrefix}-race-worker`;
      const outboxId = await insertEffect({ effectType: "github.workflow.dispatch", availableAt: now });
      const outbox = store(now);
      await outbox.claimEffects({ workerId });
      const release = Promise.withResolvers<void>();
      const firstReady = Promise.withResolvers<number>();
      const secondReady = Promise.withResolvers<number>();
      const backendPid = async (tx: SqlQueryExecutor): Promise<number> => {
        const pid = Number(rows(await tx.query("select pg_backend_pid() as pid"))[0]?.pid);
        if (!Number.isSafeInteger(pid) || pid <= 0) throw new Error("expected a PostgreSQL backend pid");
        return pid;
      };
      const mark = async (tx: SqlQueryExecutor): Promise<unknown> =>
        rows(
          await tx.query(
            "select boardreadyops_mark_control_plane_outbox_delivery_started($1,$2,$3::timestamptz) as outcome",
            [outboxId, workerId, now.toISOString()],
          ),
        )[0]?.outcome;
      const first = database().withTransaction(
        async (tx) => {
          const pid = await backendPid(tx);
          if (order === "supersede_first") await supersedeDispatch(outboxId, now, tx);
          else expect(await mark(tx)).toBe("started");
          firstReady.resolve(pid);
          await release.promise;
        },
        { statementTimeoutMs: 5000 },
      );
      let second: Promise<unknown> | undefined;
      try {
        const firstPid = await Promise.race([
          firstReady.promise,
          first.then(() => {
            throw new Error("first transaction exited before locking");
          }),
        ]);
        second = database().withTransaction(
          async (tx) => {
            secondReady.resolve(await backendPid(tx));
            return order === "supersede_first" ? mark(tx) : supersedeDispatch(outboxId, now, tx);
          },
          { statementTimeoutMs: 5000 },
        );
        const secondPid = await Promise.race([
          secondReady.promise,
          second.then(() => {
            throw new Error("second transaction exited before observing its backend");
          }),
        ]);
        expect(firstPid).not.toBe(secondPid);
        // Observe the actual blocked backend, not merely Promise initiation. A third
        // connection proves the first transaction owns the lock the second needs.
        let blocked = false;
        const until = Date.now() + 2000;
        do {
          blocked =
            rows(
              await database().query("select $2::integer = any(pg_blocking_pids($1::integer)) as blocked", [
                secondPid,
                firstPid,
              ]),
            )[0]?.blocked === true;
          if (!blocked) await delay(20);
        } while (!blocked && Date.now() < until);
        expect(blocked).toBe(true);
      } finally {
        release.resolve();
        // Also release and settle both transactions on a failed assertion, so cleanup
        // never hangs on our deliberately held database locks.
        await Promise.allSettled(second ? [first, second] : [first]);
      }
      await first;
      if (!second) throw new Error("second transaction did not start");
      if (order === "supersede_first") await expect(second).resolves.toBe("stale");
      else await second;
      const row = rows(
        await database().query(
          `select o.status as effect_status, o.delivery_started_at is not null as started,
                r.status as run_status, a.status as attempt_status
           from control_plane_outbox o join release_runs r on r.id = o.release_run_id
           join release_run_attempts a on a.id = o.execution_attempt_id
          where o.id = $1`,
          [outboxId],
        ),
      )[0];
      expect(row).toEqual({
        effect_status: order === "supersede_first" ? "completed" : "leased",
        started: order === "delivery_first",
        run_status: "superseded",
        attempt_status: "superseded",
      });
      await expect(outbox.markDeliveryStarted({ outboxId, workerId })).resolves.toBe("stale");
    },
  );

  it("does not retire on wrong or expired lease; current-version mismatch cannot send", async () => {
    const now = at(10),
      workerId = `${testPrefix}-exact-lease`;
    const outboxId = await insertEffect({ effectType: "github.workflow.dispatch", availableAt: now });
    const outbox = store(now, 1);
    await outbox.claimEffects({ workerId });
    await supersedeDispatch(outboxId, now);
    await expect(outbox.markDeliveryStarted({ outboxId, workerId: `${testPrefix}-wrong` })).resolves.toBe("stale");
    await expect(store(new Date(now.valueOf() + 2000)).markDeliveryStarted({ outboxId, workerId })).resolves.toBe(
      "stale",
    );
    expect(
      rows(
        await database().query("select status, delivery_started_at from control_plane_outbox where id = $1", [
          outboxId,
        ]),
      )[0],
    ).toEqual({ status: "leased", delivery_started_at: null });
    const next = await insertEffect({ effectType: "github.workflow.dispatch", availableAt: now });
    const recovery = store(new Date(now.valueOf() + 2000));
    await recovery.claimEffects({ workerId: `${testPrefix}-recovery`, limit: 2 });
    await database().query(
      "update control_plane_outbox set expected_run_version = expected_run_version + 1 where id = $1",
      [next],
    );
    await expect(recovery.markDeliveryStarted({ outboxId: next, workerId: `${testPrefix}-recovery` })).resolves.toBe(
      "stale",
    );
    expect(
      rows(
        await database().query("select status, delivery_started_at from control_plane_outbox where id = $1", [next]),
      )[0],
    ).toEqual({ status: "leased", delivery_started_at: null });
  });

  it("dispatches a newer head and a distinct explicit same-SHA rerun without blanket deduplication", async () => {
    const now = at(10),
      workerId = `${testPrefix}-head-worker`;
    const old = await insertEffect({ effectType: "github.workflow.dispatch", availableAt: now });
    const repositoryId = String(
      rows(
        await database().query(
          "select r.repository_id from release_runs r join control_plane_outbox o on o.release_run_id = r.id where o.id = $1",
          [old],
        ),
      )[0]?.repository_id,
    );
    const newer = await insertEffect({
      effectType: "github.workflow.dispatch",
      availableAt: now,
      repositoryId,
      commitSha: "b".repeat(40),
    });
    const rerun = await insertEffect({
      effectType: "github.workflow.dispatch",
      availableAt: now,
      repositoryId,
      commitSha: "b".repeat(40),
    });
    await supersedeDispatch(old, now);
    const outbox = store(now);
    const effects = await outbox.claimEffects({ workerId, limit: 3 });
    expect(effects).toHaveLength(3);
    const dispatch = vi.fn(async () => ({ workflowDispatchId: "valid-dispatch" }));
    for (const effect of effects) {
      await processControlPlaneOutboxEffect(effect, {
        workerId,
        outbox,
        dispatchMode: "github-actions",
        checkRuns: { ensurePullRequestCheckRun: async () => ({ id: 789 }), completeCheckRun: async () => undefined },
        workflowDispatch: { dispatchReleaseRunWorkflow: dispatch },
      });
    }
    expect(dispatch).toHaveBeenCalledTimes(2);
    const states = rows(
      await database().query(
        `select o.id, r.status, r.commit_sha
         from control_plane_outbox o join release_runs r on r.id = o.release_run_id
        where o.id = any($1::text[])`,
        [[old, newer, rerun]],
      ),
    );
    expect(states).toEqual(
      expect.arrayContaining([
        { id: old, status: "superseded", commit_sha: "a".repeat(40) },
        { id: newer, status: "dispatched", commit_sha: "b".repeat(40) },
        { id: rerun, status: "dispatched", commit_sha: "b".repeat(40) },
      ]),
    );
  });

  it("Neon bounded pass dispatches one stored workflow and does not dispatch it twice", async () => {
    const outboxId = await insertEffect({ effectType: "github.workflow.dispatch" });
    const workerId = `${testPrefix}-neon-workflow-worker`;
    const outbox = store(at(0));
    const dispatch = vi.fn(async () => ({
      workflowDispatchId: "421234",
      workflowRunUrl: "https://github.com/octo/repo/actions/runs/421234",
    }));
    const checkRuns = {
      ensurePullRequestCheckRun: async () => ({ id: 789 }),
      completeCheckRun: async () => undefined,
    };
    const run = async () =>
      runClaimedOutboxBatch({
        workerId,
        limit: 1,
        signal: new AbortController().signal,
        claimEffects: (input) => outbox.claimEffects(input),
        process: (effect) =>
          processControlPlaneOutboxEffect(effect, {
            workerId,
            outbox,
            dispatchMode: "github-actions",
            checkRuns,
            workflowDispatch: { dispatchReleaseRunWorkflow: dispatch },
          }),
      });
    await run();
    await run();
    expect(dispatch).toHaveBeenCalledTimes(1);
    const row = rows(
      await database().query("select status, attempt_count from control_plane_outbox where id = $1", [outboxId]),
    )[0];
    expect(row).toMatchObject({ status: "completed", attempt_count: 1 });
  });

  it("Neon bounded pass quarantines an uncertain dispatch instead of duplicate sending", async () => {
    const outboxId = await insertEffect({ effectType: "github.workflow.dispatch" });
    const workerId = `${testPrefix}-neon-uncertain-worker`;
    const outbox = store(at(0));
    const dispatch = vi.fn(async (): Promise<{ workflowDispatchId: string }> => {
      throw Object.assign(new Error("delivery status unknown"), { deliveryUncertain: true });
    });
    const run = async () =>
      runClaimedOutboxBatch({
        workerId,
        limit: 1,
        signal: new AbortController().signal,
        claimEffects: (input) => outbox.claimEffects(input),
        process: (effect) =>
          processControlPlaneOutboxEffect(effect, {
            workerId,
            outbox,
            dispatchMode: "github-actions",
            checkRuns: {
              ensurePullRequestCheckRun: async () => ({ id: 789 }),
              completeCheckRun: async () => undefined,
            },
            workflowDispatch: { dispatchReleaseRunWorkflow: dispatch },
          }),
      });
    await run();
    await run();
    expect(dispatch).toHaveBeenCalledTimes(1);
    const row = rows(await database().query("select status from control_plane_outbox where id = $1", [outboxId]))[0];
    expect(row).toMatchObject({ status: "reconciliation_required" });
  });
  it("rolls back an outbox write with its surrounding statement", async () => {
    const id = `${testPrefix}-${randomUUID()}`;
    const releaseRunId = await createCheckRunBinding(id);
    await expect(
      database().query(
        `with inserted as (
           insert into control_plane_outbox (
             id, release_run_id, effect_type, idempotency_key, payload, available_at, created_at
           ) values ($1, $2, 'github.check_run.create', $3, $4::jsonb, now(), now())
           returning id
         )
         select 1 / 0 from inserted`,
        [id, releaseRunId, `${testPrefix}:${id}`, JSON.stringify(payload("github.check_run.create", id))],
      ),
    ).rejects.toThrow();

    const result = rows(
      await database().query("select count(*)::int as count from control_plane_outbox where id = $1", [id]),
    )[0];
    expect(result).toEqual({ count: 0 });
  });
});
