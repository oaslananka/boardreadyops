import { setTimeout as pause } from "node:timers/promises";
import * as core from "@actions/core";
import * as github from "@actions/github";
import { diffFabrication, type FabricationBomDiff } from "../core/diff/fabrication.js";
import type { RunResult } from "../core/result.js";
import type { BoardPageData } from "../report/board/types.js";
import { formatMarkdown, type MarkdownArtifact, stickyMarker } from "../report/markdown.js";
import { formatReviewComment, type ReviewBase } from "../report/review-comment.js";
import { errorMessage } from "../util/errors.js";
import { loadPreviousRunResult } from "./previous-result.js";
import { workflowRunUrl } from "./upload.js";

interface PullRequestComment {
  artifactName: string;
  format: "report" | "review";
  data: BoardPageData;
  base?: (ReviewBase & { result?: RunResult | undefined }) | undefined;
  reportUrl?: string | undefined;
  orderUrl?: string | undefined;
  pictureUrl?: string | undefined;
}

type PullRequestPayload = NonNullable<typeof github.context.payload.pull_request>;

const ATTEMPTS = 3;
const PAUSE_MS = 2000;

/** Writes the comment of this pull request, or updates the one that is there. It never changes the result of the run. */
export async function upsertPullRequestComment(result: RunResult, comment: PullRequestComment): Promise<void> {
  const token = process.env.GITHUB_TOKEN;
  const repository = process.env.GITHUB_REPOSITORY;
  const pull = github.context.payload.pull_request;
  if (!token || !repository || !pull) {
    return;
  }
  const baseRepo = pull.base?.repo?.full_name;
  const headRepo = pull.head?.repo?.full_name;
  if (!baseRepo || !headRepo || baseRepo !== repository || headRepo !== baseRepo) {
    return;
  }
  const [owner, repo] = repository.split("/");
  if (!owner || !repo) {
    return;
  }
  const body =
    comment.format === "review"
      ? formatReviewComment({ ...comment, result, runUrl: workflowRunUrl(), parts: changedParts(result, comment.base) })
      : await fullReport(result, comment, { token, owner, repo, pull });
  try {
    await withRetries(() => writeComment(token, { owner, repo, issue_number: pull.number }, body));
  } catch (error) {
    const hint = errorStatus(error) === 403 ? " Give the job the permission pull-requests: write." : "";
    core.warning(`The pull request comment could not be written: ${errorMessage(error)}.${hint}`);
  }
}

/** The summary of the workflow run says the same as the comment, also when no comment can be written. */
export function jobSummary(result: RunResult, comment: PullRequestComment): string {
  return comment.format === "review"
    ? formatReviewComment({ ...comment, result, parts: changedParts(result, comment.base) })
    : formatMarkdown(result, boardReportLinks(comment.reportUrl));
}

/** Which parts differ from the branch that this pull request changes. */
function changedParts(result: RunResult, base: PullRequestComment["base"]): FabricationBomDiff | undefined {
  const before = base?.result?.fabrication;
  return before ? diffFabrication(before, result.fabrication, [], []).bom : undefined;
}

async function writeComment(
  token: string,
  issue: { owner: string; repo: string; issue_number: number },
  body: string,
): Promise<void> {
  const { paginate, rest } = github.getOctokit(token);
  const comments = await paginate(rest.issues.listComments, { ...issue, per_page: 100 });
  const existing = comments.find((comment) => comment.body?.startsWith(stickyMarker));
  const { owner, repo } = issue;
  if (existing) {
    await rest.issues.updateComment({ owner, repo, comment_id: existing.id, body });
  } else {
    await rest.issues.createComment({ ...issue, body });
  }
}

/** Looks for the comment again before each attempt, because a failed answer can hide a comment that was written. */
async function withRetries<T>(work: () => Promise<T>, attempt = 1): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (attempt === ATTEMPTS || !isTemporary(errorStatus(error))) throw error;
  }
  await pause(PAUSE_MS * attempt);
  return withRetries(work, attempt + 1);
}

function errorStatus(error: unknown): number | undefined {
  const status = typeof error === "object" && error !== null && "status" in error ? error.status : undefined;
  return typeof status === "number" ? status : undefined;
}

/** An error without a status never reached GitHub. */
function isTemporary(status: number | undefined): boolean {
  return status === undefined || status === 429 || status >= 500;
}

async function fullReport(
  result: RunResult,
  { artifactName, reportUrl }: PullRequestComment,
  source: { token: string; owner: string; repo: string; pull: PullRequestPayload },
): Promise<string> {
  const { token, owner, repo, pull } = source;
  const previous = result.hardwareImpact
    ? undefined
    : await loadPreviousRunResult(token, owner, repo, artifactName, pull);
  const changes = previous?.fabrication
    ? diffFabrication(previous.fabrication, result.fabrication, previous.findings, result.findings)
    : undefined;
  return formatMarkdown(result, boardReportLinks(reportUrl), changes);
}

export function boardReportLinks(reportUrl: string | undefined): MarkdownArtifact[] {
  return reportUrl ? [{ label: "Board report", url: reportUrl }] : [];
}
