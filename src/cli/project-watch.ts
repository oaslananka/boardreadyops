import fs from "node:fs";
import path from "node:path";
import { sha256File } from "../util/fs.js";
import { globFiles } from "../util/glob.js";

const DESIGN_FILE =
  /\.(?:kicad_pro|kicad_sch|kicad_pcb|kicad_dru|csv|json)$|^(?:fp|sym)-lib-table$|boardreadyops\.ya?ml$/iu;
const SKIPPED_FOLDERS = new Set(["node_modules", "build", "dist", "coverage"]);
const QUIET_MS = 300;

/** Whether a change of this file can change the result. KiCad's own copies and generated folders cannot. */
export function isDesignFile(relative: string): boolean {
  const folders = relative.replaceAll("\\", "/").split("/");
  const name = folders.pop() ?? "";
  if (folders.some((folder) => folder.startsWith(".") || SKIPPED_FOLDERS.has(folder))) return false;
  return DESIGN_FILE.test(name) && !name.startsWith("_autosave-");
}

interface FollowOptions {
  root: string;
  /** Ends the current run and the watching. */
  signal: AbortSignal;
  /** Checks the project. A newer save aborts the signal of a run that it makes old. */
  run(signal: AbortSignal): Promise<void>;
  onError(error: unknown): void;
  /** Files that the runs write themselves. */
  isOwnFile(file: string): boolean;
  /** A run starts when nothing was saved for this long. */
  quietMs?: number;
  /** Reports saves. The one of the system, except in tests. */
  watch?: (
    folder: string,
    options: { recursive: true },
    listener: fs.WatchListener<string>,
  ) => Pick<fs.FSWatcher, "close">;
}

/** Checks the project now and again after every save, until the signal is aborted. */
export async function followProject(options: FollowOptions): Promise<void> {
  const { root, signal, quietMs = QUIET_MS, watch = fs.watch } = options;
  const contents = new Map<string, string>();
  const saved = new Set<string>();
  let current = new AbortController();
  let wake = (): void => undefined;
  let timer: NodeJS.Timeout | undefined;

  const start = async (): Promise<void> => {
    const files = [...saved].filter((file) => !options.isOwnFile(file));
    saved.clear();
    const changed = await Promise.all(files.map((file) => isNew(file, contents)));
    if (!changed.includes(true)) return;
    current.abort();
    wake();
  };
  const watcher = watch(root, { recursive: true }, (_event, name) => {
    if (!name || !isDesignFile(name)) return;
    saved.add(path.resolve(root, name));
    clearTimeout(timer);
    timer = setTimeout(() => {
      void start();
    }, quietMs);
  });
  signal.addEventListener("abort", () => {
    wake();
  });
  // A system can also report saves from before the watching began. The first run already sees them.
  const present = (await globFiles(root, ["**/*"])).filter((file) => isDesignFile(path.relative(root, file)));
  await Promise.all(present.map((file) => isNew(path.resolve(file), contents)));

  while (!signal.aborted) {
    current = new AbortController();
    const run = AbortSignal.any([signal, current.signal]);
    const next = new Promise<void>((resolve) => {
      wake = resolve;
    });
    await options.run(run).catch((error: unknown) => {
      if (!run.aborted) options.onError(error);
    });
    await next;
  }
  watcher.close();
  clearTimeout(timer);
}

/** Programs often write a file again without a change, and reading one can look like a save. */
async function isNew(file: string, contents: Map<string, string>): Promise<boolean> {
  const content = await sha256File(file).then(
    ({ sha256 }) => sha256,
    () => "gone",
  );
  if (contents.get(file) === content) return false;
  contents.set(file, content);
  return true;
}
