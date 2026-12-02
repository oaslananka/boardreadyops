import { createHash, createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleResultRequest, type ResultRouteDependencies } from "../../../apps/web/app/api/v1/runs/result/route.js";
import { completeGitHubCheckRun, upsertReadinessComment } from "../../../apps/web/lib/github-app-check-run-client.js";
import { hardwareImpactV1Schema } from "../../../packages/contracts/src/index.js";

const query = vi.fn();
const createPullRequestCheckRun = vi.fn(async () => ({ id: 1 }));
const completeCheckRun = vi.fn();
const createPullRequestComment = vi.fn();
const verifyOidcToken = vi.fn(async () => false);

const dependencies: ResultRouteDependencies = {
  queryExecutor: () => ({ query }),
  checkRunClient: () => ({ createPullRequestCheckRun, completeCheckRun, createPullRequestComment }),
  detailsUrl: (runId) => `https://boardreadyops.test/runs/${encodeURIComponent(runId)}`,
  now: () => new Date("2026-07-10T18:00:00.000Z"),
  verifyOidcToken,
};

const executionAttemptId = "7559e99b-4998-4e02-a94a-7a7a4686ae11";

function validHardwareImpact(riskDirection: "increased" | "decreased" | "unchanged" | "unknown" = "increased") {
  return {
    version: 1,
    baseline: { status: "available" as const, sha: "a".repeat(40) },
    candidate: { sha: "b".repeat(40) },
    facts: {
      readiness: {
        previousScore: 82,
        currentScore: 71,
        scoreDelta: -11,
        previousStatus: "ready" as const,
        currentStatus: "at-risk" as const,
        statusChanged: true,
      },
      findings: { added: 2, resolved: 1, addedBlocking: 1, resolvedBlocking: 0 },
      bom: { added: 1, removed: 0, changed: 2, truncated: false },
      manufacturing: { outputsAdded: 0, outputsRemoved: 0, outputsChanged: 1 },
    },
    assessment: {
      materialChange: true,
      riskDirection,
      affectedDomains: ["readiness", "findings", "bom", "manufacturing"] as const,
    },
    evidence: [
      {
        domain: "findings" as const,
        kind: "finding" as const,
        label: "private explanatory label must not enter audit metadata",
        path: "private/board.kicad_pcb",
        ruleId: "design.board-outline",
        severity: "high" as const,
      },
    ],
  };
}

function legacyLibraryResultFixture() {
  const original = [
    {
      ruleId: "erc.lib_symbol_issues",
      severity: "high",
      message: "Missing /home/private-person/a.kicad_sym",
      path: "board.kicad_sch",
    },
    {
      ruleId: "erc.lib_symbol_issues",
      severity: "high",
      message: "Missing C:/Users/private-person/b.kicad_sym",
      path: "../../private-person/b.kicad_sym",
      fingerprint: "b".repeat(64),
    },
  ];
  const hardwareImpact = {
    ...validHardwareImpact(),
    evidence: [
      {
        domain: "findings" as const,
        kind: "finding" as const,
        ruleId: "erc.lib_symbol_issues",
        severity: "high" as const,
        label: "Added finding: erc.lib_symbol_issues — Missing /home/private-person/a.kicad_sym",
        path: "../../private-person/a.kicad_sym",
        fingerprint: "b".repeat(64),
      },
    ],
  };
  return { original, hardwareImpact };
}

const originalEnvironment = {
  resultKey: process.env.BOARDREADYOPS_RUNNER_RESULT_KEY,
  requireSignature: process.env.BOARDREADYOPS_REQUIRE_RUNNER_SIGNATURE,
  requireOidc: process.env.BOARDREADYOPS_REQUIRE_GITHUB_OIDC,
};

function restoreEnvironment(): void {
  const values: Array<[string, string | undefined]> = [
    ["BOARDREADYOPS_RUNNER_RESULT_KEY", originalEnvironment.resultKey],
    ["BOARDREADYOPS_REQUIRE_RUNNER_SIGNATURE", originalEnvironment.requireSignature],
    ["BOARDREADYOPS_REQUIRE_GITHUB_OIDC", originalEnvironment.requireOidc],
  ];

  for (const [name, value] of values) {
    if (value === undefined) {
      delete process.env[name];
    } else {
      process.env[name] = value;
    }
  }
}

function signature(key: string, timestamp: string, runId: string, attemptId: string | undefined, body: string): string {
  const signedPayload = attemptId ? `${timestamp}.${runId}.${attemptId}.${body}` : `${timestamp}.${runId}.${body}`;
  return `sha256=${createHmac("sha256", key).update(signedPayload).digest("hex")}`;
}

function bindResultBody(body: string, attemptId: string | undefined): string {
  try {
    const parsed = JSON.parse(body) as unknown;
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return JSON.stringify({
        ...(attemptId ? { executionAttemptId: attemptId } : {}),
        ...(parsed as Record<string, unknown>),
      });
    }
  } catch {
    // Preserve malformed payloads so raw-body authentication remains testable.
  }

  return body;
}

function resultRequest(input: {
  body: string;
  runId?: string;
  key?: string;
  timestamp?: string;
  legacy?: boolean;
  oidcToken?: string;
  attemptId?: string | null;
}): Request {
  const runId = input.runId ?? "run-123";
  const key = input.key ?? "runner-secret";
  const attemptId = input.attemptId === undefined ? executionAttemptId : (input.attemptId ?? undefined);
  const body = bindResultBody(input.body, attemptId);
  const timestamp = input.timestamp ?? String(Math.floor(Date.now() / 1000));
  const headers = new Headers({ "content-type": "application/json" });

  if (input.oidcToken) {
    headers.set("authorization", `Bearer ${input.oidcToken}`);
  } else if (input.legacy) {
    headers.set("x-boardreadyops-runner-key", key);
  } else {
    headers.set("x-boardreadyops-runner-timestamp", timestamp);
    headers.set("x-boardreadyops-runner-signature", signature(key, timestamp, runId, attemptId, body));
  }

  const callbackUrl = new URL("https://boardreadyops.test/api/v1/runs/result");
  callbackUrl.searchParams.set("run_id", runId);
  if (attemptId) {
    callbackUrl.searchParams.set("attempt_id", attemptId);
  }

  return new Request(callbackUrl, {
    method: "POST",
    headers,
    body,
  });
}

beforeEach(() => {
  process.env.BOARDREADYOPS_RUNNER_RESULT_KEY = "runner-secret";
  delete process.env.BOARDREADYOPS_REQUIRE_RUNNER_SIGNATURE;
  delete process.env.BOARDREADYOPS_REQUIRE_GITHUB_OIDC;

  query.mockReset();
  createPullRequestCheckRun.mockClear();
  completeCheckRun.mockReset();
  createPullRequestComment.mockReset();
  verifyOidcToken.mockReset();
  verifyOidcToken.mockResolvedValue(false);
});

afterEach(() => {
  vi.restoreAllMocks();
  restoreEnvironment();
});

describe("readiness result route authentication and publication", () => {
  it("does not accept a self-declared approved manufacturing ZIP from a signed runner result", async () => {
    const body = JSON.stringify({
      status: "completed",
      decision: "pass",
      findings: [],
      artifacts: [
        {
          kind: "archive",
          name: "board.zip",
          storagePath: "run/board.zip",
          role: "manufacturing",
          sha256: "a".repeat(64),
          bytes: 1024,
        },
      ],
    });
    const response = await handleResultRequest(resultRequest({ body }), dependencies);
    expect(response.status).toBe(400);
    expect(query).not.toHaveBeenCalled();
    expect(completeCheckRun).not.toHaveBeenCalled();
  });

  it("accepts a fresh body-bound signature and publishes check-run and PR output", async () => {
    const body = JSON.stringify({ status: "completed", decision: "pass", findings: [] });
    query
      .mockResolvedValueOnce({
        rows: [
          {
            id: "run-123",
            github_check_run_id: 987,
            pull_request_number: 42,
            owner: "octo-org",
            name: "hardware-board",
            github_installation_id: 12345,
            trust_mode: "safe",
            safe_mode_reasons: ["private-repository"],
          },
        ],
      })
      .mockResolvedValue({ rows: [] });

    const response = await handleResultRequest(resultRequest({ body }), dependencies);

    expect(response.status).toBe(202);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      runId: "run-123",
      checkRunUpdated: true,
      pullRequestCommentCreated: true,
      result: {
        version: 1,
        conclusion: "success",
        artifacts: [],
        metrics: {},
        reportLinks: [],
      },
    });
    expect(completeCheckRun).toHaveBeenCalledWith(
      expect.objectContaining({
        installationId: 12345,
        repositoryOwner: "octo-org",
        repositoryName: "hardware-board",
        checkRunId: 987,
        runId: "run-123",
        conclusion: "success",
        completedAt: "2026-07-10T18:00:00.000Z",
      }),
    );
    expect(completeCheckRun).toHaveBeenCalledWith(
      expect.objectContaining({
        summary: expect.stringContaining("Safe (restricted)"),
      }),
    );
    expect(createPullRequestComment).toHaveBeenCalledWith(
      expect.objectContaining({
        pullRequestNumber: 42,
        body: expect.stringContaining("Private repository"),
      }),
    );
    const [persistenceSql] = query.mock.calls[0] as [string, unknown[]];
    expect(persistenceSql).toContain("effective.trust_mode");
    expect(persistenceSql).toContain("effective.safe_mode_reasons");
    expect(query.mock.calls.some(([sql]) => String(sql).includes("onboarding.first_useful_finding.published"))).toBe(
      false,
    );
  });

  it("persists distinct reported fingerprints and keeps legacy findings without one", async () => {
    const finding = {
      ruleId: "erc.lib_symbol_issues",
      severity: "high",
      message: "Review the library issue in the local ERC report.",
      path: "board.kicad_sch",
    };
    query
      .mockResolvedValueOnce({
        rows: [{ id: "run-123", persistence_outcome: "accepted" }],
      })
      .mockResolvedValue({ rows: [] });
    const response = await handleResultRequest(
      resultRequest({
        body: JSON.stringify({
          status: "completed",
          decision: "fail",
          findings: [
            { ...finding, fingerprint: "a".repeat(64) },
            { ...finding, fingerprint: "b".repeat(64) },
            { ...finding, ruleId: "bom.legacy" },
          ],
        }),
      }),
      dependencies,
    );
    expect(response.status).toBe(202);
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(JSON.parse(String(params[5])).map((row: { fingerprint?: string }) => row.fingerprint)).toEqual([
      "a".repeat(64),
      "b".repeat(64),
      null,
    ]);
    expect(sql).toContain("insert into findings (run_id, rule_id, severity, message, path, fingerprint)");
    expect(sql).toContain("finding.fingerprint");
    expect(sql).toContain("fingerprint text");
  });

  it("minimizes legacy symbol-library metadata after authentication without changing replay identity", async () => {
    const { original, hardwareImpact } = legacyLibraryResultFixture();
    query
      .mockResolvedValueOnce({
        rows: [
          {
            id: "run-123",
            persistence_outcome: "accepted",
            github_check_run_id: 987,
            pull_request_number: 42,
            owner: "octo-org",
            name: "hardware-board",
            github_installation_id: 12345,
          },
        ],
      })
      .mockResolvedValue({ rows: [] });
    const response = await handleResultRequest(
      resultRequest({
        body: JSON.stringify({ status: "completed", decision: "fail", findings: original, hardwareImpact }),
      }),
      dependencies,
    );
    expect(response.status).toBe(202);
    await expect(response.json()).resolves.toMatchObject({ result: { findings: original } });
    expect(completeCheckRun).toHaveBeenCalledOnce();
    expect(createPullRequestComment).toHaveBeenCalledOnce();
    expect(JSON.stringify(completeCheckRun.mock.calls)).not.toContain("private-person");
    expect(JSON.stringify(createPullRequestComment.mock.calls)).not.toContain("private-person");
    const params = query.mock.calls[0]?.[1] as unknown[];
    const message = "KiCad reported a symbol library issue. Review the local ERC report for library details.";
    const legacy = createHash("sha256")
      .update(
        JSON.stringify({
          ruleId: original[0]?.ruleId,
          path: original[0]?.path,
          project: "",
          message: original[0]?.message,
          severity: "high",
        }),
      )
      .digest("hex");
    expect(JSON.parse(String(params[5]))).toEqual([
      { rule_id: "erc.lib_symbol_issues", severity: "high", message, path: "board.kicad_sch", fingerprint: legacy },
      { rule_id: "erc.lib_symbol_issues", severity: "high", message, path: null, fingerprint: "b".repeat(64) },
    ]);
    expect(String(params[11])).not.toContain("private-person");
    expect(JSON.parse(String(params[11])).hardwareImpact).toEqual({
      ...hardwareImpact,
      evidence: [
        {
          domain: "findings",
          kind: "finding",
          ruleId: "erc.lib_symbol_issues",
          severity: "high",
          fingerprint: "b".repeat(64),
          label:
            "Added finding: KiCad reported a symbol library issue. Review the local ERC report for library details.",
        },
      ],
    });
    const canonical = original
      .map(({ ruleId, severity, message, path }) => ({ ruleId, severity, message, path }))
      .sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
    const digest = createHash("sha256")
      .update(
        JSON.stringify({
          executionAttemptId,
          status: "completed",
          decision: "fail",
          findings: canonical,
          hardwareImpact: hardwareImpactV1Schema.parse(hardwareImpact),
        }),
      )
      .digest("hex");
    expect(params[6]).toBe(digest);
    expect(params[12]).toBe(digest);
  });

  it("records a first useful finding only after a completed published Check Run", async () => {
    const events = vi.fn();
    const queryForFinding = vi
      .fn(async (sql: string) =>
        sql.includes("onboarding.first_useful_finding.published")
          ? { rows: [{ rule_category: "bom", severity: "high", time_to_finding_seconds: 79 }] }
          : { rows: [] },
      )
      .mockResolvedValueOnce({
        rows: [
          {
            id: "run-123",
            persistence_outcome: "accepted",
            github_check_run_id: 987,
            pull_request_number: 42,
            owner: "octo-org",
            name: "hardware-board",
            commit_sha: "a".repeat(40),
            installation_id: "internal-installation-123",
            repository_id: "internal-repository-456",
            github_installation_id: 12345,
            github_repository_id: 98765,
          },
        ],
      });
    const response = await handleResultRequest(
      resultRequest({
        body: JSON.stringify({
          status: "completed",
          conclusion: "failure",
          decision: "fail",
          findings: [{ ruleId: "bom.missing-mpn", severity: "high", message: "private part description" }],
        }),
      }),
      { ...dependencies, queryExecutor: () => ({ query: queryForFinding }), emitTelemetry: events },
    );
    expect(response.status).toBe(202);
    expect(completeCheckRun).toHaveBeenCalledOnce();
    const auditCall = queryForFinding.mock.calls.find(([sql]) =>
      sql.includes("onboarding.first_useful_finding.published"),
    );
    expect(auditCall).toBeDefined();
    const [auditSql, params] = auditCall as [string, unknown[]];
    expect(auditSql).toContain("first_useful_finding");
    expect(auditSql).toContain("github_check_published_at");
    expect(auditSql).toContain("on conflict (id) do nothing");
    expect(auditSql).toContain("github_app.installation.enabled");
    expect(auditSql).toContain("github_app.repository.enabled");
    expect(auditSql).toContain("commit_sha");
    expect(params).toEqual(["run-123", "a".repeat(40), 12345, 98765, expect.stringMatching(/^[0-9a-f-]{36}$/u)]);
    expect(events).toHaveBeenCalledExactlyOnceWith({
      event: "first_useful_finding_produced",
      installationId: 12345,
      repositoryId: 98765,
      ruleCategory: "bom",
      severity: "high",
      timeToFindingSeconds: 79,
    });
    expect(JSON.stringify(events.mock.calls)).not.toContain("private part");
  });

  it("skips first-useful telemetry on replayed audits, missing evidence, and telemetry outage", async () => {
    const events = vi.fn(() => {
      throw new Error("metric sink unavailable");
    });
    const queryForFinding = vi
      .fn(async (_sql: string) => ({ rows: [] }))
      .mockResolvedValueOnce({
        rows: [
          {
            id: "run-123",
            github_check_run_id: 987,
            pull_request_number: 42,
            owner: "octo-org",
            name: "hardware-board",
            commit_sha: "a".repeat(40),
            installation_id: "internal-installation-123",
            repository_id: "internal-repository-456",
            github_installation_id: 12345,
            github_repository_id: 98765,
          },
        ],
      });
    const response = await handleResultRequest(
      resultRequest({
        body: JSON.stringify({
          status: "completed",
          conclusion: "failure",
          decision: "fail",
          findings: [{ ruleId: "bom.missing-mpn", severity: "high", message: "private" }],
        }),
      }),
      { ...dependencies, queryExecutor: () => ({ query: queryForFinding }), emitTelemetry: events },
    );
    expect(response.status).toBe(202);
    expect(events).not.toHaveBeenCalled();
  });

  it("publishes validated hardware impact through both GitHub output surfaces", async () => {
    const body = JSON.stringify({
      status: "completed",
      decision: "pass",
      findings: [],
      hardwareImpact: validHardwareImpact(),
    });
    query
      .mockResolvedValueOnce({
        rows: [
          {
            id: "run-123",
            github_check_run_id: 987,
            pull_request_number: 42,
            owner: "octo-org",
            name: "hardware-board",
            github_installation_id: 12345,
            trust_mode: "standard",
            safe_mode_reasons: [],
          },
        ],
      })
      .mockResolvedValue({ rows: [] });

    const response = await handleResultRequest(resultRequest({ body }), dependencies);

    expect(response.status).toBe(202);
    expect(completeCheckRun).toHaveBeenCalledWith(
      expect.objectContaining({
        summary: expect.stringContaining("### Hardware impact"),
      }),
    );
    expect(completeCheckRun).toHaveBeenCalledWith(
      expect.objectContaining({
        summary: expect.stringContaining("Material change · risk increased · 4 affected domains"),
      }),
    );
    expect(createPullRequestComment).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.stringContaining("### Hardware impact"),
      }),
    );
    expect(createPullRequestComment).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.stringContaining("#### Impact assessment"),
      }),
    );
  });

  it("fails closed instead of publishing a misleading terminal trust snapshot", async () => {
    const body = JSON.stringify({ status: "completed", decision: "pass", findings: [] });
    query
      .mockResolvedValueOnce({
        rows: [
          {
            id: "run-123",
            github_check_run_id: 987,
            pull_request_number: 42,
            owner: "octo-org",
            name: "hardware-board",
            github_installation_id: 12345,
            trust_mode: "standard",
            safe_mode_reasons: ["private-repository"],
          },
        ],
      })
      .mockResolvedValue({ rows: [] });

    const response = await handleResultRequest(resultRequest({ body }), dependencies);

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      ok: false,
      persisted: true,
      publicationErrors: ["Release-run trust snapshot is invalid"],
      checkRunUpdated: false,
      pullRequestCommentCreated: false,
    });
    expect(completeCheckRun).not.toHaveBeenCalled();
    expect(createPullRequestComment).not.toHaveBeenCalled();
  });

  it("publishes at-risk passing results as a neutral GitHub check with the warning template", async () => {
    const body = JSON.stringify({
      status: "completed",
      decision: "pass",
      findings: [{ ruleId: "bom.lifecycle", severity: "medium", message: "Lifecycle status needs review." }],
      readiness: {
        score: 84,
        status: "at-risk",
        blocking: 0,
        nonBlocking: 1,
        missingRequired: [],
        missingRecommended: ["assembly-drawing"],
        warnings: ["Recommended output assembly-drawing is missing."],
      },
      waivers: {
        active: [
          {
            rule: "bom.lifecycle",
            owner: "hardware-team",
            reason: "Approved for prototype lot.",
            expires: "2026-08-31",
            stale: false,
            expired: false,
            matched: 1,
          },
        ],
        expired: [],
      },
    });
    query
      .mockResolvedValueOnce({
        rows: [
          {
            id: "run-123",
            github_check_run_id: 987,
            pull_request_number: 42,
            owner: "octo-org",
            name: "hardware-board",
            github_installation_id: 12345,
          },
        ],
      })
      .mockResolvedValue({ rows: [] });

    const response = await handleResultRequest(resultRequest({ body }), dependencies);

    expect(response.status).toBe(202);
    expect(completeCheckRun).toHaveBeenCalledWith(
      expect.objectContaining({
        conclusion: "neutral",
        title: "⚠️ BoardReadyOps: Review warnings",
        summary: expect.stringContaining("### Active waivers"),
      }),
    );
    expect(createPullRequestComment).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.stringContaining("## ⚠️ BoardReadyOps: Review warnings"),
      }),
    );
    const [persistenceSql, persistenceParams] = query.mock.calls[0] as [string, unknown[]];
    expect(persistenceSql).toContain("github_check_conclusion");
    expect(persistenceParams[15]).toBe("neutral");
  });

  it("passes GitHub Check Run annotations derived from findings with a line location, dropping findings without one", async () => {
    const body = JSON.stringify({
      status: "completed",
      decision: "fail",
      findings: [
        {
          ruleId: "pcb.unrouted",
          severity: "error",
          message: "Two tracks remain unrouted.",
          path: "board.kicad_pcb",
          startLine: 10,
          endLine: 12,
        },
        { ruleId: "bom.lifecycle", severity: "medium", message: "Lifecycle status needs review." },
      ],
    });
    query
      .mockResolvedValueOnce({
        rows: [
          {
            id: "run-123",
            github_check_run_id: 987,
            pull_request_number: 42,
            owner: "octo-org",
            name: "hardware-board",
            github_installation_id: 12345,
          },
        ],
      })
      .mockResolvedValue({ rows: [] });

    await handleResultRequest(resultRequest({ body }), dependencies);

    expect(completeCheckRun).toHaveBeenCalledWith(
      expect.objectContaining({
        annotations: [
          expect.objectContaining({
            path: "board.kicad_pcb",
            startLine: 10,
            endLine: 12,
            annotationLevel: "failure",
            title: "pcb.unrouted",
          }),
        ],
      }),
    );
  });

  it("computes the same terminal digest regardless of finding order", async () => {
    const firstBody = JSON.stringify({
      status: "completed",
      decision: "fail",
      findings: [
        { ruleId: "pcb.unrouted", severity: "error", message: "Two tracks remain unrouted." },
        { ruleId: "bom.missing-mpn", severity: "high", message: "Missing MPN." },
      ],
    });
    const secondBody = JSON.stringify({
      status: "completed",
      decision: "fail",
      findings: [
        { ruleId: "bom.missing-mpn", severity: "high", message: "Missing MPN." },
        { ruleId: "pcb.unrouted", severity: "error", message: "Two tracks remain unrouted." },
      ],
    });
    query.mockResolvedValue({ rows: [] });

    await handleResultRequest(resultRequest({ body: firstBody }), dependencies);
    await handleResultRequest(resultRequest({ body: secondBody }), dependencies);

    const firstParams = query.mock.calls[0]?.[1] as unknown[];
    const secondParams = query.mock.calls[1]?.[1] as unknown[];
    expect(firstParams[6]).toMatch(/^[0-9a-f]{64}$/u);
    expect(secondParams[6]).toBe(firstParams[6]);
  });

  it("changes terminal result identity when structured hardware impact changes", async () => {
    const firstBody = JSON.stringify({
      status: "completed",
      decision: "pass",
      findings: [],
      hardwareImpact: validHardwareImpact("increased"),
    });
    const secondBody = JSON.stringify({
      status: "completed",
      decision: "pass",
      findings: [],
      hardwareImpact: validHardwareImpact("unknown"),
    });
    query.mockResolvedValue({ rows: [] });

    await handleResultRequest(resultRequest({ body: firstBody }), dependencies);
    await handleResultRequest(resultRequest({ body: secondBody }), dependencies);

    const firstParams = query.mock.calls[0]?.[1] as unknown[];
    const secondParams = query.mock.calls[1]?.[1] as unknown[];
    expect(firstParams[6]).toMatch(/^[0-9a-f]{64}$/u);
    expect(secondParams[6]).toMatch(/^[0-9a-f]{64}$/u);
    expect(secondParams[6]).not.toBe(firstParams[6]);
  });

  it("persists the versioned result, findings, artifacts, and audit event in one atomic statement", async () => {
    const metrics = { durationMs: 1234, readinessScore: 72 };
    const reportLinks = [{ label: "HTML report", url: "https://reports.example.test/run-123/index.html" }];
    const artifacts = [
      {
        kind: "html-report",
        name: "boardreadyops-report.html",
        storagePath: "run-123/reports/boardreadyops-report.html",
        sha256: "a".repeat(64),
        bytes: 4096,
        role: "primary",
        contentType: "text/html",
      },
    ];
    const hardwareImpact = validHardwareImpact();
    const body = JSON.stringify({
      version: 1,
      status: "completed",
      conclusion: "failure",
      decision: "fail",
      findings: [
        {
          ruleId: "bom.missing-mpn",
          severity: "high",
          message: "A production part is missing its MPN.",
          path: "board.kicad_sch",
        },
        {
          ruleId: "pcb.unrouted",
          severity: "error",
          message: "Two tracks remain unrouted.",
        },
      ],
      artifacts,
      metrics,
      reportLinks,
      hardwareImpact,
      readiness: {
        score: 72,
        status: "blocked",
        blocking: 2,
        nonBlocking: 1,
        missingRequired: ["bom"],
        missingRecommended: ["assembly-drawing"],
        warnings: ["Production readiness is blocked."],
      },
      waivers: {
        active: [
          {
            rule: "bom.missing-mpn",
            owner: "hardware-team",
            reason: "Approved for one prototype lot.",
            evidence: "internal-review-record",
            stale: true,
            expired: false,
            matched: 0,
          },
        ],
        expired: [
          {
            rule: "pcb.unrouted",
            owner: "hardware-team",
            reason: "Expired temporary exception.",
            expires: "2026-07-01",
            stale: false,
            expired: true,
            matched: 1,
          },
        ],
      },
    });
    query.mockResolvedValueOnce({
      rows: [
        {
          id: "run-123",
          github_check_run_id: null,
          pull_request_number: null,
          owner: "octo-org",
          name: "hardware-board",
          github_installation_id: 12345,
        },
      ],
    });

    const response = await handleResultRequest(resultRequest({ body }), dependencies);

    expect(response.status).toBe(202);
    expect(query).toHaveBeenCalledTimes(2);
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain("deleted_findings as");
    expect(sql).toContain("inserted_findings as");
    expect(sql).toContain("captured_artifacts as materialized");
    expect(sql).toContain("queued_artifact_deletions as");
    expect(sql).toContain("insert into artifact_deletion_jobs");
    expect(sql).toContain("jsonb_to_recordset($14::jsonb) as replacement");
    expect(sql).toContain("retained_artifact.storage_path = captured_artifacts.storage_path");
    expect(sql).toContain("artifact.object.deletion_skipped");
    expect(sql).toContain("storage_path_still_referenced");
    expect(sql).toContain("deleted_artifacts as");
    expect(sql).toContain("artifact_deletion_audit as");
    expect(sql).toContain("'artifact.record.deleted'");
    expect(sql).toContain("'result_replaced'");
    expect(sql).toContain("join deleted_artifacts on deleted_artifacts.id = captured_artifacts.id");
    expect(sql).toContain("inserted_artifacts as");
    expect(sql).toContain("execution_attempt_id, content_type");
    expect(sql).toContain("updated_attempt as");
    expect(sql).toContain("boardreadyops_apply_runner_result_with_versions");
    expect(sql).toContain("classified.version");
    expect(sql).toContain("classified.attempt_version");
    expect(sql).toContain("classified.persistence_outcome = 'accepted'");
    expect(sql).toContain("effective.effective_outcome");
    expect(sql).not.toMatch(/\bupdate release_runs\b/u);
    expect(sql).not.toContain("update release_run_attempts");
    expect(sql).toContain("insert into release_run_results");
    expect(sql).toContain("runner.result.persisted");
    expect(sql).toContain("jsonb_object_keys($10::jsonb)");
    expect(sql).not.toContain("jsonb_object_length");
    expect(sql).toContain("jsonb_to_recordset($6::jsonb)");
    expect(sql).toContain("jsonb_to_recordset($14::jsonb)");
    expect(sql).toContain("coalesce(updated.completed_at, effective.completed_at)");
    expect(sql).toContain("existing.terminal_result_digest");
    expect(params.slice(0, 6)).toEqual([
      "run-123",
      executionAttemptId,
      "completed",
      "fail",
      "2026-07-10T18:00:00.000Z",
      JSON.stringify([
        {
          rule_id: "bom.missing-mpn",
          severity: "high",
          message: "A production part is missing its MPN.",
          path: "board.kicad_sch",
          fingerprint: null,
        },
        {
          rule_id: "pcb.unrouted",
          severity: "error",
          message: "Two tracks remain unrouted.",
          path: null,
          fingerprint: null,
        },
      ]),
    ]);
    expect(params[6]).toMatch(/^[0-9a-f]{64}$/u);
    expect(params[7]).toBe(1);
    expect(params[8]).toBe("failure");
    expect(params[9]).toBe(JSON.stringify(metrics));
    expect(params[10]).toBe(JSON.stringify(reportLinks));
    expect(params[11]).toContain('"version":1');
    expect(JSON.parse(String(params[11])).hardwareImpact).toEqual(hardwareImpact);
    expect(params[12]).toBe(params[6]);
    expect(params[13]).toBe(
      JSON.stringify([
        {
          kind: "html-report",
          name: "boardreadyops-report.html",
          storage_path: "run-123/reports/boardreadyops-report.html",
          sha256: "a".repeat(64),
          bytes: 4096,
          role: "primary",
          content_type: "text/html",
        },
      ]),
    );
    expect(params[16]).toBe(
      JSON.stringify({
        decisionSummaryVersion: 1,
        decision: "fail",
        githubCheckConclusion: "failure",
        readinessReported: true,
        waiversReported: true,
        hardwareImpactReported: true,
        hardwareImpactBaselineStatus: "available",
        hardwareImpactRiskDirection: "increased",
        activeWaiverCount: 1,
        expiredWaiverCount: 1,
        staleWaiverCount: 1,
        readinessStatus: "blocked",
        readinessScore: 72,
        blockingCount: 2,
        nonBlockingCount: 1,
        missingRequiredCount: 1,
        missingRecommendedCount: 1,
        warningCount: 1,
      }),
    );
    expect(params[16]).not.toContain("hardware-team");
    expect(params[16]).not.toContain("prototype lot");
    expect(params[16]).not.toContain("private explanatory label");
    expect(params[16]).not.toContain("private/board.kicad_pcb");
    expect(params[16]).not.toContain("design.board-outline");
    expect(params[17]).toBe("local");
    expect(sql).toContain(") || $17::jsonb");

    const [publicationSql, publicationParams] = query.mock.calls[1] as [string, unknown[]];
    expect(publicationSql).toContain("update release_run_results");
    expect(publicationParams[5]).toBe("runner.result.publication_succeeded");
    expect(publicationParams.slice(0, 5)).toEqual(["run-123", "2026-07-10T18:00:00.000Z", false, false, null]);
  });

  it("binds optional signed tool versions to the guarded transition and terminal digest", async () => {
    const body = JSON.stringify({
      status: "completed",
      decision: "pass",
      findings: [],
      toolVersions: { kicad: "10.0.6", boardReadyOps: "1.24.1" },
    });
    query.mockResolvedValue({ rows: [{ id: "run-123", persistence_outcome: "accepted" }] });
    const response = await handleResultRequest(resultRequest({ body }), dependencies);
    expect(response.status).toBe(202);
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain("boardreadyops_apply_runner_result_with_versions");
    expect(sql).toContain("$19");
    expect(sql).toContain("$20");
    expect(params[18]).toBe("10.0.6");
    expect(params[19]).toBe("1.24.1");
    const signedDigest = params[12];
    const payload = JSON.parse(params[11] as string);
    expect(payload.toolVersions).toEqual({ kicad: "10.0.6", boardReadyOps: "1.24.1" });

    query.mockReset();
    query.mockResolvedValue({ rows: [{ id: "run-123", persistence_outcome: "accepted" }] });
    const legacy = await handleResultRequest(
      resultRequest({ body: JSON.stringify({ status: "completed", decision: "pass", findings: [] }) }),
      dependencies,
    );
    expect(legacy.status).toBe(202);
    const legacyParams = query.mock.calls[0]?.[1] as unknown[];
    expect(legacyParams[18]).toBeNull();
    expect(legacyParams[19]).toBeNull();
    expect(legacyParams[12]).not.toBe(signedDigest);
    expect(JSON.parse(legacyParams[11] as string)).not.toHaveProperty("toolVersions");
  });

  it("marks unsupported artifact storage drivers for terminal deletion handling", async () => {
    const body = JSON.stringify({ status: "completed", decision: "pass", findings: [], artifacts: [] });
    query.mockResolvedValueOnce({
      rows: [
        {
          persistence_outcome: "superseded",
          id: "run-123",
          github_check_run_id: 987,
          pull_request_number: 42,
          owner: "octo-org",
          name: "hardware-board",
          github_installation_id: 12345,
          inserted_finding_count: 0,
        },
      ],
    });

    const response = await handleResultRequest(resultRequest({ body }), {
      ...dependencies,
      artifactStorageDriver: () => "s3",
    });

    expect(response.status).toBe(409);
    const [, params] = query.mock.calls[0] as [string, unknown[]];
    expect(params[17]).toBe("unsupported");
  });

  it("rejects a superseded run without replacing findings or publishing stale GitHub output", async () => {
    const body = JSON.stringify({
      status: "completed",
      decision: "pass",
      findings: [{ ruleId: "release.ready", severity: "info", message: "The stale commit passed." }],
    });
    query.mockResolvedValueOnce({
      rows: [
        {
          persistence_outcome: "superseded",
          id: "run-123",
          github_check_run_id: 987,
          pull_request_number: 42,
          owner: "octo-org",
          name: "hardware-board",
          github_installation_id: 12345,
          inserted_finding_count: 0,
        },
      ],
    });

    const response = await handleResultRequest(resultRequest({ body }), dependencies);

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: "release run was superseded by a newer commit",
      runId: "run-123",
    });
    expect(query).toHaveBeenCalledOnce();
    const [sql] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain("existing.status = 'superseded'");
    expect(completeCheckRun).not.toHaveBeenCalled();
    expect(createPullRequestComment).not.toHaveBeenCalled();
  });

  it("rejects a callback from an execution attempt that is no longer current", async () => {
    const body = JSON.stringify({ status: "completed", decision: "pass", findings: [] });
    query.mockResolvedValueOnce({
      rows: [
        {
          persistence_outcome: "stale_attempt",
          id: "run-123",
          github_check_run_id: 987,
          pull_request_number: 42,
          owner: "octo-org",
          name: "hardware-board",
          github_installation_id: 12345,
        },
      ],
    });

    const response = await handleResultRequest(resultRequest({ body }), dependencies);

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: "execution attempt is no longer current",
      runId: "run-123",
      executionAttemptId,
    });
    expect(completeCheckRun).not.toHaveBeenCalled();
    expect(createPullRequestComment).not.toHaveBeenCalled();
  });

  it("accepts an exact terminal replay and republishes GitHub output with the original completion time", async () => {
    const body = JSON.stringify({ status: "completed", decision: "pass", findings: [] });
    query.mockResolvedValueOnce({
      rows: [
        {
          persistence_outcome: "replayed",
          id: "run-123",
          github_check_run_id: 987,
          pull_request_number: 42,
          owner: "octo-org",
          name: "hardware-board",
          github_installation_id: 12345,
          completed_at: "2026-07-10T17:58:00.000Z",
        },
      ],
    });

    const response = await handleResultRequest(resultRequest({ body }), dependencies);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      status: "replayed",
      runId: "run-123",
      executionAttemptId,
      checkRunUpdated: true,
    });
    expect(completeCheckRun).toHaveBeenCalledWith(expect.objectContaining({ completedAt: "2026-07-10T17:58:00.000Z" }));
    const [sql] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain("existing.terminal_result_digest = $7");
    expect(sql).toContain("then 'replayed'");
  });

  it("treats an exact non-terminal callback as an idempotent replay", async () => {
    const body = JSON.stringify({
      version: 1,
      status: "running",
      conclusion: "neutral",
      decision: null,
      findings: [],
      artifacts: [],
      metrics: { progressPercent: 50 },
      reportLinks: [],
    });
    query.mockResolvedValueOnce({
      rows: [
        {
          persistence_outcome: "replayed",
          id: "run-123",
          github_check_run_id: 987,
          pull_request_number: 42,
          owner: "octo-org",
          name: "hardware-board",
          github_installation_id: 12345,
        },
      ],
    });

    const response = await handleResultRequest(resultRequest({ body }), dependencies);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      status: "replayed",
      runId: "run-123",
      result: { version: 1, status: "running", conclusion: "neutral" },
    });
    expect(query).toHaveBeenCalledOnce();
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain("persisted_result_digest");
    expect(sql).toContain("existing.persisted_result_digest = $13");
    expect(params[12]).toMatch(/^[0-9a-f]{64}$/u);
    expect(completeCheckRun).not.toHaveBeenCalled();
    expect(createPullRequestComment).not.toHaveBeenCalled();
  });

  it("rejects a conflicting terminal replay without changing GitHub output", async () => {
    const body = JSON.stringify({ status: "failed", decision: "error", findings: [] });
    query.mockResolvedValueOnce({
      rows: [
        {
          persistence_outcome: "conflicting_terminal_result",
          id: "run-123",
          github_check_run_id: 987,
          pull_request_number: 42,
          owner: "octo-org",
          name: "hardware-board",
          github_installation_id: 12345,
        },
      ],
    });

    const response = await handleResultRequest(resultRequest({ body }), dependencies);

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: "terminal result conflicts with the persisted result",
      runId: "run-123",
      executionAttemptId,
    });
    expect(completeCheckRun).not.toHaveBeenCalled();
    expect(createPullRequestComment).not.toHaveBeenCalled();
  });

  it("rejects a body attempt that does not match the authenticated callback URL", async () => {
    const body = JSON.stringify({
      executionAttemptId: "b942dbea-fec5-4696-b645-68fd91d936ea",
      status: "completed",
      decision: "pass",
      findings: [],
    });

    const response = await handleResultRequest(resultRequest({ body }), dependencies);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: "execution attempt does not match callback URL",
    });
    expect(query).not.toHaveBeenCalled();
  });

  it("keeps attempt-less callbacks compatible only with legacy unassigned runs", async () => {
    const body = JSON.stringify({ status: "completed", decision: "pass", findings: [] });
    query.mockResolvedValueOnce({
      rows: [
        {
          persistence_outcome: "accepted",
          id: "run-123",
          github_check_run_id: null,
          pull_request_number: null,
          owner: "octo-org",
          name: "hardware-board",
          github_installation_id: 12345,
          completed_at: "2026-07-10T18:00:00.000Z",
        },
      ],
    });

    const response = await handleResultRequest(resultRequest({ body, attemptId: null }), dependencies);

    expect(response.status).toBe(202);
    await expect(response.json()).resolves.toMatchObject({ ok: true, status: "accepted", runId: "run-123" });
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain("existing.execution_attempt_id is distinct from $2");
    expect(params[1]).toBeNull();
  });

  it("accepts a run-bound GitHub OIDC token without a shared key", async () => {
    const body = JSON.stringify({ status: "completed", decision: "pass", findings: [] });
    delete process.env.BOARDREADYOPS_RUNNER_RESULT_KEY;
    verifyOidcToken.mockResolvedValueOnce(true);
    query.mockResolvedValueOnce({ rows: [] });

    const response = await handleResultRequest(
      resultRequest({ body, oidcToken: "header.payload.signature" }),
      dependencies,
    );

    expect(response.status).toBe(404);
    expect(verifyOidcToken).toHaveBeenCalledWith("header.payload.signature", "run-123", executionAttemptId);
    expect(query).toHaveBeenCalledOnce();
  });

  it("does not downgrade an invalid bearer token to shared-key authentication", async () => {
    const body = JSON.stringify({ status: "completed", decision: "pass", findings: [] });
    const request = resultRequest({ body });
    request.headers.set("authorization", "Bearer invalid.token.value");

    const response = await handleResultRequest(request, dependencies);

    expect(response.status).toBe(401);
    expect(verifyOidcToken).toHaveBeenCalledWith("invalid.token.value", "run-123", executionAttemptId);
    expect(query).not.toHaveBeenCalled();
  });

  it("persists the result and reports a non-blocking warning when the PR comment cannot be published", async () => {
    const body = JSON.stringify({ status: "completed", decision: "pass", findings: [] });
    query
      .mockResolvedValueOnce({
        rows: [
          {
            id: "run-123",
            github_check_run_id: 987,
            pull_request_number: 42,
            owner: "octo-org",
            name: "hardware-board",
            github_installation_id: 12345,
          },
        ],
      })
      .mockResolvedValue({ rows: [] });
    createPullRequestComment.mockRejectedValueOnce(
      new Error("GitHub pull request comment creation failed with status 403"),
    );

    const response = await handleResultRequest(resultRequest({ body }), dependencies);

    expect(response.status).toBe(202);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      status: "accepted",
      publicationWarnings: [expect.stringContaining("GitHub pull request comment")],
      checkRunUpdated: true,
      pullRequestCommentCreated: false,
    });
    expect(completeCheckRun).toHaveBeenCalledOnce();
    const [publicationSql, publicationParams] = query.mock.calls[1] as [string, unknown[]];
    expect(publicationSql).toContain("last_publication_error = $5");
    expect(publicationParams[4]).toContain("status 403");
    expect(publicationParams[5]).toBe("runner.result.publication_failed");
  });

  it.each(["comment lookup", "comment creation"] as const)(
    "keeps Check Run publication successful when a Checks-only installation token gets HTTP 403 during %s",
    async (denialStage) => {
      const fakeInstallationToken = "synthetic-installation-checks-write-only";
      const fakeApiBaseUrl = "https://api.github.test";
      const sent: Array<{ method: string; path: string; tokenScoped: boolean; body: string }> = [];
      const githubRequest = vi.fn(async (url: string, options: RequestInit) => {
        const parsed = new URL(url);
        const method = options.method ?? "GET";
        const headers = options.headers as Record<string, string>;
        const body = typeof options.body === "string" ? options.body : "";
        sent.push({
          method,
          path: parsed.pathname,
          tokenScoped: headers.authorization === `Bearer ${fakeInstallationToken}`,
          body,
        });
        if (method === "PATCH" && parsed.pathname === "/repos/octo-org/hardware-board/check-runs/987") {
          return new Response(JSON.stringify({ id: 987 }), { status: 200 });
        }
        if (parsed.pathname === "/repos/octo-org/hardware-board/issues/42/comments") {
          if (method === "GET") {
            return denialStage === "comment lookup"
              ? new Response(JSON.stringify({ message: "Resource not accessible by integration" }), { status: 403 })
              : new Response(JSON.stringify([]), { status: 200 });
          }
          if (method === "POST") {
            return new Response(JSON.stringify({ message: "Resource not accessible by integration" }), { status: 403 });
          }
        }
        throw new Error(`Unexpected GitHub request: ${method} ${parsed.pathname}`);
      });
      query
        .mockResolvedValueOnce({
          rows: [
            {
              id: "run-123",
              github_check_run_id: 987,
              pull_request_number: 42,
              owner: "octo-org",
              name: "hardware-board",
              github_installation_id: 12345,
              trust_mode: "safe",
              safe_mode_reasons: ["private-repository"],
            },
          ],
        })
        .mockResolvedValue({ rows: [] });
      const restrictedClient: NonNullable<ResultRouteDependencies["checkRunClient"]> = () =>
        ({
          completeCheckRun: (input: Parameters<typeof completeGitHubCheckRun>[0]["input"]) =>
            completeGitHubCheckRun({
              apiBaseUrl: fakeApiBaseUrl,
              token: fakeInstallationToken,
              input,
              request: githubRequest,
            }),
          createPullRequestComment: (input: {
            repositoryOwner: string;
            repositoryName: string;
            pullRequestNumber: number;
            body: string;
          }) =>
            upsertReadinessComment({
              apiBaseUrl: fakeApiBaseUrl,
              token: fakeInstallationToken,
              ...input,
              request: githubRequest,
            }),
        }) as never;
      const body = JSON.stringify({ status: "completed", decision: "pass", findings: [] });
      const response = await handleResultRequest(resultRequest({ body }), {
        ...dependencies,
        checkRunClient: restrictedClient,
      });
      expect(response.status).toBe(202);
      await expect(response.json()).resolves.toMatchObject({
        ok: true,
        status: "accepted",
        checkRunUpdated: true,
        pullRequestCommentCreated: false,
        publicationWarnings: [expect.stringContaining("status 403")],
      });
      expect(sent).toHaveLength(denialStage === "comment creation" ? 3 : 2);
      expect(sent.every((entry) => entry.tokenScoped)).toBe(true);
      expect(sent[0]).toMatchObject({ method: "PATCH", path: "/repos/octo-org/hardware-board/check-runs/987" });
      expect(JSON.parse(sent[0]?.body ?? "{}")).toMatchObject({ status: "completed", conclusion: "success" });
      expect(sent[1]).toMatchObject({ method: "GET", path: "/repos/octo-org/hardware-board/issues/42/comments" });
      if (denialStage === "comment creation") {
        expect(sent[2]).toMatchObject({ method: "POST", path: "/repos/octo-org/hardware-board/issues/42/comments" });
      } else {
        expect(sent).not.toEqual(expect.arrayContaining([expect.objectContaining({ method: "POST" })]));
      }
      const [publicationSql, publicationParams] = query.mock.calls[1] as [string, unknown[]];
      expect(publicationSql).toContain("last_publication_error = $5");
      expect(publicationParams[2]).toBe(true);
      expect(publicationParams[3]).toBe(false);
      expect(publicationParams[4]).toContain("status 403");
      expect(publicationParams[5]).toBe("runner.result.publication_failed");
    },
  );

  it("requests a replay when the required check run cannot be published", async () => {
    const body = JSON.stringify({ status: "completed", decision: "pass", findings: [] });
    query
      .mockResolvedValueOnce({
        rows: [
          {
            id: "run-123",
            github_check_run_id: 987,
            pull_request_number: 42,
            owner: "octo-org",
            name: "hardware-board",
            github_installation_id: 12345,
          },
        ],
      })
      .mockResolvedValue({ rows: [] });
    completeCheckRun.mockRejectedValueOnce(new Error("GitHub check-run completion failed with status 503"));

    const response = await handleResultRequest(resultRequest({ body }), dependencies);

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toMatchObject({
      ok: false,
      persisted: true,
      publicationErrors: [expect.stringContaining("GitHub check run")],
      checkRunUpdated: false,
    });
    const [, publicationParams] = query.mock.calls[1] as [string, unknown[]];
    expect(publicationParams[4]).toContain("status 503");
    expect(publicationParams[5]).toBe("runner.result.publication_failed");
  });

  it("rejects a conclusion that conflicts with status and decision", async () => {
    const body = JSON.stringify({
      version: 1,
      status: "completed",
      conclusion: "success",
      decision: "fail",
      findings: [],
      artifacts: [],
      metrics: {},
      reportLinks: [],
    });

    const response = await handleResultRequest(resultRequest({ body }), dependencies);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: "invalid runner result" });
    expect(query).not.toHaveBeenCalled();
  });

  it("rejects artifact traversal paths and non-HTTPS report links", async () => {
    const body = JSON.stringify({
      version: 1,
      status: "completed",
      conclusion: "success",
      decision: "pass",
      findings: [],
      artifacts: [
        {
          kind: "report",
          name: "report.html",
          storagePath: "../secrets/report.html",
          sha256: "b".repeat(64),
          bytes: 10,
          role: "primary",
        },
      ],
      metrics: {},
      reportLinks: [{ label: "Report", url: "http://reports.example.test/report.html" }],
    });

    const response = await handleResultRequest(resultRequest({ body }), dependencies);

    expect(response.status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });

  it("rejects an oversized declared payload before authentication", async () => {
    const body = JSON.stringify({ status: "completed", decision: "pass", findings: [] });
    const request = resultRequest({ body });
    request.headers.set("content-length", String(1024 * 1024 + 1));

    const response = await handleResultRequest(request, dependencies);

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toEqual({ ok: false, error: "runner result payload is too large" });
    expect(verifyOidcToken).not.toHaveBeenCalled();
    expect(query).not.toHaveBeenCalled();
  });

  it("rejects an oversized actual payload before authentication", async () => {
    const callbackUrl = new URL("https://boardreadyops.test/api/v1/runs/result");
    callbackUrl.searchParams.set("run_id", "run-123");
    callbackUrl.searchParams.set("attempt_id", executionAttemptId);
    const request = new Request(callbackUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "x".repeat(1024 * 1024 + 1),
    });

    const response = await handleResultRequest(request, dependencies);

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toEqual({ ok: false, error: "runner result payload is too large" });
    expect(verifyOidcToken).not.toHaveBeenCalled();
    expect(query).not.toHaveBeenCalled();
  });

  it("rejects stale signed callbacks before touching the database", async () => {
    const body = JSON.stringify({ status: "completed", decision: "pass", findings: [] });
    const timestamp = String(Math.floor(Date.now() / 1000) - 601);

    const response = await handleResultRequest(resultRequest({ body, timestamp }), dependencies);

    expect(response.status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it("authenticates the exact raw body before reporting malformed JSON", async () => {
    const response = await handleResultRequest(resultRequest({ body: "{not-json" }), dependencies);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: "invalid runner result JSON" });
    expect(query).not.toHaveBeenCalled();
  });

  it("rejects shared-key callbacks when GitHub OIDC-only mode is enabled", async () => {
    const body = JSON.stringify({ status: "completed", decision: "pass", findings: [] });
    process.env.BOARDREADYOPS_REQUIRE_GITHUB_OIDC = "1";

    const response = await handleResultRequest(resultRequest({ body }), dependencies);

    expect(response.status).toBe(401);
    expect(query).not.toHaveBeenCalled();
    expect(verifyOidcToken).not.toHaveBeenCalled();
  });

  it("keeps legacy shared-key callbacks unless signed-only mode is enabled", async () => {
    const body = JSON.stringify({ status: "completed", decision: "pass", findings: [] });
    query.mockResolvedValueOnce({ rows: [] });

    const legacyResponse = await handleResultRequest(resultRequest({ body, legacy: true }), dependencies);
    expect(legacyResponse.status).toBe(404);

    process.env.BOARDREADYOPS_REQUIRE_RUNNER_SIGNATURE = "1";
    query.mockReset();
    const strictResponse = await handleResultRequest(resultRequest({ body, legacy: true }), dependencies);

    expect(strictResponse.status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });
});
