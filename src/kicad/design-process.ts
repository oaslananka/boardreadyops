import path from "node:path";
import { withCleanup } from "../util/cleanup.js";
import { fileMtimeMs, pathExists, removeFile } from "../util/fs.js";
import { type ProcessOptions, type ProcessResult, runProcess } from "../util/process.js";

/** kicad-cli locks the project while it loads it. A lock from later belongs to somebody else. */
const OWN_LOCK_MS = 5000;

/** The commands that work on a project now. Only the last one can tell what they left. */
interface ProjectUse {
  commands: number;
  hadViewState: Promise<boolean>;
}

const projectsInUse = new Map<string, ProjectUse>();

/**
 * Runs kicad-cli on a design file and removes what it leaves next to it: the view state of the editor, which it
 * always writes, and its lock, which it cannot remove when it is ended early. Files of an open KiCad stay.
 */
export async function runOnDesign(
  file: string,
  command: string,
  args: string[],
  options: ProcessOptions = {},
): Promise<ProcessResult> {
  const { dir, base, name } = path.parse(path.resolve(file));
  const viewState = path.join(dir, `${name}.kicad_prl`);
  const locks = [`~${base}.lck`, `~${name}.kicad_pro.lck`].map((lock) => path.join(dir, lock));
  const use = projectsInUse.get(viewState) ?? { commands: 0, hadViewState: pathExists(viewState) };
  use.commands += 1;
  projectsInUse.set(viewState, use);
  return withCleanup(
    async () => {
      const hadViewState = await use.hadViewState;
      return withCleanup(
        () => runWithLocks(locks, command, args, options),
        async () => {
          if (use.commands === 1 && !hadViewState) await removeViewState(viewState, locks, Date.now());
        },
      );
    },
    () => {
      use.commands -= 1;
      if (use.commands === 0) projectsInUse.delete(viewState);
    },
  );
}

async function runWithLocks(
  locks: readonly string[],
  command: string,
  args: string[],
  options: ProcessOptions,
): Promise<ProcessResult> {
  const taken = await Promise.all(locks.map(pathExists));
  const free = locks.filter((_lock, index) => taken.at(index) === false);
  const startedAt = Date.now();
  let finished = false;
  return withCleanup(
    async () => {
      const result = await runProcess(command, args, options);
      finished = !result.timedOut;
      return result;
    },
    async () => {
      if (!finished) await removeOwnLocks(free, startedAt);
    },
  );
}

async function removeOwnLocks(locks: readonly string[], startedAt: number): Promise<void> {
  const written = await Promise.all(locks.map(fileMtimeMs));
  // File systems store times less exactly than the clock does.
  const own = (at = 0): boolean => at >= startedAt - 1000 && at <= startedAt + OWN_LOCK_MS;
  await Promise.all(locks.filter((_lock, index) => own(written.at(index))).map(removeFile));
}

async function removeViewState(viewState: string, locks: readonly string[], endedAt: number): Promise<void> {
  const open = await Promise.all(locks.map(pathExists));
  if (open.includes(true)) return;
  const writtenAt = await fileMtimeMs(viewState);
  if (writtenAt !== undefined && writtenAt <= endedAt) await removeFile(viewState);
}
