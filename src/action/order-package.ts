import path from "node:path";
import { PassThrough } from "node:stream";
import * as core from "@actions/core";
import { canonicalRoot } from "../core/pipeline.js";
import type { RunResult } from "../core/result.js";
import { writeOrderPackageFiles } from "../order/write-package.js";
import { errorMessage } from "../util/errors.js";
import type { ActionInputs } from "./inputs.js";

/**
 * Writes the order package for the chosen manufacturer, on the strength of the run that was just
 * made. A board that is not ready gets none.
 */
export async function writeOrderPackage(
  inputs: ActionInputs,
  workspace: string,
  result: RunResult,
): Promise<string | undefined> {
  if (!inputs.orderFor) return undefined;
  const target = path.join(workspace, "boardreadyops-order.zip");
  const output = new PassThrough();
  const chunks: Buffer[] = [];
  output.on("data", (chunk: Buffer) => chunks.push(chunk));
  try {
    const code = await writeOrderPackageFiles(
      await canonicalRoot(path.resolve(inputs.path ?? workspace)),
      {
        for: inputs.orderFor,
        out: target,
        project: inputs.project,
        kicadCli: inputs.kicadCli,
        variant: inputs.variant,
      },
      async () => ({ result, failOn: inputs.failOn ?? "high" }),
      { stdout: output, stderr: output },
    );
    const said = Buffer.concat(chunks).toString("utf8").trim();
    if (code === 0) {
      core.info(said);
      return target;
    }
    core.warning(`No order package was written:\n${said}`);
  } catch (error) {
    core.warning(`No order package was written: ${errorMessage(error)}`);
  }
  return undefined;
}
