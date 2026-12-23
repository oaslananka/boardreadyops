import os from "node:os";
import path from "node:path";
import { createTempDirectory, readTextFileLimited, removePath, writeTextFile } from "../util/fs.js";
import { oncePerRun } from "../util/run-scope.js";
import { MAX_KICAD_TEXT_BYTES } from "./project-model.js";
import { findSexprLists, parseSexprDocument, sexprChildValue, sexprSourceText } from "./sexpr.js";
import { parseKicadVersion } from "./version.js";

/**
 * kicad-cli loads every library of the global tables at each start, which takes much longer than the
 * check itself. A check only looks at the libraries that the design names. This module makes a
 * temporary copy of the user's settings whose global tables hold these libraries alone. Whenever
 * something is not fully understood there is no copy, and KiCad runs with the usual settings.
 */

const TABLES = ["sym-lib-table", "fp-lib-table"] as const;
/** The settings that kicad-cli reads. The first one holds the path variables that a table may contain. */
const SETTINGS = ["kicad_common.json", "eeschema.json", "pcbnew.json"];
const DESIGN_EXTENSIONS = new Set([".kicad_sch", ".kicad_pcb"]);
const MAX_TABLE_BYTES = 8 * 1024 * 1024;
const MAX_TABLE_DEPTH = 5;
const MAX_SHEETS = 500;

const QUOTED_TEXT = /"((?:[^"\\\n]|\\.)*)"/gu;
/** Boards of older versions have no quotes around names without spaces. */
const PLAIN_NAME = /\((?:footprint|module|lib_id) ([^\s":()]+):/gu;
/** KiCad writes characters that a name must not contain as words, for example {slash}. */
const REPLACED_CHARACTER = /\{[a-z]+\}/u;
const SHEET_FILE = /\(property\s+"Sheet ?file"\s+"([^"\n]+)"/gu;

interface LibraryRow {
  name: string;
  source: string;
}

interface LibraryTable {
  /** Everything before the first row, such as `(sym_lib_table (version 7)`. */
  head: string;
  rows: LibraryRow[];
}

export interface UsedLibrariesConfig {
  /** Value for KICAD_CONFIG_HOME. */
  home: string;
  remove(): Promise<void>;
}

export async function createUsedLibrariesConfig(
  designFile: string,
  kicadVersion: string | undefined,
): Promise<UsedLibrariesConfig | undefined> {
  const settings = userSettingsDirectory(kicadVersion);
  const extension = path.extname(designFile);
  if (!settings || !DESIGN_EXTENSIONS.has(extension)) return undefined;
  const stem = designFile.slice(0, -extension.length);
  const [used, ...tables] = await Promise.all([
    oncePerRun(`libraries of ${stem}`, () => usedLibraries(stem)),
    ...TABLES.map((name) => path.join(settings.directory, name)).map((table) =>
      oncePerRun(`read ${table}`, () => readTable(table)),
    ),
  ]);
  if (!used) return undefined;
  const files: [string, string][] = [];
  for (const [index, table] of TABLES.entries()) {
    const read = tables.at(index);
    if (!read) return undefined;
    const kept = read.rows.filter((row) => used.has(row.name)).map((row) => row.source);
    files.push([table, [read.head, ...kept, ")", ""].join("\n")]);
  }
  for (const name of SETTINGS) {
    const read = await readTextFileLimited(path.join(settings.directory, name), MAX_TABLE_BYTES);
    if (read.status === "ok") files.push([name, read.value]);
  }
  const home = await createTempDirectory("boardreadyops-kicad-");
  await Promise.all(files.map(([name, text]) => writeTextFile(path.join(home, settings.version, name), text)));
  return { home, remove: () => removePath(home) };
}

/** Where KiCad keeps the settings of the user, for example ~/.config/kicad/10.0. */
function userSettingsDirectory(kicadVersion: string | undefined): { directory: string; version: string } | undefined {
  const parsed = parseKicadVersion(kicadVersion ?? "");
  if (!parsed) return undefined;
  const version = `${parsed.major}.${parsed.minor}`;
  return { directory: path.join(settingsHome(), version), version };
}

function settingsHome(): string {
  const { KICAD_CONFIG_HOME: configured, APPDATA: appData, XDG_CONFIG_HOME: xdg } = process.env;
  if (configured) return configured;
  if (process.platform === "win32") return path.join(appData ?? path.join(os.homedir(), "AppData", "Roaming"), "kicad");
  if (process.platform === "darwin") return path.join(os.homedir(), "Library", "Preferences", "kicad");
  return path.join(xdg || path.join(os.homedir(), ".config"), "kicad");
}

/** A global table with the rows of the tables it includes, or undefined when one cannot be read. */
async function readTable(file: string, depth = 0): Promise<LibraryTable | undefined> {
  if (depth > MAX_TABLE_DEPTH) return undefined;
  const read = await readTextFileLimited(file, MAX_TABLE_BYTES);
  if (read.status !== "ok") return undefined;
  const document = parseSexprDocument(read.value);
  const lists = findSexprLists(document, "lib");
  const start = lists.at(0)?.span.start.offset;
  if (document.errors.length > 0 || start === undefined) return undefined;
  const rows: LibraryRow[] = [];
  for (const list of lists) {
    const name = sexprChildValue(list, "name");
    const uri = sexprChildValue(list, "uri");
    if (name === undefined || uri === undefined) return undefined;
    if (sexprChildValue(list, "type") !== "Table") {
      rows.push({ name, source: sexprSourceText(read.value, list) });
      continue;
    }
    const included = path.isAbsolute(uri) ? await readTable(uri, depth + 1) : undefined;
    if (!included) return undefined;
    rows.push(...included.rows);
  }
  return { head: read.value.slice(0, start).trimEnd(), rows };
}

/** Every library that the board, the schematic and its sheets name, or undefined when a part cannot be read. */
async function usedLibraries(stem: string): Promise<Set<string> | undefined> {
  const used = new Set<string>();
  const own = [...DESIGN_EXTENSIONS].map((extension) => `${stem}${extension}`);
  const files = new Set(own);
  // Sheets found on the way are added to the set, and the loop goes on with them.
  for (const file of files) {
    if (files.size > MAX_SHEETS) return undefined;
    const read = await readTextFileLimited(file, MAX_KICAD_TEXT_BYTES);
    // A project may have only a board or only a schematic.
    if (read.status === "missing" && own.includes(file)) continue;
    if (read.status !== "ok") return undefined;
    addLibraryNames(read.value, used);
    for (const [, sheet] of read.value.matchAll(SHEET_FILE)) {
      if (sheet === undefined || sheet.includes("${")) return undefined;
      files.add(path.resolve(path.dirname(file), sheet));
    }
  }
  return [...used].some((name) => REPLACED_CHARACTER.test(name)) ? undefined : used;
}

/** Collects everything in front of a colon. A name too many does no harm, a missing one would. */
function addLibraryNames(text: string, used: Set<string>): void {
  for (const [, quoted = ""] of text.matchAll(QUOTED_TEXT)) {
    const colon = quoted.indexOf(":");
    if (colon > 0) used.add(quoted.slice(0, colon));
  }
  for (const [, name = ""] of text.matchAll(PLAIN_NAME)) used.add(name);
}
