import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RunResult } from "../../../src/core/result.js";

const mocks = vi.hoisted(() => ({
  context: { payload: {} as Record<string, unknown> },
  getOctokit: vi.fn(),
  execFile: vi.fn(),
  stat: vi.fn(),
  readFile: vi.fn(),
  loadExactBaseRunResult: vi.fn(),
  loadCommitRunResult: vi.fn(),
}));

vi.mock("@actions/github", () => ({
  context: mocks.context,
  getOctokit: mocks.getOctokit,
}));

vi.mock("node:child_process", () => ({ execFile: mocks.execFile }));

vi.mock("node:fs/promises", () => ({
  stat: mocks.stat,
  readFile: mocks.readFile,
}));

vi.mock("../../../src/action/previous-result.js", () => ({
  loadExactBaseRunResult: mocks.loadExactBaseRunResult,
  loadCommitRunResult: mocks.loadCommitRunResult,
}));

import { compareWithBase } from "../../../src/action/hardware-impact.js";

const baseSha = "a".repeat(40);
const headSha = "b".repeat(40);
const cloudRunId = "5dc4193b-5c7e-4df8-b86f-e4d3266fc22d";
const workspace = "/workspace";
const dotGit = path.join(workspace, ".git");

function run(score = 80): RunResult {
  return {
    schemaVersion: 1,
    tool: { name: "boardreadyops", version: "1.32.1" },
    status: "passed",
    summary: { total: 0, critical: 0, high: 0, medium: 0, low: 0, info: 0, maxSeverity: "none", failed: false },
    readiness: {
      score,
      status: "ready",
      blocking: 0,
      nonBlocking: 0,
      evidence: [],
      missingRequired: [],
      missingRecommended: [],
      warnings: [],
    },
    projects: [],
    findings: [],
    fabrication: { bom: [], outputs: [] },
    generatedAt: "2026-08-22T00:00:00.000Z",
  };
}

function setCommonEnv() {
  process.env.GITHUB_TOKEN = "token";
  process.env.GITHUB_REPOSITORY = "octo/board";
  process.env.GITHUB_RUN_ID = "900";
}

beforeEach(() => {
  mocks.context.payload = {};
  mocks.getOctokit.mockReset();
  mocks.execFile.mockReset();
  mocks.stat.mockReset();
  mocks.readFile.mockReset();
  mocks.loadExactBaseRunResult.mockReset();
  mocks.loadCommitRunResult.mockReset();
  mocks.execFile.mockImplementation((_command, _args, _options, callback) => callback(null, `${headSha}\n`, ""));
  mocks.stat.mockResolvedValue({ isDirectory: () => true, isFile: () => false });
  mocks.readFile.mockResolvedValue(`${headSha}\n`);
  mocks.loadExactBaseRunResult.mockResolvedValue({ status: "available", baseSha, runId: 700, result: run(82) });
  setCommonEnv();
});

afterEach(() => {
  for (const key of [
    "GITHUB_TOKEN",
    "GITHUB_REPOSITORY",
    "GITHUB_RUN_ID",
    "BOARDREADYOPS_PR_HEAD_SHA",
    "BOARDREADYOPS_CLOUD_RUN_ID",
  ]) {
    delete process.env[key];
  }
});

describe("hardware impact of a pull request", () => {
  it("uses trusted pull_request base/head SHAs", async () => {
    mocks.context.payload = {
      pull_request: {
        base: { sha: baseSha, repo: { full_name: "octo/board" } },
        head: { sha: headSha, repo: { full_name: "octo/board" } },
      },
    };

    const { hardwareImpact: impact } = await compareWithBase(run(71), {
      workspace: "/workspace",
      artifactName: "boardreadyops",
    });

    expect(mocks.loadExactBaseRunResult).toHaveBeenCalledWith({
      token: "token",
      owner: "octo",
      repo: "board",
      artifactName: "boardreadyops",
      baseSha,
      candidateSha: headSha,
      analyzedSha: headSha,
      currentRunId: 900,
    });
    expect(mocks.stat).toHaveBeenCalledWith(dotGit);
    expect(mocks.readFile).toHaveBeenCalledWith(path.join(dotGit, "HEAD"), "utf8");
    expect(mocks.execFile).not.toHaveBeenCalled();
    expect(impact).toMatchObject({
      baseline: { status: "available", sha: baseSha },
      candidate: { sha: headSha },
      facts: { readiness: { previousScore: 82, currentScore: 71, scoreDelta: -11 } },
    });
  });

  it("resolves the analyzed SHA from worktree git metadata without invoking git", async () => {
    mocks.context.payload = {
      pull_request: {
        base: { sha: baseSha, repo: { full_name: "octo/board" } },
        head: { sha: headSha, repo: { full_name: "octo/board" } },
      },
    };
    mocks.stat.mockResolvedValue({ isDirectory: () => false, isFile: () => true });
    const worktreeGitDirectory = path.resolve(path.dirname(dotGit), "repo/.git/worktrees/board");
    mocks.readFile.mockImplementation(async (file) => {
      if (file === dotGit) return `gitdir: ${worktreeGitDirectory}\n`;
      if (file === path.join(worktreeGitDirectory, "HEAD")) return `${headSha}\n`;
      throw new Error(`unexpected read: ${String(file)}`);
    });

    await compareWithBase(run(), { workspace: "/workspace", artifactName: "boardreadyops" });

    expect(mocks.loadExactBaseRunResult).toHaveBeenCalledWith(expect.objectContaining({ analyzedSha: headSha }));
    expect(mocks.execFile).not.toHaveBeenCalled();
  });

  it("resolves a symbolic HEAD from a loose ref without invoking git", async () => {
    mocks.context.payload = {
      pull_request: {
        base: { sha: baseSha, repo: { full_name: "octo/board" } },
        head: { sha: headSha, repo: { full_name: "octo/board" } },
      },
    };
    const missing = Object.assign(new Error("missing"), { code: "ENOENT" });
    mocks.readFile.mockImplementation(async (file) => {
      if (file === path.join(dotGit, "HEAD")) return "ref: refs/heads/feature/hardware-impact\n";
      if (file === path.join(dotGit, "commondir")) throw missing;
      if (file === path.join(dotGit, "refs", "heads", "feature", "hardware-impact")) return `${headSha}\n`;
      throw new Error(`unexpected read: ${String(file)}`);
    });

    await compareWithBase(run(), { workspace: "/workspace", artifactName: "boardreadyops" });

    expect(mocks.loadExactBaseRunResult).toHaveBeenCalledWith(expect.objectContaining({ analyzedSha: headSha }));
    expect(mocks.execFile).not.toHaveBeenCalled();
  });

  it("uses the hosted BoardReadyOps Check Run as the trusted base binding", async () => {
    process.env.BOARDREADYOPS_PR_HEAD_SHA = headSha;
    process.env.BOARDREADYOPS_CLOUD_RUN_ID = cloudRunId;
    const listForRef = vi.fn();
    const paginate = vi.fn(async () => [
      {
        name: "BoardReadyOps / release readiness",
        external_id: cloudRunId,
        head_sha: headSha,
        output: { summary: `Trust mode: Standard\nImpact base SHA: ${baseSha}` },
      },
    ]);
    mocks.getOctokit.mockReturnValue({ rest: { checks: { listForRef } }, paginate });

    const { hardwareImpact: impact } = await compareWithBase(run(71), {
      workspace: "/workspace",
      artifactName: "boardreadyops",
    });

    expect(paginate).toHaveBeenCalledWith(listForRef, {
      owner: "octo",
      repo: "board",
      ref: headSha,
      check_name: "BoardReadyOps / release readiness",
      filter: "all",
      per_page: 100,
    });
    expect(mocks.loadExactBaseRunResult).toHaveBeenCalledWith(
      expect.objectContaining({ baseSha, candidateSha: headSha }),
    );
    expect(impact?.baseline).toEqual({ status: "available", sha: baseSha });
  });

  it.each([
    [
      "a missing marker",
      [
        {
          name: "BoardReadyOps / release readiness",
          external_id: cloudRunId,
          head_sha: headSha,
          output: { summary: "Trust mode: Standard" },
        },
      ],
    ],
    [
      "the wrong external id",
      [
        {
          name: "BoardReadyOps / release readiness",
          external_id: "other-run",
          head_sha: headSha,
          output: { summary: `Impact base SHA: ${baseSha}` },
        },
      ],
    ],
    [
      "the wrong head sha",
      [
        {
          name: "BoardReadyOps / release readiness",
          external_id: cloudRunId,
          head_sha: "c".repeat(40),
          output: { summary: `Impact base SHA: ${baseSha}` },
        },
      ],
    ],
    [
      "duplicate matching Check Runs",
      [
        {
          name: "BoardReadyOps / release readiness",
          external_id: cloudRunId,
          head_sha: headSha,
          output: { summary: `Impact base SHA: ${baseSha}` },
        },
        {
          name: "BoardReadyOps / release readiness",
          external_id: cloudRunId,
          head_sha: headSha,
          output: { summary: `Impact base SHA: ${baseSha}` },
        },
      ],
    ],
    [
      "a malformed marker",
      [
        {
          name: "BoardReadyOps / release readiness",
          external_id: cloudRunId,
          head_sha: headSha,
          output: { summary: "Impact base SHA: not-a-sha" },
        },
      ],
    ],
  ])("rejects hosted binding with %s", async (_label, checks) => {
    process.env.BOARDREADYOPS_PR_HEAD_SHA = headSha;
    process.env.BOARDREADYOPS_CLOUD_RUN_ID = cloudRunId;
    const listForRef = vi.fn();
    const paginate = vi.fn(async () => checks);
    mocks.getOctokit.mockReturnValue({ rest: { checks: { listForRef } }, paginate });

    await expect(compareWithBase(run(), { workspace: "/workspace", artifactName: "boardreadyops" })).resolves.toEqual(
      {},
    );
    expect(mocks.loadExactBaseRunResult).not.toHaveBeenCalled();
    expect(mocks.execFile).not.toHaveBeenCalled();
  });

  it("returns undefined when there is no PR comparison context", async () => {
    await expect(compareWithBase(run(), { workspace: "/workspace", artifactName: "boardreadyops" })).resolves.toEqual(
      {},
    );
    expect(mocks.execFile).not.toHaveBeenCalled();
    expect(mocks.loadExactBaseRunResult).not.toHaveBeenCalled();
  });

  it("returns undefined without a repository-scoped token", async () => {
    delete process.env.GITHUB_TOKEN;
    mocks.context.payload = {
      pull_request: {
        base: { sha: baseSha, repo: { full_name: "octo/board" } },
        head: { sha: headSha, repo: { full_name: "octo/board" } },
      },
    };

    await expect(compareWithBase(run(), { workspace: "/workspace", artifactName: "boardreadyops" })).resolves.toEqual(
      {},
    );
    expect(mocks.execFile).not.toHaveBeenCalled();
    expect(mocks.loadExactBaseRunResult).not.toHaveBeenCalled();
  });
});

describe("result to compare a pull request with", () => {
  const options = { workspace: "/workspace", artifactName: "boardreadyops" };
  const mergeSha = "c".repeat(40);
  const firstParent = "d".repeat(40);
  const getCommit = vi.fn();
  const mismatch = { status: "unavailable", baseSha, reason: "candidate-mismatch" };

  function pullRequest(headRepository = "octo/board") {
    mocks.context.payload = {
      pull_request: {
        base: { sha: baseSha, repo: { full_name: "octo/board" } },
        head: { sha: headSha, repo: { full_name: headRepository } },
      },
    };
  }

  beforeEach(() => {
    pullRequest();
    getCommit.mockReset();
    getCommit.mockResolvedValue({ data: { parents: [{ sha: firstParent }, { sha: headSha }] } });
    mocks.getOctokit.mockReturnValue({ rest: { git: { getCommit } } });
  });

  it("is the one of the base commit when the pull request itself was checked", async () => {
    const { base } = await compareWithBase(run(), options);
    expect(base).toEqual({ sha: baseSha, result: run(82) });
    expect(getCommit).not.toHaveBeenCalled();
  });

  it("is the one of the first parent when the merge was checked", async () => {
    mocks.readFile.mockResolvedValue(`${mergeSha}\n`);
    mocks.loadExactBaseRunResult.mockResolvedValue(mismatch);
    mocks.loadCommitRunResult.mockResolvedValue({
      status: "available",
      baseSha: firstParent,
      runId: 1,
      result: run(60),
    });
    const { base, hardwareImpact } = await compareWithBase(run(), options);
    expect(getCommit).toHaveBeenCalledWith({ owner: "octo", repo: "board", commit_sha: mergeSha });
    expect(mocks.loadCommitRunResult).toHaveBeenCalledWith(expect.objectContaining({ baseSha: firstParent }));
    expect(base).toEqual({ sha: firstParent, result: run(60) });
    expect(hardwareImpact?.baseline).toEqual({ status: "unavailable", sha: baseSha, reason: "candidate-mismatch" });
  });

  it.each([
    ["another commit", [{ sha: firstParent }]],
    ["the merge of another commit", [{ sha: firstParent }, { sha: "e".repeat(40) }]],
    ["a merge of three commits", [{ sha: firstParent }, { sha: headSha }, { sha: "e".repeat(40) }]],
  ])("does not exist when %s was checked", async (_name, parents) => {
    mocks.loadExactBaseRunResult.mockResolvedValue(mismatch);
    getCommit.mockResolvedValue({ data: { parents } });
    await expect(compareWithBase(run(), options)).resolves.toMatchObject({ base: { missing: "candidate-mismatch" } });
    expect(mocks.loadCommitRunResult).not.toHaveBeenCalled();
  });

  it("says why there is none", async () => {
    mocks.loadExactBaseRunResult.mockResolvedValue({ status: "unavailable", baseSha, reason: "not-found" });
    await expect(compareWithBase(run(), options)).resolves.toMatchObject({
      base: { sha: baseSha, missing: "not-found" },
    });
    mocks.loadExactBaseRunResult.mockResolvedValue(mismatch);
    getCommit.mockRejectedValue(new Error("offline"));
    await expect(compareWithBase(run(), options)).resolves.toMatchObject({ base: { missing: "failed" } });
  });

  it("is also there for a pull request from a fork, without the hardware impact", async () => {
    pullRequest("someone/board");
    const comparison = await compareWithBase(run(), options);
    expect(comparison).toEqual({ base: { sha: baseSha, result: run(82) } });
  });
});
