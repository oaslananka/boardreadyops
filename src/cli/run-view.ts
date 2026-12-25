import type { RuleCheck } from "../core/context.js";
import type { RunResult } from "../core/result.js";
import { type Locale, t } from "../i18n/t.js";
import { emitAnnotations } from "../report/annotations.js";
import { firstRunNotice } from "../report/first-run-notice.js";
import { formatMarkdown } from "../report/markdown.js";
import { Progress } from "./progress.js";
import { runSummary } from "./run-summary.js";
import { type ColorMode, terminalColors, terminalColumns } from "./terminal.js";

/** What a run says while it works and when it is done. */
export interface RunView {
  start: () => void;
  progress: (done: number, total: number) => void;
  drawing: () => void;
  /** The checks are done. Reports are written afterwards, which can take several seconds. */
  checked(result: RunResult, checks: readonly RuleCheck[]): void;
  /** All reports are written. `files` are their places without the ones on standard output. */
  written(result: RunResult, files: readonly string[]): void;
  /** The page was given to the browser, or no browser could be started. */
  opened(started: boolean): void;
  /** Clears the progress, because the run ended without a result. */
  stop(): void;
  failed(): void;
}

interface RunViewOptions {
  streams: { stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream };
  color?: ColorMode | undefined;
  quiet: boolean;
  annotations: boolean;
  locale: Locale;
}

interface TerminalViewOptions extends RunViewOptions {
  root: string;
  /** A mistyped folder is told apart from a folder without a project. */
  rootExists: boolean;
  /** Tells how to get the page, because this run writes none. */
  pageHint: boolean;
}

/** For a person: a summary on one screen and the places of the reports. */
export function terminalView(options: TerminalViewOptions): RunView {
  const { stdout } = options.streams;
  const colors = terminalColors(stdout, options.color);
  const progress = progressOf(options);
  return {
    ...progress,
    checked(result, checks) {
      progress.stop();
      if (result.projects.length > 0) {
        stdout.write(`${runSummary({ result, checks, colors, columns: terminalColumns(stdout) })}\n`);
      } else {
        const problem = options.rootExists ? "cli.run.noProject" : "cli.run.noFolder";
        stdout.write(`\n${colors.bold(t(problem, {}, options.locale))}\n  ${options.root}\n`);
        stdout.write(`${t("cli.run.noProjectHint", {}, options.locale)}\n  npx boardreadyops <folder>\n\n`);
      }
    },
    written(result, files) {
      progress.stop();
      for (const file of files) stdout.write(`Report: ${file}\n`);
      if (options.pageHint && result.projects.length > 0) {
        stdout.write(`${t("cli.run.pageHint", {}, options.locale)}\n`);
      }
      annotate(result, options);
    },
    opened(started) {
      if (!started) stdout.write(`${t("cli.run.openYourself", {}, options.locale)}\n`);
    },
  };
}

/** For files, pipes and build servers: a status line, and the Markdown report when no other report was asked for. */
export function plainView(options: RunViewOptions & { markdown: boolean; notice: boolean }): RunView {
  const { stdout, stderr } = options.streams;
  const progress = progressOf(options);
  return {
    ...progress,
    checked(result) {
      progress.stop();
      if (options.quiet) return;
      stderr.write(`${statusLine(result, terminalColors(stderr, options.color))}\n`);
      const notice = options.notice ? firstRunNotice(result, options.locale) : undefined;
      if (notice) stderr.write(`${notice}\n`);
    },
    written(result) {
      progress.stop();
      if (options.markdown) stdout.write(formatMarkdown(result, [], undefined, options.locale));
      annotate(result, options);
    },
    opened: () => undefined,
  };
}

function progressOf({ streams, color, quiet }: RunViewOptions) {
  const colors = terminalColors(streams.stderr, color);
  const line = new Progress(streams.stderr, colors, quiet);
  return {
    start: () => {
      line.show("Reading the KiCad files");
    },
    progress: (done: number, total: number) => {
      line.show(`Checked ${done} of ${total}`);
    },
    drawing: () => {
      line.show("Drawing the board for the report");
    },
    stop: () => {
      line.clear();
    },
    failed: () => {
      line.clear();
      if (!quiet) streams.stderr.write(`💥 ${colors.red("Analysis Error!")}\n`);
    },
  };
}

function statusLine({ exitCode, findings }: RunResult, colors: ReturnType<typeof terminalColors>): string {
  if (exitCode !== 0) return `❌ ${colors.red("Preflight Failed!")}`;
  if (findings.length === 0) return `✨ ${colors.green("Preflight Passed!")}`;
  const words = findings.length === 1 ? "finding requires" : "findings require";
  const text = `Scan complete: ${findings.length} ${words} review (non-blocking).`;
  return `⚠️ ${colors.yellow(text)}`;
}

/** Only GitHub Actions reads annotations; everywhere else they are noise. */
function annotate(result: RunResult, { annotations, streams }: RunViewOptions): void {
  if (annotations && process.env.GITHUB_ACTIONS === "true") emitAnnotations(result.findings, streams.stderr);
}
