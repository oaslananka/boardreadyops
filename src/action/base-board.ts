import fs from "node:fs/promises";
import path from "node:path";
import * as core from "@actions/core";
import * as github from "@actions/github";
import { type EarlierBoard, mainBoardFile } from "../board/board-report.js";
import type { RunResult } from "../core/result.js";
import { projectToDraw } from "../report/board/data.js";
import { errorMessage } from "../util/errors.js";
import { createTempDirectory, readTextFile, removePath, writeTextFile } from "../util/fs.js";

export interface BaseBoard extends EarlierBoard {
  /** Removes the copy. */
  dispose: () => Promise<void>;
}

/**
 * The board as the base commit has it, in a directory of its own, so that the report can show it next to the board
 * of now. Nothing when the change left the board file alone or the file cannot be read; the report works without it.
 */
export async function fetchBaseBoard(
  result: RunResult,
  { root, sha }: { root: string; sha: string },
): Promise<BaseBoard | undefined> {
  const token = process.env.GITHUB_TOKEN;
  const [owner, repo] = process.env.GITHUB_REPOSITORY?.split("/") ?? [];
  const project = projectToDraw(result);
  const board = project && mainBoardFile(project);
  if (!token || !owner || !repo || !project || board === undefined) return undefined;

  const current = path.resolve(root, board);
  const inRepository = path
    .relative(process.env.GITHUB_WORKSPACE ?? root, current)
    .split(path.sep)
    .join("/");
  if (inRepository.startsWith("../")) return undefined;

  try {
    const response = await github.getOctokit(token).rest.repos.getContent({
      owner,
      repo,
      path: inRepository,
      ref: sha,
      mediaType: { format: "raw" },
    });
    const earlier = contentOf(response.data);
    if (earlier === undefined || sameText(earlier, await readTextFile(current))) return undefined;

    const directory = await createTempDirectory("boardreadyops-base-");
    const file = path.join(directory, path.basename(current));
    await writeTextFile(file, earlier);
    // The appearance settings of the project, so that the two pictures differ only where the boards do.
    const projectFile = path.resolve(root, project.projectFile);
    await fs.copyFile(projectFile, path.join(directory, path.basename(projectFile))).catch(() => undefined);
    return {
      name: `commit ${sha.slice(0, 7)}`,
      file,
      variables: { KIPRJMOD: path.dirname(projectFile) },
      dispose: () => removePath(directory),
    };
  } catch (error) {
    if ((error as { status?: number }).status !== 404) {
      core.info(`The board before this change could not be read: ${errorMessage(error)}`);
    }
    return undefined;
  }
}

/** The raw media type gives text or bytes, depending on what the server says about the file. */
function contentOf(data: unknown): string | undefined {
  if (typeof data === "string") return data;
  return data instanceof ArrayBuffer ? Buffer.from(data).toString("utf8") : undefined;
}

/** A checkout on Windows has other line ends than the file in the repository. */
function sameText(a: string, b: string): boolean {
  const plain = (value: string) => value.replace(/^\uFEFF/u, "").replaceAll("\r\n", "\n");
  return plain(a) === plain(b);
}
