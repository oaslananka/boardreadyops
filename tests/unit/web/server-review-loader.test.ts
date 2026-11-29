import { beforeEach, describe, expect, it, vi } from "vitest";
import * as cloudConfig from "../../../apps/web/lib/cloud-runtime-config.js";
import { loadServerReview } from "../../../apps/web/lib/server-review-loader.js";
import type { UserSession } from "../../../apps/web/lib/user-session.js";

const mockLoaderQuery = vi.fn();
const mockLoaderClose = vi.fn();

vi.mock("@boardreadyops/db/pg-executor", () => ({
  createPgQueryExecutor: vi.fn(() => ({
    query: mockLoaderQuery,
    close: mockLoaderClose,
  })),
}));

vi.mock("../../../packages/db/src/pg-executor.js", () => ({
  createPgQueryExecutor: vi.fn(() => ({
    query: mockLoaderQuery,
    close: mockLoaderClose,
  })),
}));

describe("Server-Side Authoritative Review Loader (Security & Durability)", () => {
  beforeEach(() => {
    mockLoaderQuery.mockReset();
    mockLoaderClose.mockReset();
  });

  const reviewId = "rev_db_real_42";
  const now = new Date().toISOString();
  const authorizedSession: UserSession = {
    userId: 1001,
    login: "alice",
    installationIds: [47001],
    issuedAt: now,
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
  };

  it("loads and reconstructs authoritative review with real findings from PostgreSQL for authorized viewer", async () => {
    vi.spyOn(cloudConfig, "resolveCloudPersistenceConfiguration").mockReturnValue({
      mode: "postgres",
      databaseUrl: "postgresql://postgres:postgres@localhost:5432/boardreadyops",
    });

    mockLoaderQuery.mockImplementation(async (sql: string, params: unknown[] = []) => {
      const norm = sql.toLowerCase().replace(/\s+/g, " ");

      if (norm.includes("from reviews join repositories")) {
        return {
          rows: [
            {
              id: reviewId,
              repository_id: "repo-hw-prod",
              pull_request_number: 105,
              title: "Power Stage Production Review",
              status: "active",
              decision: "approved",
              base_run_id: null,
              head_run_id: "run-hw-105",
              current_revision_id: "rev_db_v1",
              created_by: "lead.eng@company.com",
              created_at: now,
              updated_at: now,
              completed_at: null,
              owner: "acme-hardware",
              name: "motor-inverter",
              private: true,
              disabled_at: null,
              suspended_at: null,
              github_installation_id: 47001,
              account_login: "acme-hardware",
            },
          ],
        };
      }

      if (norm.includes("from github_marketplace_subscriptions")) {
        return { rows: [] }; // Active / not canceled
      }

      if (norm.includes("from review_revisions where id = $1 and review_id = $2")) {
        return {
          rows: [
            {
              id: params[0],
              sequence: 1,
              base_run_id: null,
              head_run_id: "run-hw-105",
              base_commit_sha: "0".repeat(40),
              head_commit_sha: "1".repeat(40),
              evidence_digest: "e".repeat(64),
            },
          ],
        };
      }

      if (norm.includes("from release_runs as matching")) {
        expect(norm).toContain("matching.repository_id = $1");
        expect(norm).toContain("matching.commit_sha = $2");
        expect(norm).toContain("matching.id <> $3");
        expect(norm).toContain("limit 3");
        expect(params).toEqual(["repo-hw-prod", "1".repeat(40), "run-hw-105"]);
        return {
          rows: [
            {
              id: "run-matching-source",
              status: "completed",
            },
          ],
        };
      }

      if (norm.includes("from findings where run_id = $1")) {
        return {
          rows: [
            {
              id: "find_001",
              rule_id: "rule.clearance.high_voltage",
              severity: "error",
              message: "Creepage distance 1.8mm is less than required 2.5mm",
              path: "board.kicad_pcb",
              kind: "drc",
              fingerprint: "fp_001",
            },
          ],
        };
      }

      if (norm.includes("from review_approvals")) {
        return {
          rows: [
            {
              id: "rapp_101",
              approver_id: "signoff.officer@company.com",
              status: "approved",
              reason: "Creepage and thermal vias verified.",
              is_break_glass: false,
              evidence_digest: "e".repeat(64),
              created_at: now,
            },
          ],
        };
      }

      if (norm.includes("from review_checklist_items")) {
        return {
          rows: [
            {
              id: "rchk_101",
              title: "DRC Report 0 Violations",
              completed: true,
              completed_by: "qa@company.com",
              completed_at: now,
            },
          ],
        };
      }

      if (norm.includes("from review_comments")) {
        return {
          rows: [
            {
              id: "rcmt_101",
              parent_id: null,
              author_id: "reviewer@company.com",
              author_type: "internal",
              content: "Looks good for tape-out.",
              status: "open",
              finding_fingerprint: null,
              evidence_anchor: null,
              created_at: now,
            },
          ],
        };
      }

      if (norm.includes("from review_policies")) {
        expect(params[0]).toBe("acme-hardware");
        const scope = params[1];
        if (scope === "organization") {
          return {
            rows: [
              {
                id: "rpol-org",
                tenantId: "acme-hardware",
                scope: "organization",
                scopeId: null,
                name: "Org baseline",
                description: null,
                requiredChecklist: ["safety-review"],
                requiredRoles: ["hardware-lead"],
                severityGate: "high",
                requireEvidencePack: true,
                requireExternalReview: false,
                createdAt: now,
                updatedAt: now,
              },
            ],
          };
        }
        if (scope === "repository") {
          return {
            rows: [
              {
                id: "rpol-repo",
                tenantId: "acme-hardware",
                scope: "repository",
                scopeId: "repo-hw-prod",
                name: "Repository override",
                description: null,
                requiredChecklist: ["fab-checklist"],
                requiredRoles: [],
                severityGate: null,
                requireEvidencePack: false,
                requireExternalReview: true,
                createdAt: now,
                updatedAt: now,
              },
            ],
          };
        }
      }

      return { rows: [] };
    });

    const review = await loadServerReview(reviewId, authorizedSession);
    expect(review).toBeDefined();
    expect(review?.id).toBe(reviewId);
    expect(review?.viewerCanEdit).toBe(true);
    expect(review?.headRunId).toBe("run-hw-105");
    expect(review?.otherRunsForHeadCommit).toEqual([
      {
        id: "run-matching-source",
        status: "completed",
      },
    ]);
    expect(review?.baseRunId).toBeUndefined();
    expect(review?.decision).toBe("approved");
    expect(review?.currentRevisionId).toBe("rev_db_v1");
    expect(review?.findings).toHaveLength(1);
    expect(review?.findings[0]?.ruleId).toBe("rule.clearance.high_voltage");
    expect(review?.approvals).toHaveLength(1);
    expect(review?.approvals[0]?.approverId).toBe("signoff.officer@company.com");
    expect(review?.effectivePolicy).toMatchObject({
      name: "Org baseline",
      sourceLayer: "repository",
      requiredChecklist: ["fab-checklist"],
      requiredRoles: ["hardware-lead"],
      severityGate: "high",
      requireEvidencePack: true,
      requireExternalReview: true,
      provenance: {
        requiredChecklist: { layer: "repository", policyName: "Repository override" },
        requiredRoles: { layer: "organization", policyName: "Org baseline" },
        severityGate: { layer: "organization", policyName: "Org baseline" },
        requireEvidencePack: { layer: "organization", policyName: "Org baseline" },
        requireExternalReview: { layer: "repository", policyName: "Repository override" },
      },
    });
  });

  it("uses a validated policy captured at run ingestion, never the current mutable policy", async () => {
    vi.spyOn(cloudConfig, "resolveCloudPersistenceConfiguration").mockReturnValue({
      mode: "postgres",
      databaseUrl: "postgresql://postgres:postgres@localhost:5432/boardreadyops",
    });
    const snapshotAt = "2026-11-01T17:00:00.000Z";
    mockLoaderQuery.mockImplementation(async (sql: string) => {
      const norm = sql.toLowerCase().replace(/\s+/g, " ");
      if (norm.includes("from reviews join repositories")) {
        return {
          rows: [
            {
              id: reviewId,
              repository_id: "r1",
              pull_request_number: 3,
              title: "Review",
              status: "active",
              decision: "pending",
              base_run_id: null,
              head_run_id: "run1",
              current_revision_id: "rev1",
              created_by: "owner",
              created_at: now,
              updated_at: now,
              completed_at: null,
              owner: "alice",
              name: "pcb",
              private: false,
              disabled_at: null,
              suspended_at: null,
              github_installation_id: 47001,
              account_login: "alice",
            },
          ],
        };
      }
      if (norm.includes("from review_revisions"))
        return {
          rows: [
            {
              id: "rev1",
              sequence: 1,
              base_run_id: null,
              head_run_id: "run1",
              base_commit_sha: null,
              head_commit_sha: "1".repeat(40),
              evidence_digest: "a".repeat(64),
              policy_snapshot: {
                recordedAt: snapshotAt,
                policy: {
                  id: "88000000-0000-4000-8000-000000000009",
                  name: "Original policy",
                  sourceLayer: "organization",
                  requiredChecklist: ["release-review"],
                  requiredRoles: [],
                  severityGate: "high",
                  requireEvidencePack: false,
                  requireExternalReview: false,
                  provenance: {
                    requiredChecklist: { layer: "organization", policyId: "p1", policyName: "Original policy" },
                    requiredRoles: null,
                    severityGate: null,
                    requireEvidencePack: null,
                    requireExternalReview: null,
                  },
                },
              },
            },
          ],
        };
      if (norm.includes("from review_policies")) throw new Error("historical snapshot must not reread current policy");
      return { rows: [] };
    });
    const review = await loadServerReview(reviewId, authorizedSession);
    expect(review?.policyRecordedAt).toBe(snapshotAt);
    expect(review?.effectivePolicy?.name).toBe("Original policy");
    expect(review?.effectivePolicy?.requiredChecklist).toEqual(["release-review"]);
    expect(mockLoaderQuery.mock.calls.some(([sql]) => String(sql).includes("review_policies"))).toBe(false);
  });

  it.each(["recorded", "recorded-none", "legacy"])(
    "keeps %s policy details installation-scoped while public Review remains readable",
    async (mode) => {
      vi.spyOn(cloudConfig, "resolveCloudPersistenceConfiguration").mockReturnValue({
        mode: "postgres",
        databaseUrl: "postgresql://postgres:postgres@localhost:5432/boardreadyops",
      });
      const recordedAt = "2026-11-01T17:00:00.000Z";
      const policy = {
        id: "88000000-0000-4000-8000-000000000009",
        name: "Internal organization baseline",
        sourceLayer: "organization",
        requiredChecklist: ["internal-check"],
        requiredRoles: ["internal-role"],
        requireEvidencePack: false,
        requireExternalReview: false,
        provenance: {
          requiredChecklist: null,
          requiredRoles: null,
          severityGate: null,
          requireEvidencePack: null,
          requireExternalReview: null,
        },
      };
      mockLoaderQuery.mockImplementation(async (sql: string) => {
        const norm = sql.toLowerCase().replace(/\s+/g, " ");
        if (norm.includes("from reviews join repositories")) {
          return {
            rows: [
              {
                id: reviewId,
                repository_id: "repo-public",
                pull_request_number: 3,
                title: "Public Review",
                status: "active",
                decision: "pending",
                current_revision_id: "rev1",
                head_run_id: "run1",
                owner: "acme-hardware",
                name: "public-pcb",
                private: false,
                disabled_at: null,
                suspended_at: null,
                github_installation_id: 47001,
                account_login: "acme-hardware",
              },
            ],
          };
        }
        if (norm.includes("from review_revisions")) {
          return {
            rows: [
              {
                id: "rev1",
                sequence: 1,
                base_run_id: null,
                head_run_id: "run1",
                base_commit_sha: null,
                head_commit_sha: "1".repeat(40),
                evidence_digest: "a".repeat(64),
                policy_snapshot: mode === "legacy" ? null : { recordedAt, policy: mode === "recorded" ? policy : null },
              },
            ],
          };
        }
        if (norm.includes("from review_policies")) {
          throw new Error("Public read-only viewers must not resolve tenant policy");
        }
        return { rows: [] };
      });

      if (mode === "recorded-none") {
        const authorized = await loadServerReview(reviewId, authorizedSession);
        expect(authorized?.viewerCanEdit).toBe(true);
        expect(authorized?.policyRecordedAt).toBe(recordedAt);
        expect(authorized?.effectivePolicy).toBeUndefined();
      }
      const unrelatedSession: UserSession = { ...authorizedSession, login: "unrelated", installationIds: [99999] };
      for (const session of [null, unrelatedSession]) {
        const result = await loadServerReview(reviewId, session);
        expect(result?.id).toBe(reviewId);
        expect(result?.viewerCanEdit).toBe(false);
        expect(result?.effectivePolicy).toBeUndefined();
        expect(result?.policyRecordedAt).toBeUndefined();
      }
      expect(mockLoaderQuery.mock.calls.some(([sql]) => String(sql).includes("review_policies"))).toBe(false);
    },
  );

  it("populates headSnapshots from run_snapshots recorded for the revision's head run", async () => {
    vi.spyOn(cloudConfig, "resolveCloudPersistenceConfiguration").mockReturnValue({
      mode: "postgres",
      databaseUrl: "postgresql://postgres:postgres@localhost:5432/boardreadyops",
    });

    mockLoaderQuery.mockImplementation(async (sql: string) => {
      const norm = sql.toLowerCase().replace(/\s+/g, " ");

      if (norm.includes("from reviews join repositories")) {
        return {
          rows: [
            {
              id: reviewId,
              repository_id: "repo-hw-prod",
              pull_request_number: 105,
              title: "Power Stage Production Review",
              status: "active",
              decision: "approved",
              base_run_id: null,
              head_run_id: "run-hw-105",
              current_revision_id: "rev_db_v1",
              created_by: "lead.eng@company.com",
              created_at: now,
              updated_at: now,
              completed_at: null,
              owner: "acme-hardware",
              name: "motor-inverter",
              private: true,
              disabled_at: null,
              suspended_at: null,
              github_installation_id: 47001,
              account_login: "acme-hardware",
            },
          ],
        };
      }

      if (norm.includes("from github_marketplace_subscriptions")) {
        return { rows: [] };
      }

      if (norm.includes("from review_revisions where id = $1 and review_id = $2")) {
        return {
          rows: [
            {
              id: "rev_db_v1",
              sequence: 1,
              base_run_id: null,
              head_run_id: "run-hw-105",
              base_commit_sha: null,
              head_commit_sha: "1".repeat(40),
              evidence_digest: "e".repeat(64),
            },
          ],
        };
      }

      if (norm.includes("from run_snapshots")) {
        return {
          rows: [
            {
              snapshot_id: "snap_sch_board",
              name: "schematic_board.svg",
              kind: "schematic",
              format: "svg",
              sheet_or_layer: "board",
              width: 1200,
              height: 800,
              content: '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
              sha256: "f".repeat(64),
              anchors: [{ id: "anchor_comp_U1", kind: "component", targetRef: "U1", x: 0.1, y: 0.2 }],
            },
          ],
        };
      }

      return { rows: [] };
    });

    const review = await loadServerReview(reviewId, authorizedSession);
    expect(review?.headSnapshots).toHaveLength(1);
    expect(review?.headSnapshots?.[0]).toMatchObject({
      id: "snap_sch_board",
      kind: "schematic",
      sheetOrLayer: "board",
      content: '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
    });
    expect(review?.headSnapshots?.[0]?.anchors).toHaveLength(1);
  });

  it.each([
    { scenario: "unbound legacy revision", baseRunId: null },
    { scenario: "explicit pinned base run", baseRunId: "run-hw-104-base" },
  ])("loads a snapshot-bearing exact base revision for $scenario", async ({ baseRunId }) => {
    vi.spyOn(cloudConfig, "resolveCloudPersistenceConfiguration").mockReturnValue({
      mode: "postgres",
      databaseUrl: "postgresql://postgres:postgres@localhost:5432/boardreadyops",
    });

    const baseCommitSha = `${"0".repeat(39)}9`;

    mockLoaderQuery.mockImplementation(async (sql: string, params: unknown[] = []) => {
      const norm = sql.toLowerCase().replace(/\s+/g, " ");

      if (norm.includes("from reviews join repositories")) {
        return {
          rows: [
            {
              id: reviewId,
              repository_id: "repo-hw-prod",
              pull_request_number: 105,
              title: "Power Stage Production Review",
              status: "active",
              decision: "approved",
              base_run_id: null,
              head_run_id: "run-hw-105",
              current_revision_id: "rev_db_v1",
              created_by: "lead.eng@company.com",
              created_at: now,
              updated_at: now,
              completed_at: null,
              owner: "acme-hardware",
              name: "motor-inverter",
              private: true,
              disabled_at: null,
              suspended_at: null,
              github_installation_id: 47001,
              account_login: "acme-hardware",
            },
          ],
        };
      }

      if (norm.includes("from github_marketplace_subscriptions")) {
        return { rows: [] };
      }

      if (norm.includes("from review_revisions where id = $1 and review_id = $2")) {
        return {
          rows: [
            {
              id: "rev_db_v1",
              sequence: 1,
              base_run_id: baseRunId,
              head_run_id: "run-hw-105",
              base_commit_sha: baseCommitSha,
              head_commit_sha: "1".repeat(40),
              evidence_digest: "e".repeat(64),
            },
          ],
        };
      }

      if (norm.includes("from release_runs as base")) {
        expect(params).toEqual(["repo-hw-prod", baseCommitSha, baseRunId, "run-hw-105"]);
        expect(norm).toContain("exists (select 1 from run_snapshots");
        expect(norm).toContain("base.id = $3");
        expect(norm).toContain("base.id <> $4");
        return { rows: [{ id: "run-hw-104-base" }] };
      }

      if (norm.includes("from run_snapshots where run_id = $1") && params[0] === "run-hw-104-base") {
        return {
          rows: [
            {
              snapshot_id: "snap_sch_board_base",
              name: "schematic_board.svg",
              kind: "schematic",
              format: "svg",
              sheet_or_layer: "board",
              width: 1200,
              height: 800,
              content: '<svg xmlns="http://www.w3.org/2000/svg"><g id="base"></g></svg>',
              sha256: "a".repeat(64),
              anchors: [],
            },
          ],
        };
      }

      if (norm.includes("from run_snapshots")) {
        return { rows: [] };
      }

      return { rows: [] };
    });

    const review = await loadServerReview(reviewId, authorizedSession);
    expect(review?.baseSnapshots).toHaveLength(1);
    expect(review?.baseSnapshots?.[0]).toMatchObject({ id: "snap_sch_board_base" });
    expect(review?.baseRunId).toBe("run-hw-104-base");
  });

  it.each([
    ["Review for 6aa49e71", "8714bbeb".padEnd(40, "0"), "Review for 8714bbeb"],
    ["Power Board Production Review", "8714bbeb".padEnd(40, "0"), "Power Board Production Review"],
    ["Review for 6aa49e71", "not-a-valid-head-sha", "Review for 6aa49e71"],
  ])(
    "renders historical title %s with head %s as %s without mutating the database",
    async (storedTitle, headSha, expectedTitle) => {
      vi.spyOn(cloudConfig, "resolveCloudPersistenceConfiguration").mockReturnValue({
        mode: "postgres",
        databaseUrl: "postgresql://postgres:postgres@localhost:5432/boardreadyops",
      });

      mockLoaderQuery.mockImplementation(async (sql: string) => {
        const norm = sql.toLowerCase().replace(/\s+/g, " ");
        if (norm.includes("from reviews join repositories")) {
          return {
            rows: [
              {
                id: reviewId,
                repository_id: "repo-hw-prod",
                pull_request_number: 10,
                title: storedTitle,
                status: "active",
                decision: "pending",
                base_run_id: null,
                head_run_id: "run-head",
                current_revision_id: "rev-current",
                created_by: "system",
                created_at: now,
                updated_at: now,
                completed_at: null,
                owner: "acme-hardware",
                name: "synthetic-pcb",
                private: false,
                disabled_at: null,
                suspended_at: null,
                github_installation_id: 47001,
                account_login: "acme-hardware",
              },
            ],
          };
        }
        if (norm.includes("from review_revisions where id = $1 and review_id = $2")) {
          return {
            rows: [
              {
                id: "rev-current",
                sequence: 2,
                base_run_id: null,
                head_run_id: "run-head",
                base_commit_sha: null,
                head_commit_sha: headSha,
                evidence_digest: "e".repeat(64),
              },
            ],
          };
        }
        return { rows: [] };
      });

      const review = await loadServerReview(reviewId, null);
      expect(review?.title).toBe(expectedTitle);
      expect(review?.viewerCanEdit).toBe(false);
      expect(review?.headCommitSha).toBe(headSha);
      expect(mockLoaderQuery.mock.calls.some(([sql]) => /^\s*(?:update|insert|delete)\b/iu.test(String(sql)))).toBe(
        false,
      );
    },
  );

  it("fails closed (returns null) for unauthorized viewer on private repository", async () => {
    vi.spyOn(cloudConfig, "resolveCloudPersistenceConfiguration").mockReturnValue({
      mode: "postgres",
      databaseUrl: "postgresql://postgres:postgres@localhost:5432/boardreadyops",
    });

    mockLoaderQuery.mockImplementation(async (sql: string) => {
      const norm = sql.toLowerCase().replace(/\s+/g, " ");
      if (norm.includes("from reviews join repositories")) {
        return {
          rows: [
            {
              id: reviewId,
              private: true,
              disabled_at: null,
              suspended_at: null,
              github_installation_id: 47001,
              account_login: "acme-hardware",
            },
          ],
        };
      }
      if (norm.includes("from github_marketplace_subscriptions")) {
        return { rows: [] };
      }
      return { rows: [] };
    });

    const unauthorizedSession: UserSession = {
      userId: 9999,
      login: "mallory",
      installationIds: [99999], // unauthorized installation
      issuedAt: now,
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    };

    const signedOutReview = await loadServerReview(reviewId, null);
    expect(signedOutReview).toBeNull();

    const unauthorizedReview = await loadServerReview(reviewId, unauthorizedSession);
    expect(unauthorizedReview).toBeNull();
  });

  it("fails closed when repository is disabled or installation is suspended", async () => {
    vi.spyOn(cloudConfig, "resolveCloudPersistenceConfiguration").mockReturnValue({
      mode: "postgres",
      databaseUrl: "postgresql://postgres:postgres@localhost:5432/boardreadyops",
    });

    mockLoaderQuery.mockResolvedValueOnce({
      rows: [
        {
          id: reviewId,
          private: false,
          disabled_at: now, // disabled repository
          suspended_at: null,
          github_installation_id: 47001,
        },
      ],
    });

    expect(await loadServerReview(reviewId, authorizedSession)).toBeNull();
  });

  it("fails closed when Marketplace subscription is canceled", async () => {
    vi.spyOn(cloudConfig, "resolveCloudPersistenceConfiguration").mockReturnValue({
      mode: "postgres",
      databaseUrl: "postgresql://postgres:postgres@localhost:5432/boardreadyops",
    });

    mockLoaderQuery
      .mockResolvedValueOnce({
        rows: [
          {
            id: reviewId,
            current_revision_id: "rev-current",
            private: false,
            disabled_at: null,
            suspended_at: null,
            github_installation_id: 47001,
            account_login: "acme-hardware",
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [{ 1: 1 }], // canceled subscription found
      });

    expect(await loadServerReview(reviewId, authorizedSession)).toBeNull();
    expect(mockLoaderQuery).toHaveBeenCalledTimes(2);
    expect(mockLoaderQuery.mock.calls[1]?.[0]).toContain("github_marketplace_subscriptions");
  });

  it("selects the exact revision referenced by reviews.current_revision_id", async () => {
    vi.spyOn(cloudConfig, "resolveCloudPersistenceConfiguration").mockReturnValue({
      mode: "postgres",
      databaseUrl: "postgresql://postgres:postgres@localhost:5432/boardreadyops",
    });

    mockLoaderQuery.mockImplementation(async (sql: string, params: unknown[] = []) => {
      const norm = sql.toLowerCase().replace(/\s+/g, " ");
      if (norm.includes("from reviews join repositories")) {
        return {
          rows: [
            {
              id: reviewId,
              repository_id: "repo-hw-prod",
              pull_request_number: 105,
              title: "Power Stage Review",
              status: "active",
              decision: "pending",
              base_run_id: null,
              head_run_id: "run-hw-v1",
              current_revision_id: "rev_specific_v1", // Explicit pointer to v1
              created_by: "lead@acme.com",
              created_at: now,
              updated_at: now,
              completed_at: null,
              owner: "acme",
              name: "power",
              private: false,
              disabled_at: null,
              suspended_at: null,
              github_installation_id: 47001,
              account_login: "acme",
            },
          ],
        };
      }

      if (norm.includes("from review_revisions")) {
        // Returns the exact requested revision id
        return {
          rows: [
            {
              id: (params[0] as string) ?? "rev_specific_v1",
              sequence: 1,
              base_run_id: null,
              head_run_id: "run-hw-v1",
              base_commit_sha: "0".repeat(40),
              head_commit_sha: "1".repeat(40),
              evidence_digest: "a".repeat(64),
            },
          ],
        };
      }

      return { rows: [] };
    });

    const review = await loadServerReview(reviewId, authorizedSession);
    expect(review?.currentRevisionId).toBe("rev_specific_v1");
    expect(review?.currentRevisionSequence).toBe(1);
    expect(review?.evidenceDigest).toBe("a".repeat(64));
  });

  it("reconstructs finding collaboration state (disposition, reason, owner, assignees) and canonical severities", async () => {
    vi.spyOn(cloudConfig, "resolveCloudPersistenceConfiguration").mockReturnValue({
      mode: "postgres",
      databaseUrl: "postgresql://postgres:postgres@localhost:5432/boardreadyops",
    });

    mockLoaderQuery.mockImplementation(async (sql: string, params: unknown[] = []) => {
      const norm = sql.toLowerCase().replace(/\s+/g, " ");

      if (norm.includes("from reviews join repositories")) {
        return {
          rows: [
            {
              id: reviewId,
              repository_id: "repo-hw-prod",
              pull_request_number: 105,
              title: "Power Stage Review",
              status: "active",
              decision: "pending",
              base_run_id: null,
              head_run_id: "run-hw-105",
              current_revision_id: "rev_db_v1",
              created_by: "lead.eng@company.com",
              created_at: now,
              updated_at: now,
              completed_at: null,
              owner: "acme",
              name: "power",
              private: false,
              disabled_at: null,
              suspended_at: null,
              github_installation_id: 47001,
              account_login: "acme",
            },
          ],
        };
      }

      if (norm.includes("from review_revisions where id = $1 and review_id = $2")) {
        return {
          rows: [
            {
              id: params[0],
              sequence: 1,
              base_run_id: null,
              head_run_id: "run-hw-105",
              base_commit_sha: "0".repeat(40),
              head_commit_sha: "1".repeat(40),
              evidence_digest: "e".repeat(64),
            },
          ],
        };
      }

      if (norm.includes("from findings where run_id = $1")) {
        return {
          rows: [
            {
              id: "f_err",
              rule_id: "rule.err",
              severity: "error",
              message: "Err",
              path: "b.kicad_pcb",
              kind: "drc",
              fingerprint: "fp_err",
            },
            {
              id: "f_high",
              rule_id: "rule.high",
              severity: "high",
              message: "High",
              path: "b.kicad_pcb",
              kind: "drc",
              fingerprint: "fp_high",
            },
            {
              id: "f_med",
              rule_id: "rule.med",
              severity: "medium",
              message: "Med",
              path: "b.kicad_pcb",
              kind: "drc",
              fingerprint: "fp_med",
            },
            {
              id: "f_low",
              rule_id: "rule.low",
              severity: "low",
              message: "Low",
              path: "b.kicad_pcb",
              kind: "drc",
              fingerprint: "fp_low",
            },
            {
              id: "f_info",
              rule_id: "rule.info",
              severity: "info",
              message: "Info",
              path: "b.kicad_pcb",
              kind: "drc",
              fingerprint: "fp_info",
            },
          ],
        };
      }

      if (norm.includes("from finding_decisions")) {
        return {
          rows: [
            {
              finding_fingerprint: "fp_err",
              disposition: "accepted_risk",
              reason: "Risk accepted per testing protocol in chamber 4.",
              owner: "safety.officer@company.com",
              expires_at: null,
            },
            {
              finding_fingerprint: "fp_high",
              disposition: "fixed",
              reason: "Trace clearance increased to 0.5mm in schematic sheet 2.",
              owner: "lead.hardware@company.com",
              expires_at: null,
            },
          ],
        };
      }

      if (norm.includes("from finding_assignments")) {
        return {
          rows: [
            { finding_fingerprint: "fp_err", assignee: "alice@company.com" },
            { finding_fingerprint: "fp_err", assignee: "bob@company.com" },
            { finding_fingerprint: "fp_med", assignee: "carol@company.com" },
          ],
        };
      }

      if (norm.includes("from artifacts")) {
        return {
          rows: [
            {
              id: "art_gerber_01",
              kind: "gerber",
              name: "gerbers.zip",
              role: "gerber",
              bytes: 409600,
              sha256: "c".repeat(64),
            },
          ],
        };
      }

      return { rows: [] };
    });

    const review = await loadServerReview(reviewId, authorizedSession);
    expect(review?.findings).toHaveLength(5);

    const fpErr = review?.findings.find((f) => f.fingerprint === "fp_err");
    expect(fpErr?.severity).toBe("error");
    expect(fpErr?.disposition).toBe("accepted_risk");
    expect(fpErr?.decisionReason).toBe("Risk accepted per testing protocol in chamber 4.");
    expect(fpErr?.decisionOwner).toBe("safety.officer@company.com");
    expect(fpErr?.assignees).toEqual(["alice@company.com", "bob@company.com"]);

    const fpHigh = review?.findings.find((f) => f.fingerprint === "fp_high");
    expect(fpHigh?.severity).toBe("error");
    expect(fpHigh?.disposition).toBe("fixed");
    expect(fpHigh?.decisionReason).toBe("Trace clearance increased to 0.5mm in schematic sheet 2.");

    const fpMed = review?.findings.find((f) => f.fingerprint === "fp_med");
    expect(fpMed?.severity).toBe("warning"); // Canonical: medium does not become blocker error!
    expect(fpMed?.assignees).toEqual(["carol@company.com"]);

    const fpLow = review?.findings.find((f) => f.fingerprint === "fp_low");
    expect(fpLow?.severity).toBe("info"); // Canonical: low does not become blocker error!

    const fpInfo = review?.findings.find((f) => f.fingerprint === "fp_info");
    expect(fpInfo?.severity).toBe("info");

    // Verify changedFiles and bomChanges are explicitly undefined when unpersisted (not fabricated from findings)
    expect(review?.changedFiles).toBeUndefined();
    expect(review?.bomChanges).toBeUndefined();

    // Verify evidenceItems populated from runner_artifacts
    expect(review?.evidenceItems).toHaveLength(1);
    expect(review?.evidenceItems[0]?.name).toBe("gerbers.zip");
    expect(review?.evidenceItems[0]?.type).toBe("pcb");
    expect(review?.evidenceItems[0]?.sha256).toBe("c".repeat(64));
  });

  it("does NOT fall back to demo fixtures when PostgreSQL review is missing", async () => {
    vi.spyOn(cloudConfig, "resolveCloudPersistenceConfiguration").mockReturnValue({
      mode: "postgres",
      databaseUrl: "postgresql://postgres:postgres@localhost:5432/boardreadyops",
    });

    mockLoaderQuery.mockResolvedValue({ rows: [] });

    // Unknown PostgreSQL review ID MUST return null
    const review = await loadServerReview("rev_real_db_missing_99", authorizedSession);
    expect(review).toBeNull();
  });
});
