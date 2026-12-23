import path from "node:path";
import type { KicadDiagnostic } from "./parsers/drc-report.js";

/** The name that KiCad itself uses for the folder of the project. */
const PROJECT_FOLDER = "$" + "{KIPRJMOD}";
/** What can follow the name of a folder. Anything else belongs to a folder with a longer name. */
const AFTER_FOLDER = new Set([undefined, "/", "\\", "'", '"']);

/**
 * Some messages of KiCad name the folder of the project. With KiCad's own name for it, the same
 * finding stays the same finding on every computer, and a shared report shows no path of its user.
 */
export function withoutProjectFolder(diagnostic: KicadDiagnostic, inputFile: string): KicadDiagnostic {
  const folder = path.dirname(path.resolve(inputFile));
  if (folder === path.dirname(folder)) return diagnostic;
  const spellings = new Set([folder, folder.replaceAll("\\", "/")]);
  const rename = (text: string): string =>
    [...spellings].reduce((done, spelling) => renameFolder(done, spelling), text);
  return { ...diagnostic, message: rename(diagnostic.message), raw: renameIn(diagnostic.raw, rename) };
}

function renameFolder(text: string, folder: string): string {
  const [start = "", ...rest] = text.split(folder);
  return rest.reduce((done, next) => done + (AFTER_FOLDER.has(next[0]) ? PROJECT_FOLDER : folder) + next, start);
}

function renameIn<T>(value: T, rename: (text: string) => string): T;
function renameIn(value: unknown, rename: (text: string) => string): unknown {
  if (typeof value === "string") return rename(value);
  if (Array.isArray(value)) return value.map((entry) => renameIn(entry, rename));
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, renameIn(entry, rename)]));
}
