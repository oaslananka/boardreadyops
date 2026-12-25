/**
 * The files of a KiCad project that a web check needs, and the one form they are sent in.
 * Used by the browser and the server, so it takes no Node or DOM dependency.
 */
export type ProjectFile = Readonly<{ path: string; bytes: Uint8Array }>;

/** What one request to a Vercel function may hold, with room for the request itself. */
export const MAX_PACKED_BYTES = 4_000_000;
export const MAX_PROJECT_BYTES = 80_000_000;
export const MAX_PROJECT_FILES = 800;

const DESIGN_FILE = /\.(?:kicad_pcb|kicad_sch|kicad_pro|kicad_dru|kicad_sym|kicad_mod|kicad_wks)$/iu;
const NAMED_FILES = new Set(["sym-lib-table", "fp-lib-table", "boardreadyops.yml"]);
// KiCad keeps earlier copies of a design in the backup folders; they are not the project.
const SKIPPED_FOLDER = /^(?:\..*|__MACOSX|.*-backups|_restore_backup.*)$/u;

/** A relative path inside the project, with no way out of it. */
function isSafePath(path: string): boolean {
  if (path.length === 0 || path.length > 240 || path.startsWith("/")) return false;
  // biome-ignore lint/suspicious/noControlCharactersInRegex: a control character in a file name is refused.
  if (/[\u0000-\u001f\\:]/u.test(path)) return false;
  return path.split("/").every((part) => part !== "" && part !== "." && part !== "..");
}

/** The file name, for a path that stays inside the project and outside the folders that are not it. */
function projectName(path: string): string | undefined {
  if (!isSafePath(path)) return undefined;
  const parts = path.split("/");
  const name = parts.pop() ?? "";
  if (parts.some((part) => SKIPPED_FOLDER.test(part)) || name.startsWith("._")) return undefined;
  return name;
}

export function isProjectFile(path: string): boolean {
  const name = projectName(path);
  return name !== undefined && (DESIGN_FILE.test(name) || NAMED_FILES.has(name));
}

/** A table inside the project: the only other file a check takes, when the settings file names it as a BOM. */
export function isBomTable(path: string): boolean {
  return /\.(?:csv|tsv)$/iu.test(projectName(path) ?? "");
}

/** The folder every path is in, with its slash, or nothing when they do not share one. */
export function topFolder(paths: readonly string[]): string {
  const top = paths[0]?.slice(0, paths[0].indexOf("/") + 1) ?? "";
  return top && paths.every((path) => path.startsWith(top)) ? top : "";
}

/**
 * A ZIP of a repository, and a chosen folder, keep everything under one folder of their own. The
 * project starts inside it: that is where its settings file is and what its paths are told from.
 */
export function withoutTopFolder(files: readonly ProjectFile[]): ProjectFile[] {
  const top = topFolder(files.map((file) => file.path));
  return files.map((file) => ({ path: file.path.slice(top.length), bytes: file.bytes }));
}

/** Whether there is a board or a schematic to check. */
export function hasDesign(files: readonly ProjectFile[]): boolean {
  return files.some((file) => /\.kicad_(?:pcb|sch)$/iu.test(file.path));
}

/** Four bytes of header length, a JSON list of paths and sizes, then the contents in that order. */
export function packProject(files: readonly ProjectFile[]): Uint8Array<ArrayBuffer> {
  const header = new TextEncoder().encode(
    JSON.stringify(files.map((file) => [file.path, file.bytes.byteLength] as const)),
  );
  const total = files.reduce((sum, file) => sum + file.bytes.byteLength, 4 + header.byteLength);
  const packed = new Uint8Array(total);
  new DataView(packed.buffer).setUint32(0, header.byteLength);
  packed.set(header, 4);
  let at = 4 + header.byteLength;
  for (const file of files) {
    packed.set(file.bytes, at);
    at += file.bytes.byteLength;
  }
  return packed;
}

/** Reads a packed project. Throws on anything that is not exactly what packProject writes. */
export function unpackProject(packed: Uint8Array): ProjectFile[] {
  const invalid = () => new Error("The upload is not a packed project.");
  if (packed.byteLength < 4) throw invalid();
  const length = new DataView(packed.buffer, packed.byteOffset, 4).getUint32(0);
  if (length > packed.byteLength - 4) throw invalid();
  const header: unknown = JSON.parse(new TextDecoder().decode(packed.subarray(4, 4 + length)));
  if (!Array.isArray(header) || header.length > MAX_PROJECT_FILES) throw invalid();
  let at = 4 + length;
  const files = header.map((entry: unknown): ProjectFile => {
    const [path, size] = Array.isArray(entry) ? (entry as unknown[]) : [];
    if (typeof path !== "string" || !(isProjectFile(path) || isBomTable(path))) throw invalid();
    if (typeof size !== "number" || !Number.isSafeInteger(size) || size < 0 || size > packed.byteLength - at) {
      throw invalid();
    }
    const bytes = packed.subarray(at, at + size);
    at += size;
    return { path, bytes };
  });
  if (at !== packed.byteLength) throw invalid();
  return files;
}
