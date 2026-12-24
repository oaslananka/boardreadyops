import * as core from "@actions/core";
import * as github from "@actions/github";
import { commentPicture } from "../report/board/picture.js";
import type { BoardPageData } from "../report/board/types.js";
import { errorMessage } from "../util/errors.js";

/**
 * A comment can only show a picture that has an address. It is kept in a branch of the same
 * repository, so that it stays as private as the design and nothing leaves GitHub.
 */
const PICTURE_BRANCH = "boardreadyops-pictures";

const ATTEMPTS = 3;

interface PictureTarget {
  owner: string;
  repo: string;
}

/** Puts the picture of this pull request into the picture branch and returns its address. */
export async function publishCommentPicture(data: BoardPageData): Promise<string | undefined> {
  const token = process.env.GITHUB_TOKEN;
  const pull = github.context.payload.pull_request;
  const repository = process.env.GITHUB_REPOSITORY;
  if (!token || !repository || !pull || pull.head?.repo?.full_name !== repository) return undefined;
  const [owner, repo] = repository.split("/");
  if (!owner || !repo) return undefined;
  try {
    const picture = commentPicture(data);
    if (!picture) return undefined;
    const commit = await commitPicture(token, { owner, repo }, `pull-${pull.number}.png`, picture);
    const server = process.env.GITHUB_SERVER_URL ?? "https://github.com";
    return `${server}/${owner}/${repo}/blob/${commit}/pull-${pull.number}.png?raw=true`;
  } catch (error) {
    const hint = (error as { status?: number }).status === 403 ? " Give the job the permission contents: write." : "";
    core.warning(`The picture for the pull request comment could not be saved: ${errorMessage(error)}.${hint}`);
    return undefined;
  }
}

/** Commits one file to the picture branch and returns the commit. Another job can move the branch meanwhile. */
async function commitPicture(
  token: string,
  target: PictureTarget,
  file: string,
  picture: Buffer,
  attempt = 1,
): Promise<string> {
  try {
    const { git } = github.getOctokit(token).rest;
    const blob = await git.createBlob({ ...target, content: picture.toString("base64"), encoding: "base64" });
    const entry = { path: file, mode: "100644" as const, type: "blob" as const, sha: blob.data.sha };
    const parent = await branchHead(git, target);
    const base = parent ? (await git.getCommit({ ...target, commit_sha: parent })).data.tree.sha : undefined;
    const tree = await git.createTree({ ...target, tree: [entry], ...(base ? { base_tree: base } : {}) });
    const commit = await git.createCommit({
      ...target,
      message: `Picture for ${file.replace(".png", "")}`,
      tree: tree.data.sha,
      parents: parent ? [parent] : [],
    });
    if (parent) await git.updateRef({ ...target, ref: `heads/${PICTURE_BRANCH}`, sha: commit.data.sha });
    else await git.createRef({ ...target, ref: `refs/heads/${PICTURE_BRANCH}`, sha: commit.data.sha });
    return commit.data.sha;
  } catch (error) {
    if (attempt >= ATTEMPTS || (error as { status?: number }).status !== 422) throw error;
    return await commitPicture(token, target, file, picture, attempt + 1);
  }
}

type Git = ReturnType<typeof github.getOctokit>["rest"]["git"];

async function branchHead(git: Git, target: PictureTarget): Promise<string | undefined> {
  try {
    return (await git.getRef({ ...target, ref: `heads/${PICTURE_BRANCH}` })).data.object.sha;
  } catch (error) {
    if ((error as { status?: number }).status === 404) return undefined;
    throw error;
  }
}
