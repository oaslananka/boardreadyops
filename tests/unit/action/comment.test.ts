import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { summarizeFindings } from "../../../src/core/findings.js";
import type { RunResult } from "../../../src/core/result.js";

const mocks = vi.hoisted(() => ({
  context: { payload: {} as Record<string, unknown> },
  warning: vi.fn(),
  listComments: vi.fn(),
  createComment: vi.fn(),
  updateComment: vi.fn(),
  loadPreviousRunResult: vi.fn(),
}));

vi.mock("@actions/core", () => ({ warning: mocks.warning }));
vi.mock("@actions/github", () => ({
  context: mocks.context,
  getOctokit: () => ({
    paginate: (list: (input: unknown) => unknown, input: unknown) => list(input),
    rest: {
      issues: {
        listComments: mocks.listComments,
        createComment: mocks.createComment,
        updateComment: mocks.updateComment,
      },
    },
  }),
}));
vi.mock("node:timers/promises", () => ({ setTimeout: async () => undefined }));
vi.mock("../../../src/action/previous-result.js", () => ({ loadPreviousRunResult: mocks.loadPreviousRunResult }));

import { jobSummary, upsertPullRequestComment } from "../../../src/action/comment.js";
import { boardPageData } from "../../../src/report/board/data.js";

const MARKER = "<!-- boardreadyops:sticky:v1 -->";
const result: RunResult = {
  schemaVersion: 1,
  tool: { name: "boardreadyops", version: "1.75.0" },
  summary: summarizeFindings([], "high"),
  projects: [],
  findings: [],
  fabrication: { bom: [], outputs: [] },
  generatedAt: "2026-12-23T11:15:42.000Z",
};
const reportUrl = "https://github.com/octo/board/actions/runs/900/artifacts/5";

function write(format: "review" | "report" = "review") {
  const data = boardPageData({ result });
  return upsertPullRequestComment(result, { artifactName: "boardreadyops", format, data, reportUrl });
}

function pullRequest(headRepository: string) {
  mocks.context.payload = {
    pull_request: {
      number: 7,
      base: { repo: { full_name: "octo/board" } },
      head: { repo: { full_name: headRepository } },
    },
  };
}

function failure(status?: number) {
  return Object.assign(new Error("no luck"), status === undefined ? {} : { status });
}

beforeEach(() => {
  vi.stubEnv("GITHUB_TOKEN", "token");
  vi.stubEnv("GITHUB_REPOSITORY", "octo/board");
  vi.stubEnv("GITHUB_SERVER_URL", "https://github.com");
  vi.stubEnv("GITHUB_RUN_ID", "900");
  pullRequest("octo/board");
  mocks.listComments.mockResolvedValue([]);
  mocks.createComment.mockResolvedValue({});
  mocks.updateComment.mockResolvedValue({});
  mocks.loadPreviousRunResult.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe("comment on a pull request", () => {
  it("is written with the answer and the links", async () => {
    await write();
    const { body, ...issue } = mocks.createComment.mock.calls[0]?.[0] ?? {};
    expect(issue).toMatchObject({ owner: "octo", repo: "board", issue_number: 7 });
    expect(body).toContain(`${MARKER}\n### Nothing found that blocks an order`);
    expect(body).toContain(
      `[Open the board report](${reportUrl}) or [see all results of this run](https://github.com/octo/board/actions/runs/900)`,
    );
  });

  it("updates the comment of an earlier run, but not one that only quotes it", async () => {
    mocks.listComments.mockResolvedValue([
      { id: 1, body: `> ${MARKER}\nLooks good` },
      { id: 2 },
      { id: 3, body: `${MARKER}\nold` },
    ]);
    await write();
    expect(mocks.updateComment).toHaveBeenCalledWith(expect.objectContaining({ comment_id: 3 }));
    expect(mocks.createComment).not.toHaveBeenCalled();
  });

  it("can still be the full report", async () => {
    await write("report");
    const body = mocks.createComment.mock.calls[0]?.[0].body;
    expect(body).toMatch(new RegExp(`^${MARKER}`, "u"));
    expect(body).toContain("# BoardReadyOps Report");
    expect(body).toContain(reportUrl);
  });

  it("looks again before it tries again, so that there is never a second comment", async () => {
    mocks.createComment.mockRejectedValueOnce(failure(502));
    mocks.listComments.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 4, body: `${MARKER}\nwritten` }]);
    await write();
    expect(mocks.createComment).toHaveBeenCalledOnce();
    expect(mocks.updateComment).toHaveBeenCalledOnce();
    expect(mocks.warning).not.toHaveBeenCalled();
  });

  it.each([
    ["a lost connection", undefined, 3, "no luck."],
    ["too many requests", 429, 3, "no luck."],
    ["a missing permission", 403, 1, "Give the job the permission pull-requests: write."],
  ])("only warns after %s", async (_name, status, attempts, words) => {
    mocks.createComment.mockRejectedValue(failure(status));
    await write();
    expect(mocks.createComment).toHaveBeenCalledTimes(attempts);
    expect(mocks.warning).toHaveBeenCalledWith(expect.stringContaining(words));
  });

  it("is not written for a fork, without a token or without a pull request", async () => {
    pullRequest("someone/board");
    await write();
    pullRequest("octo/board");
    vi.stubEnv("GITHUB_TOKEN", "");
    await write();
    vi.stubEnv("GITHUB_TOKEN", "token");
    mocks.context.payload = {};
    await write();
    expect(mocks.listComments).not.toHaveBeenCalled();
  });
});

describe("the summary of the workflow run", () => {
  it("says what the comment says", () => {
    const summary = jobSummary(result, {
      artifactName: "boardreadyops",
      format: "review",
      data: boardPageData({ result }),
      reportUrl,
    });

    expect(summary).toContain("### Nothing found that blocks an order");
    expect(summary).toContain(`[Open the board report](${reportUrl})`);
  });

  it("holds the full report when the comment is asked to", () => {
    const summary = jobSummary(result, {
      artifactName: "boardreadyops",
      format: "report",
      data: boardPageData({ result }),
    });

    expect(summary).toContain("| ---: |");
  });
});
