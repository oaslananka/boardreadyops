import * as core from "@actions/core";
import { runResultIsNonPass } from "../core/not-checked.js";
import type { RunResult } from "../core/result.js";

export function setActionOutputs(
  result: RunResult,
  paths: {
    sarif?: string;
    json?: string;
    markdown?: string;
    hbom?: string;
    boardReport?: string | undefined;
    reportUrl?: string | undefined;
    orderPackage?: string | undefined;
    orderUrl?: string | undefined;
    reviewUrl?: string;
    cloudRunId?: string;
    evidencePackId?: string;
  },
): void {
  const failed = runResultIsNonPass(result);
  core.setOutput("findings", String(result.summary.total));
  core.setOutput("critical", String(result.summary.critical));
  core.setOutput("high", String(result.summary.high));
  core.setOutput("medium", String(result.summary.medium));
  core.setOutput("low", String(result.summary.low));
  core.setOutput("failed", failed ? "true" : "false");
  core.setOutput("not-checked", String(result.notChecked?.length ?? 0));
  core.setOutput("sarif-path", paths.sarif ?? "");
  core.setOutput("json-path", paths.json ?? "");
  core.setOutput("markdown-path", paths.markdown ?? "");
  core.setOutput("hbom-path", paths.hbom ?? "");
  core.setOutput("html-path", paths.boardReport ?? "");
  core.setOutput("report-url", paths.reportUrl ?? "");
  core.setOutput("order-package-path", paths.orderPackage ?? "");
  core.setOutput("order-package-url", paths.orderUrl ?? "");
  core.setOutput("review-url", paths.reviewUrl ?? "");
  core.setOutput("cloud-run-id", paths.cloudRunId ?? "");
  core.setOutput("evidence-pack-id", paths.evidencePackId ?? "");
}
