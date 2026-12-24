import path from "node:path";
import { canonicalRoot, runPipeline } from "../../core/pipeline.js";
import { resolveLocale } from "../../i18n/t.js";
import { type OrderPackageOptions, writeOrderPackageFiles } from "../../order/write-package.js";
import { type CommonCliOptions, loadConfigOrReportErrors, pipelineInputFromCli } from "./run.js";

export type OrderOptions = CommonCliOptions & OrderPackageOptions;

export async function orderCommand(
  pathInput: string | undefined,
  options: OrderOptions,
  streams: { stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream },
): Promise<number> {
  const root = await canonicalRoot(path.resolve(pathInput ?? "."));
  if (!(await loadConfigOrReportErrors(root, options.config, streams, resolveLocale()))) {
    return 2;
  }
  const check = async () => {
    const input = pipelineInputFromCli(root, options, false);
    return { result: await runPipeline(input), failOn: input.failOn ?? "high" };
  };
  return writeOrderPackageFiles(root, options, check, streams);
}
