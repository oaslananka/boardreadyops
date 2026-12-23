import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import { DefaultArtifactClient } from "@actions/artifact";
import * as core from "@actions/core";
import * as github from "@actions/github";
import { errorMessage } from "../util/errors.js";

export async function uploadArtifacts(name: string, files: string[], root: string): Promise<void> {
  if (files.length === 0 || process.env.GITHUB_ACTIONS !== "true") {
    return;
  }
  const client = new DefaultArtifactClient();
  await client.uploadArtifact(name, files, root, { retentionDays: 14 });
}

/** The address of this workflow run. */
export function workflowRunUrl(): string | undefined {
  const server = process.env.GITHUB_SERVER_URL;
  const repository = process.env.GITHUB_REPOSITORY;
  const runId = process.env.GITHUB_RUN_ID;
  return server && repository && runId ? `${server}/${repository}/actions/runs/${runId}` : undefined;
}

/**
 * Uploads the board report as one HTML file, not as an archive, so that a browser can show it right away. Only people
 * who can read the repository can open it. Returns its address.
 */
export async function uploadBoardReport(file: string, root: string): Promise<string | undefined> {
  const runUrl = workflowRunUrl();
  if (process.env.GITHUB_ACTIONS !== "true" || !runUrl) return undefined;
  try {
    const client = new DefaultArtifactClient();
    const options = { retentionDays: 14, skipArchive: true };
    const { id } = await client.uploadArtifact(path.basename(file), [file], root, options);
    return id === undefined ? undefined : `${runUrl}/artifacts/${id}`;
  } catch (error) {
    core.warning(`The board report could not be uploaded on its own: ${errorMessage(error)}`);
    return undefined;
  }
}

export async function uploadSarif(sarifPath: string): Promise<void> {
  const token = process.env.GITHUB_TOKEN;
  const repository = process.env.GITHUB_REPOSITORY;
  const ref = process.env.GITHUB_REF;
  const commitSha = process.env.GITHUB_SHA;
  const pull = github.context.payload.pull_request;
  if (!token || !repository || !ref || !commitSha) {
    return;
  }
  if (pull?.head?.repo?.full_name && pull.head.repo.full_name !== repository) {
    return;
  }
  const [owner, repo] = repository.split("/");
  if (!owner || !repo) {
    return;
  }
  const octokit = github.getOctokit(token);
  const sarif = zlib.gzipSync(await fs.readFile(sarifPath)).toString("base64");
  await octokit.request("POST /repos/{owner}/{repo}/code-scanning/sarifs", {
    owner,
    repo,
    commit_sha: commitSha,
    ref,
    sarif,
  });
}
