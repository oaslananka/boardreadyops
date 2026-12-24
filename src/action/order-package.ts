import path from "node:path";
import { PassThrough } from "node:stream";
import * as core from "@actions/core";
import { orderCommand } from "../cli/commands/order.js";
import { errorMessage } from "../util/errors.js";
import type { ActionInputs } from "./inputs.js";

/** Writes the order package for the chosen manufacturer. A board that is not ready gets none. */
export async function writeOrderPackage(inputs: ActionInputs, workspace: string): Promise<string | undefined> {
  if (!inputs.orderFor) return undefined;
  const root = inputs.path ?? workspace;
  const target = path.join(workspace, "boardreadyops-order.zip");
  const output = new PassThrough();
  const chunks: Buffer[] = [];
  output.on("data", (chunk: Buffer) => chunks.push(chunk));
  try {
    const code = await orderCommand(
      root,
      {
        for: inputs.orderFor,
        out: target,
        ...set({ config: inputs.config, project: inputs.project, kicadCli: inputs.kicadCli, variant: inputs.variant }),
        ...(inputs.failOn ? { failOn: inputs.failOn } : {}),
        ...(inputs.executionPolicy ? { executionPolicy: inputs.executionPolicy } : {}),
      },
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

/** Only the options that have a value. */
function set<Key extends string>(options: Record<Key, string | undefined>): Partial<Record<Key, string>> {
  return Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined)) as Partial<
    Record<Key, string>
  >;
}
