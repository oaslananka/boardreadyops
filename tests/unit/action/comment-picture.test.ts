import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  context: { payload: {} as Record<string, unknown> },
  warning: vi.fn(),
  picture: vi.fn(),
  git: {
    createBlob: vi.fn(),
    getRef: vi.fn(),
    getCommit: vi.fn(),
    createTree: vi.fn(),
    createCommit: vi.fn(),
    updateRef: vi.fn(),
    createRef: vi.fn(),
  },
}));

vi.mock("@actions/core", () => ({ warning: mocks.warning }));
vi.mock("@actions/github", () => ({ context: mocks.context, getOctokit: () => ({ rest: { git: mocks.git } }) }));
vi.mock("../../../src/report/board/picture.js", () => ({ commentPicture: mocks.picture }));

import { publishCommentPicture } from "../../../src/action/comment-picture.js";
import type { BoardPageData } from "../../../src/report/board/types.js";

const data = {} as BoardPageData;
const failure = (status: number) => Object.assign(new Error(`status ${status}`), { status });

beforeEach(() => {
  vi.stubEnv("GITHUB_TOKEN", "t");
  vi.stubEnv("GITHUB_REPOSITORY", "octo/board");
  vi.stubEnv("GITHUB_SERVER_URL", "https://github.com");
  mocks.context.payload = { pull_request: { number: 7, head: { repo: { full_name: "octo/board" } } } };
  mocks.picture.mockReturnValue(Buffer.from("png"));
  mocks.git.createBlob.mockResolvedValue({ data: { sha: "blob" } });
  mocks.git.getRef.mockResolvedValue({ data: { object: { sha: "head" } } });
  mocks.git.getCommit.mockResolvedValue({ data: { tree: { sha: "tree0" } } });
  mocks.git.createTree.mockResolvedValue({ data: { sha: "tree1" } });
  mocks.git.createCommit.mockResolvedValue({ data: { sha: "commit1" } });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

const address = "https://github.com/octo/board/blob/commit1/pull-7.png?raw=true";

describe("picture of a pull request comment", () => {
  it("is added to the picture branch and addressed by its commit", async () => {
    await expect(publishCommentPicture(data)).resolves.toBe(address);
    expect(mocks.git.createTree).toHaveBeenCalledWith(expect.objectContaining({ base_tree: "tree0" }));
    expect(mocks.git.createCommit).toHaveBeenCalledWith(expect.objectContaining({ parents: ["head"] }));
    expect(mocks.git.updateRef).toHaveBeenCalledWith(
      expect.objectContaining({ ref: "heads/boardreadyops-pictures", sha: "commit1" }),
    );
  });

  it("starts the branch when there is none", async () => {
    mocks.git.getRef.mockRejectedValue(failure(404));
    await expect(publishCommentPicture(data)).resolves.toBe(address);
    expect(mocks.git.createCommit).toHaveBeenCalledWith(expect.objectContaining({ parents: [] }));
    expect(mocks.git.createRef).toHaveBeenCalledWith(
      expect.objectContaining({ ref: "refs/heads/boardreadyops-pictures" }),
    );
  });

  it("tries again when another job moved the branch", async () => {
    mocks.git.updateRef.mockRejectedValueOnce(failure(422));
    await expect(publishCommentPicture(data)).resolves.toBe(address);
    expect(mocks.git.updateRef).toHaveBeenCalledTimes(2);
  });

  it("says which permission is missing and returns nothing", async () => {
    mocks.git.createBlob.mockRejectedValue(failure(403));
    await expect(publishCommentPicture(data)).resolves.toBeUndefined();
    expect(mocks.warning).toHaveBeenCalledWith(expect.stringContaining("contents: write"));
  });

  it("writes nothing for a fork", async () => {
    mocks.context.payload = { pull_request: { number: 7, head: { repo: { full_name: "someone/board" } } } };
    await expect(publishCommentPicture(data)).resolves.toBeUndefined();
    expect(mocks.git.createBlob).not.toHaveBeenCalled();
  });
});
