import type { RuleCheck } from "../core/context.js";
import type { RunResult } from "../core/result.js";
import { type Locale, t } from "../i18n/t.js";
import { withCleanup } from "../util/cleanup.js";
import { LiveReport } from "./live-report.js";
import { type LiveServer, startLiveServer } from "./live-server.js";
import { followProject } from "./project-watch.js";

interface CheckedRun {
  result: RunResult;
  checks: readonly RuleCheck[];
  /** Reports that the run wrote. */
  files: readonly string[];
}

interface WatchOptions {
  root: string;
  streams: { stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream };
  quiet: boolean;
  locale: Locale;
  /** Ends the watching, like Ctrl+C. */
  signal?: AbortSignal | undefined;
  check(signal: AbortSignal): Promise<CheckedRun>;
  /** Shows every result in a page on this computer. */
  live?: { kicadCli?: string | undefined; open?: ((address: string) => Promise<boolean>) | undefined } | undefined;
}

const STOP_SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

/** Checks the project after every save until the person stops it. Then nothing that it started is left. */
export async function watchRun(options: WatchOptions): Promise<void> {
  const stop = new AbortController();
  const end = (): void => {
    stop.abort();
  };
  for (const name of STOP_SIGNALS) process.once(name, end);
  const server = options.live ? await startLiveServer() : undefined;
  await withCleanup(
    () => follow(options, server, options.signal ? AbortSignal.any([options.signal, stop.signal]) : stop.signal),
    async () => {
      for (const name of STOP_SIGNALS) process.off(name, end);
      await server?.close();
    },
  );
}

async function follow(options: WatchOptions, server: LiveServer | undefined, signal: AbortSignal): Promise<void> {
  const { root, streams, live, locale } = options;
  const report = server && new LiveReport(server, { root, kicadCli: live?.kicadCli });
  const ownFiles = new Set<string>();
  let opened = false;

  const showPage = (address: string): void => {
    streams.stdout.write(`${t("cli.watch.page", { address }, locale)}\n`);
    if (opened) return;
    opened = true;
    void live?.open?.(address).then((started) => {
      if (!started) streams.stdout.write(`${t("cli.watch.openYourself", {}, locale)}\n`);
    });
  };

  if (!options.quiet) streams.stdout.write(`\n${t("cli.watch.start", { root }, locale)}\n`);
  await followProject({
    root,
    signal,
    isOwnFile: (file) => ownFiles.has(file),
    async run(runSignal) {
      server?.say("checking");
      const { files, ...checked } = await options.check(runSignal);
      for (const file of files) ownFiles.add(file);
      if (!server || checked.result.projects.length === 0) return;
      let shown = false;
      await report?.show({
        ...checked,
        signal: runSignal,
        onShown: () => {
          if (!shown) showPage(server.address);
          shown = true;
        },
      });
    },
    onError(error) {
      const reason = error instanceof Error ? error.message : String(error);
      streams.stderr.write(`${t("cli.watch.failed", { reason }, locale)}\n`);
      server?.say("failed", reason);
    },
  });
}
