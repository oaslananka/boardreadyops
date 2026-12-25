import fs from "node:fs/promises";
import path from "node:path";
import * as core from "@actions/core";
import type { RuleCheck } from "../core/context.js";
import { createLogger, type Logger } from "../core/logger.js";
import { runResultIsNonPass } from "../core/not-checked.js";
import { runPipeline } from "../core/pipeline.js";
import type { RunResult } from "../core/result.js";
import { emitAnnotations } from "../report/annotations.js";
import type { BoardPageData } from "../report/board/types.js";
import { formatHbom } from "../report/hbom.js";
import { formatJson } from "../report/json.js";
import { formatMarkdown } from "../report/markdown.js";
import { formatSarif } from "../report/sarif.js";
import { writeTextFile } from "../util/fs.js";
import { writeBoardReport } from "./board-report.js";
import { publishActionRunToCloud } from "./cloud-publish.js";
import { jobSummary, upsertPullRequestComment } from "./comment.js";
import { publishCommentPicture } from "./comment-picture.js";
import { failureMessage } from "./failure-message.js";
import { type BaseComparison, compareWithBase } from "./hardware-impact.js";
import { type ActionInputs, readActionInputs, resolveActionConfig } from "./inputs.js";
import { writeOrderPackage } from "./order-package.js";
import { setActionOutputs } from "./outputs.js";
import { uploadArtifacts, uploadBoardReport, uploadSarif, workflowRunUrl } from "./upload.js";

export async function runAction(): Promise<void> {
  const workspace = process.env.GITHUB_WORKSPACE ?? process.cwd();
  await ensureRunnerFile(process.env.GITHUB_OUTPUT);
  await ensureRunnerFile(process.env.GITHUB_STEP_SUMMARY);
  const rawInputs = readActionInputs(workspace);
  const inputs = { ...rawInputs, config: await resolveActionConfig(workspace, rawInputs.config) };
  exportGithubToken(inputs.githubToken);
  const logger = createLogger({
    level: inputs.logLevel,
    format: inputs.logFormat,
    stream: process.stderr,
    projectRoot: workspace,
    logFile: inputs.logFile,
    maxFileBytes: inputs.logFileMaxBytes,
    retention: inputs.logFileRetention,
  });
  const startedAt = performance.now();
  logger.info("action.start", {
    path: inputs.path,
    gate: inputs.gate,
  });
  const checks: RuleCheck[] = [];
  const pipelineResult = await runPipeline(
    {
      ...inputs,
      notificationLinks: {
        runUrl: workflowRunUrl(),
      },
      onCheck: (check) => checks.push(check),
    },
    logger,
  );
  const { hardwareImpact, base } = await comparison(pipelineResult, workspace, inputs.artifactName, logger);
  const result = hardwareImpact ? { ...pipelineResult, hardwareImpact } : pipelineResult;
  const written = await writeReports(result, inputs.outputs);
  const report = await writeBoardReport(result, inputs.outputs.boardReport, {
    root: inputs.path ?? workspace,
    checks,
    kicadCli: inputs.kicadCli,
    base,
  });
  if (inputs.annotations) {
    emitAnnotations(result.findings);
  }
  const cloudOutputs = await publishActionRunToCloud(result, inputs, workspace, logger);
  const trustedWritesAllowed = inputs.executionPolicy !== "safe";
  const uploads = trustedWritesAllowed && inputs.uploadArtifacts;
  const reportUrl = uploads && report.file ? await uploadBoardReport(report.file, workspace) : undefined;
  const { orderPackage, orderUrl } = await orderFor(result, inputs, workspace, uploads);
  setActionOutputs(result, {
    ...written,
    ...cloudOutputs,
    boardReport: report.file,
    reportUrl,
    orderPackage,
    orderUrl,
  });
  const comments = trustedWritesAllowed && inputs.commentPr;
  const comment = {
    artifactName: inputs.artifactName,
    format: inputs.commentFormat,
    data: report.data,
    base,
    reportUrl,
    orderUrl,
    // The picture is published for the comment, so without a comment there is none.
    pictureUrl: comments ? await pictureFor(inputs, report.data) : undefined,
  };
  await core.summary.addRaw(jobSummary(result, comment)).write();
  if (uploads) {
    // The report has its own artifact. It only goes into the archive when that did not work.
    const files = [...Object.values(written), reportUrl ? "" : (report.file ?? "")].filter(Boolean);
    await uploadArtifacts(inputs.artifactName, files, workspace);
  }
  if (trustedWritesAllowed && inputs.uploadSarif && written.sarif) {
    await uploadSarif(written.sarif);
  }
  if (comments) {
    await upsertPullRequestComment(result, comment);
  }
  logger.info("action.finish", {
    findings: result.summary.total,
    failed: result.summary.failed,
    latency_ms: Math.round(performance.now() - startedAt),
  });
  if (runResultIsNonPass(result)) {
    throw new Error(failureMessage(result, report.data));
  }
}

runAction().catch((error) => {
  // NOSONAR -- CJS bundle forbids top-level await.
  core.setFailed(error instanceof Error ? error.message : "BoardReadyOps failed.");
});

/**
 * `comment-pr` and `upload-sarif` default to true, and every consumer of the token reads
 * `GITHUB_TOKEN` from the environment -- which Actions does not export. Without a workflow that
 * happens to set `env: GITHUB_TOKEN`, all three silently did nothing and said nothing. The
 * `github-token` input defaults to the workflow's own token, so the default configuration now
 * works; a workflow that already sets the variable still wins.
 */
function exportGithubToken(token: string | undefined): void {
  if (!process.env.GITHUB_TOKEN && token) {
    process.env.GITHUB_TOKEN = token;
  }
}

/** The order package of a run that passes. It is one ZIP, uploaded as it is like the board report. */
async function orderFor(
  result: RunResult,
  inputs: ActionInputs,
  workspace: string,
  upload: boolean,
): Promise<{ orderPackage: string | undefined; orderUrl: string | undefined }> {
  const orderPackage = runResultIsNonPass(result) ? undefined : await writeOrderPackage(inputs, workspace, result);
  const orderUrl = upload && orderPackage ? await uploadBoardReport(orderPackage, workspace) : undefined;
  return { orderPackage, orderUrl };
}

/** A picture only goes into the review comment, and only when it was asked for. */
async function pictureFor(inputs: ActionInputs, data: BoardPageData): Promise<string | undefined> {
  return inputs.commentPicture && inputs.commentFormat === "review" ? publishCommentPicture(data) : undefined;
}

async function writeReports(
  result: RunResult,
  outputs: ActionInputs["outputs"],
): Promise<{ sarif?: string; json?: string; markdown?: string; hbom?: string }> {
  const written: { sarif?: string; json?: string; markdown?: string; hbom?: string } = {};
  if (outputs.json) {
    written.json = outputs.json;
    await writeTextFile(written.json, formatJson(result));
  }
  if (outputs.sarif) {
    written.sarif = outputs.sarif;
    await writeTextFile(written.sarif, formatSarif(result));
  }
  if (outputs.markdown) {
    written.markdown = outputs.markdown;
    await writeTextFile(written.markdown, formatMarkdown(result));
  }
  if (outputs.hbom) {
    written.hbom = outputs.hbom;
    await writeTextFile(written.hbom, formatHbom(result));
  }
  return written;
}

async function comparison(
  result: RunResult,
  workspace: string,
  artifactName: string,
  logger: Logger,
): Promise<BaseComparison> {
  try {
    return await compareWithBase(result, { workspace, artifactName });
  } catch (error) {
    logger.warn("action.hardware_impact.unavailable", {
      errorClass: error instanceof Error ? error.name || "Error" : "UnknownError",
    });
    return { base: { missing: "failed" } };
  }
}

async function ensureRunnerFile(file: string | undefined): Promise<void> {
  if (!file) {
    return;
  }
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.appendFile(file, "", "utf8");
}
