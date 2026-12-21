import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ingestRunRequestSchema, POST as postRun } from "../../../apps/web/app/api/v1/runs/route.js";
import * as apiAuth from "../../../apps/web/lib/api-auth.js";
import * as cloudConfig from "../../../apps/web/lib/cloud-runtime-config.js";
import { ReviewStore } from "../../../packages/db/src/review-store.js";

const mockQuery = vi.fn();
const mockClose = vi.fn();

vi.mock("@boardreadyops/db/pg-executor", () => ({
  createPgQueryExecutor: vi.fn(() => ({
    query: mockQuery,
    withTransaction: async (work: (transaction: { query: typeof mockQuery }) => Promise<unknown>) =>
      await work({ query: mockQuery }),
    close: mockClose,
  })),
}));

vi.mock("../../../packages/db/src/pg-executor.js", () => ({
  createPgQueryExecutor: vi.fn(() => ({
    query: mockQuery,
    withTransaction: async (work: (transaction: { query: typeof mockQuery }) => Promise<unknown>) =>
      await work({ query: mockQuery }),
    close: mockClose,
  })),
}));

describe("POST /api/v1/runs persists review-canvas snapshots", () => {
  beforeEach(() => {
    mockQuery.mockReset();
    mockClose.mockReset();
    vi.spyOn(cloudConfig, "resolveCloudPersistenceConfiguration").mockReturnValue({
      mode: "postgres",
      databaseUrl: "postgresql://postgres:postgres@localhost:5432/boardreadyops",
    });
    vi.spyOn(apiAuth, "authenticateApiRequest").mockResolvedValue({
      ok: true,
      repositoryId: "repo-1",
      actorId: "token-1",
      scopes: ["runs:write"],
      authType: "bearer_token",
    });
    mockQuery.mockImplementation(async (sql: string) => {
      const norm = sql.toLowerCase().replace(/\s+/g, " ");
      if (norm.includes("from repositories")) {
        return { rows: [{ github_installation_id: 4242 }] };
      }
      return { rows: [] };
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects a forged approved archive in the CLI/Action upload contract", () => {
    const base = { repositoryId: "oaslananka/hardware", commitSha: "c".repeat(40), ref: "refs/heads/main" };
    const artifact = {
      kind: "archive",
      name: "gerbers.zip",
      storagePath: "run/gerbers.zip",
      role: "manufacturing",
      sha256: "a".repeat(64),
      bytes: 152,
    };
    expect(ingestRunRequestSchema.safeParse({ ...base, artifacts: [artifact] }).success).toBe(false);
    expect(
      ingestRunRequestSchema.safeParse({
        ...base,
        artifacts: [{ ...artifact, role: "draft-manufacturing" }],
      }).success,
    ).toBe(true);
    expect(
      ingestRunRequestSchema.safeParse({
        ...base,
        artifacts: [{ ...artifact, kind: "bom" }],
      }).success,
    ).toBe(true);
  });

  it("refuses a self-declared approved manufacturing archive before writing a run", async () => {
    const request = new Request("https://boardreadyops.test/api/v1/runs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        repositoryId: "oaslananka/hardware",
        commitSha: "a".repeat(40),
        ref: "refs/heads/main",
        artifacts: [
          {
            kind: "archive",
            name: "board.zip",
            storagePath: "run/board.zip",
            role: "manufacturing",
            sha256: "b".repeat(64),
            bytes: 512,
          },
        ],
      }),
    });
    const response = await postRun(request);
    expect(response.status).toBe(400);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it("publishes a tokenless signed-in browser bundle to the canonical repository UUID", async () => {
    vi.spyOn(apiAuth, "authenticateApiRequest").mockResolvedValue({
      ok: true,
      actorId: "review-owner",
      scopes: ["runs:write"],
      authType: "session",
      installationIds: [4242],
      githubUserId: 89123,
    });
    mockQuery.mockImplementation(async (sql: string) => {
      if (sql.toLowerCase().includes("from repositories")) {
        return { rows: [{ id: "canonical-repository-uuid", github_installation_id: "4242" }] };
      }
      return { rows: [] };
    });
    const request = new Request("https://boardreadyops.test/api/v1/runs", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": "browser-unique-content" },
      body: JSON.stringify({
        repositoryId: "oaslananka-iot/RoyalBlue54L-Feather-Hardware",
        commitSha: "a".repeat(40),
        ref: "refs/heads/main",
        triggerKind: "manual",
        findings: [{ ruleId: "drc.hole_clearance", severity: "error", message: "Genuine board blocker" }],
      }),
    });
    const response = await postRun(request);
    expect(response.status).toBe(201);
    expect((await response.json()).decision).toBe("fail");
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("lower(repositories.owner || '/' || repositories.name) = lower($1)"),
      ["oaslananka-iot/RoyalBlue54L-Feather-Hardware"],
    );
    const inserted = mockQuery.mock.calls.find(([sql]) => String(sql).includes("insert into release_runs"));
    expect(inserted?.[1]?.[1]).toBe("canonical-repository-uuid");
    expect(inserted?.[1]?.[7]).toBe("fail");
  });

  it("refuses a browser bundle for a repository outside the owner's GitHub installations", async () => {
    vi.spyOn(apiAuth, "authenticateApiRequest").mockResolvedValue({
      ok: true,
      actorId: "review-owner",
      scopes: ["runs:write"],
      authType: "session",
      installationIds: [4242],
    });
    mockQuery.mockResolvedValue({ rows: [{ id: "out-of-scope", github_installation_id: "9876" }] });
    const response = await postRun(
      new Request("https://boardreadyops.test/api/v1/runs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          repositoryId: "different-owner/private-board",
          commitSha: "b".repeat(40),
          ref: "refs/heads/main",
          triggerKind: "manual",
        }),
      }),
    );
    expect(response.status).toBe(403);
    expect(mockClose).toHaveBeenCalled();
    expect(mockQuery.mock.calls.some(([sql]) => String(sql).includes("insert into release_runs"))).toBe(false);
  });

  it("minimizes legacy library finding anchor messages without rewriting SVG bytes", async () => {
    const content = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
    const sha256 = createHash("sha256").update(content).digest("hex");
    const metadata = {
      ruleId: "erc.lib_symbol_issues",
      severity: "high",
      fingerprint: "a".repeat(64),
      message: "Missing /home/private-person/library.kicad_sym",
    };
    const response = await postRun(
      new Request("https://boardreadyops.test/api/v1/runs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          repositoryId: "repo-1",
          commitSha: "a".repeat(40),
          ref: "refs/heads/main",
          snapshots: [
            {
              id: "snap",
              name: "schematic_board.svg",
              kind: "schematic",
              format: "svg",
              sheetOrLayer: "board",
              width: 100,
              height: 100,
              content,
              sha256,
              anchors: [{ id: "anchor", kind: "finding", x: 0.2, y: 0.4, metadata }],
            },
          ],
        }),
      }),
    );
    expect(response.status).toBe(201);
    const params = mockQuery.mock.calls.find(([sql]) =>
      String(sql).includes("insert into run_snapshots"),
    )?.[1] as unknown[];
    expect(params[9]).toBe(content);
    expect(params[10]).toBe(sha256);
    expect(JSON.parse(String(params[11]))).toEqual([
      {
        id: "anchor",
        kind: "finding",
        x: 0.2,
        y: 0.4,
        metadata: {
          ...metadata,
          message: "KiCad reported a symbol library issue. Review the local ERC report for library details.",
        },
      },
    ]);
  });

  it("inserts a run_snapshots row for each published review-canvas snapshot", async () => {
    const request = new Request("https://boardreadyops.test/api/v1/runs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        repositoryId: "repo-1",
        commitSha: "a".repeat(40),
        ref: "refs/heads/main",
        triggerKind: "manual",
        findings: [],
        artifacts: [],
        snapshots: [
          {
            id: "snap_sch_board",
            name: "schematic_board.svg",
            kind: "schematic",
            format: "svg",
            sheetOrLayer: "board",
            width: 279.4,
            height: 115.6,
            content: '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
            sha256: "f".repeat(64),
            anchors: [],
          },
        ],
      }),
    });

    const response = await postRun(request);
    expect(response.status).toBe(201);

    const insertCall = mockQuery.mock.calls.find(([sql]) =>
      String(sql).toLowerCase().includes("insert into run_snapshots"),
    );
    expect(insertCall).toBeDefined();

    const params = insertCall?.[1] as unknown[];
    expect(params).toContain("snap_sch_board");
    expect(params).toContain("schematic_board.svg");
    expect(params).toContain('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    expect(params).toContain("f".repeat(64));
    // KiCad SVG viewBox dimensions can be fractional; SQL int4 columns cannot.
    // Stored dimensions round up without changing source SVG geometry.
    expect(params[7]).toBe(280);
    expect(params[8]).toBe(116);
  });

  it("refuses BOM upload without opt-in, matching checksum or exact commit before writing", async () => {
    const boms = [{ project: "mainboard.kicad_pro", components: [{ reference: "R1", mpn: "ABC-123" }] }];
    const bomSha256 = createHash("sha256").update(JSON.stringify(boms)).digest("hex");
    const base = {
      repositoryId: "repo-1",
      commitSha: "a".repeat(40),
      ref: "refs/heads/main",
      evidenceDigest: "b".repeat(64),
      boms,
      bomSha256,
      bomConsent: true,
    };
    for (const invalid of [
      { ...base, bomConsent: undefined },
      { ...base, bomSha256: "c".repeat(64) },
      { ...base, commitSha: "a".repeat(7) },
      { ...base, evidenceDigest: undefined },
      { ...base, boms: undefined },
    ]) {
      const response = await postRun(
        new Request("https://boardreadyops.test/api/v1/runs", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(invalid),
        }),
      );
      expect(response.status).toBe(400);
    }
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it("rejects BOM-bearing browser bundles without a separate disclosure acknowledgment", async () => {
    vi.spyOn(apiAuth, "authenticateApiRequest").mockResolvedValue({
      ok: true,
      actorId: "review-owner",
      scopes: ["runs:write"],
      authType: "session",
      installationIds: [4242],
      githubUserId: 123,
    });
    const boms = [{ project: "mainboard.kicad_pro", components: [{ reference: "R1" }] }];
    const response = await postRun(
      new Request("https://boardreadyops.test/api/v1/runs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          repositoryId: "repo-1",
          commitSha: "a".repeat(40),
          ref: "refs/heads/main",
          evidenceDigest: "b".repeat(64),
          boms,
          bomConsent: true,
          bomSha256: createHash("sha256").update(JSON.stringify(boms)).digest("hex"),
        }),
      }),
    );
    expect(response.status).toBe(403);
    expect(mockQuery).not.toHaveBeenCalled();
  });
  it("stores explicitly disclosed observed BOM in the same Run transaction without enabling supply watch", async () => {
    const boms = [{ project: "mainboard.kicad_pro", components: [{ reference: "R1", mpn: "ABC-123" }] }];
    const bomSha256 = createHash("sha256").update(JSON.stringify(boms)).digest("hex");
    vi.spyOn(ReviewStore.prototype, "upsertReviewForRun").mockResolvedValue({ review: { id: "review-test" } } as never);
    mockQuery.mockImplementation(async (sql: string) => {
      const normalized = sql.toLowerCase().replace(/\s+/gu, " ");
      if (normalized.includes("installations.account_login as tenant")) return { rows: [{ tenant: "review-owner" }] };
      if (normalized.includes("from repositories")) return { rows: [{ github_installation_id: 4242 }] };
      if (normalized.includes("as run_matches")) {
        return {
          rows: [
            { run_matches: 1, boards_touched: 1, snapshots_written: 1, components_written: 1, boards_enrolled: 0 },
          ],
        };
      }
      return { rows: [] };
    });
    const response = await postRun(
      new Request("https://boardreadyops.test/api/v1/runs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          repositoryId: "repo-1",
          commitSha: "a".repeat(40),
          ref: "refs/heads/main",
          evidenceDigest: "b".repeat(64),
          boms,
          bomConsent: true,
          bomSha256,
        }),
      }),
    );
    expect(response.status).toBe(201);
    expect((await response.json()).acceptedObservedBom).toBe(true);
    const write = mockQuery.mock.calls.find(([sql]) => String(sql).includes("insert into board_bom_snapshots"));
    expect(write).toBeDefined();
    expect(write?.[1]?.[2]).toBe("a".repeat(40));
    expect(write?.[1]?.[5]).toBe(0);
    // The shared SQL has a watch CTE; its passed limit of zero prevents enrollment.
    expect(write?.[1]?.[5]).toBe(0);
  });
  it("acknowledges only an actually recorded BOM on idempotent Review publication", async () => {
    const boms = [{ project: "mainboard.kicad_pro", components: [{ reference: "R1" }] }];
    const bomSha256 = createHash("sha256").update(JSON.stringify(boms)).digest("hex");
    let storedProject = "mainboard.kicad_pro";
    mockQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("from repositories")) return { rows: [{ github_installation_id: 4242 }] };
      if (sql.includes("from release_runs where repository_id"))
        return { rows: [{ id: "already-published", status: "completed" }] };
      if (sql.includes("from board_bom_snapshots as snapshot")) return { rows: [{ project_path: storedProject }] };
      return { rows: [] };
    });
    const body = {
      repositoryId: "repo-1",
      commitSha: "a".repeat(40),
      ref: "refs/heads/main",
      evidenceDigest: "b".repeat(64),
      boms,
      bomConsent: true,
      bomSha256,
    };
    const request = () =>
      new Request("https://boardreadyops.test/api/v1/runs", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": "stable-review-evidence" },
        body: JSON.stringify(body),
      });
    const valid = await postRun(request());
    expect(valid.status).toBe(200);
    expect(await valid.json()).toMatchObject({ deduplicated: true, acceptedObservedBom: true });
    expect(mockQuery.mock.calls.some(([sql]) => String(sql).includes("insert into release_runs"))).toBe(false);
    storedProject = "different-board.kicad_pro";
    const mismatch = await postRun(request());
    expect(mismatch.status).toBe(409);
    expect((await mismatch.json()).error).toContain("observed BOM evidence mismatch");
  });
  it("rejects out-of-range SVG dimensions before inserting any run", async () => {
    const request = new Request("https://boardreadyops.test/api/v1/runs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        repositoryId: "repo-1",
        commitSha: "a".repeat(40),
        ref: "refs/heads/main",
        triggerKind: "manual",
        snapshots: [
          {
            id: "too-big",
            name: "pcb.svg",
            kind: "pcb_layer",
            format: "svg",
            sheetOrLayer: "F.Cu",
            width: 2_147_483_648,
            height: 100,
            sha256: "f".repeat(64),
            anchors: [],
          },
        ],
      }),
    });
    const response = await postRun(request);
    expect(response.status).toBe(400);
    expect(mockQuery.mock.calls.some(([sql]) => String(sql).includes("insert into release_runs"))).toBe(false);
    expect(mockQuery.mock.calls.some(([sql]) => String(sql).includes("insert into run_snapshots"))).toBe(false);
  });

  it("does not touch run_snapshots when no snapshots are published", async () => {
    const request = new Request("https://boardreadyops.test/api/v1/runs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        repositoryId: "repo-1",
        commitSha: "a".repeat(40),
        ref: "refs/heads/main",
        triggerKind: "manual",
        findings: [],
        artifacts: [],
      }),
    });

    const response = await postRun(request);
    expect(response.status).toBe(201);

    const insertCall = mockQuery.mock.calls.find(([sql]) =>
      String(sql).toLowerCase().includes("insert into run_snapshots"),
    );
    expect(insertCall).toBeUndefined();
  });

  it.each([
    ["error", undefined, "fail"],
    ["high", undefined, "fail"],
    ["high", "pass", "fail"],
    ["high", "error", "error"],
    ["medium", undefined, "pass"],
    ["low", undefined, "pass"],
    ["info", undefined, "pass"],
    ["medium", "fail", "fail"],
  ] as const)(
    "persists %s findings with requested decision %s as %s",
    async (severity, requestedDecision, expected) => {
      const request = new Request("https://boardreadyops.test/api/v1/runs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          repositoryId: "repo-1",
          commitSha: "a".repeat(40),
          ref: "refs/heads/main",
          triggerKind: "manual",
          ...(requestedDecision !== undefined ? { decision: requestedDecision } : {}),
          findings: [{ ruleId: "drc.track_dangling", severity, message: "Synthetic hardware finding" }],
        }),
      });

      const response = await postRun(request);
      expect(response.status).toBe(201);
      expect((await response.json()).decision).toBe(expected);
      const inserted = mockQuery.mock.calls.find(([sql]) =>
        String(sql).toLowerCase().includes("insert into release_runs"),
      );
      expect(inserted?.[1]?.[7]).toBe(expected);
    },
  );
});
