import path from "node:path";
import type { LoadedConfig } from "../core/config.js";
import type { RunResult } from "../core/result.js";
import type { Locale } from "../i18n/t.js";
import type { ReportArtifact } from "../report/board/data-evidence.js";
import { formatJson } from "../report/json.js";
import { formatJunit } from "../report/junit.js";
import { formatMarkdown } from "../report/markdown.js";
import { formatSarif } from "../report/sarif.js";
import { writeTextFile } from "../util/fs.js";
import { normalizePathInput } from "../util/path.js";
import { type BoardReportOptions, createBoardReport } from "./board-report.js";

export interface OutputOptions {
  json?: string | undefined;
  sarif?: string | undefined;
  markdown?: string | undefined;
  junit?: string | undefined;
  /** The HTML report. */
  page?: string | undefined;
}

type ReportFormat = Exclude<keyof OutputOptions, "page"> | "html";

/** What the HTML report needs besides the result. */
export type BoardReportInput = Pick<BoardReportOptions, "checks" | "kicadCli" | "signal" | "onDraw">;

export async function writeReports(
  result: RunResult,
  root: string,
  outputs: OutputOptions,
  loaded: LoadedConfig,
  stdout: NodeJS.WritableStream,
  locale: Locale = "en",
  board: BoardReportInput = {},
): Promise<Partial<Record<ReportFormat, string>>> {
  const targets = reportTargets(outputs, loaded);
  const written = new Map<ReportFormat, string>();
  for (const [format, target] of targets) {
    const text = await reportText(format, result, locale, () => ({
      ...board,
      root,
      artifacts: target === "-" ? [] : reportLinks(root, targets, target),
    }));
    written.set(format, await writeOrStdout(root, target, text, stdout));
  }
  return Object.fromEntries(written);
}

function reportText(
  format: ReportFormat,
  result: RunResult,
  locale: Locale,
  page: () => BoardReportOptions,
): string | Promise<string> {
  switch (format) {
    case "json":
      return formatJson(result);
    case "sarif":
      return formatSarif(result);
    case "markdown":
      return formatMarkdown(result, [], undefined, locale);
    case "junit":
      return formatJunit(result);
    case "html":
      return createBoardReport(result, page());
  }
}

const REPORT_LABELS = new Map<ReportFormat, string>([
  ["json", "JSON report"],
  ["sarif", "SARIF report"],
  ["markdown", "Markdown report"],
  ["junit", "JUnit report"],
]);

/** Links from the page to the other reports of the same run. */
function reportLinks(root: string, targets: ReadonlyMap<ReportFormat, string>, pageTarget: string): ReportArtifact[] {
  const directory = path.dirname(path.resolve(root, normalizePathInput(pageTarget)));
  return [...REPORT_LABELS].flatMap(([format, label]) => {
    const target = targets.get(format);
    if (!target || target === "-") return [];
    const file = path.relative(directory, path.resolve(root, normalizePathInput(target)));
    return [{ label, href: file.split(path.sep).join("/") }];
  });
}

const REPORT_FORMATS: readonly ReportFormat[] = ["json", "sarif", "markdown", "junit", "html"];

/** Where each wanted report goes. An option of the command wins over the configuration. */
function reportTargets(outputs: OutputOptions, loaded: LoadedConfig): Map<ReportFormat, string> {
  const chosen = new Map<string, string>();
  const { page, ...others } = outputs;
  for (const [format, target] of [...Object.entries(loaded.config.report ?? {}), ...Object.entries(others)]) {
    if (typeof target === "string") chosen.set(format, target);
  }
  if (page) chosen.set("html", page);
  const targets = new Map<ReportFormat, string>();
  for (const format of REPORT_FORMATS) {
    const target = chosen.get(format);
    if (target) targets.set(format, target);
  }
  return targets;
}

async function writeOrStdout(
  root: string,
  target: string,
  content: string,
  stdout: NodeJS.WritableStream,
): Promise<string> {
  if (target === "-") {
    stdout.write(content);
    return "-";
  }
  const file = path.resolve(root, normalizePathInput(target));
  await writeTextFile(file, content);
  return file;
}
