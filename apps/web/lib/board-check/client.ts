import { namedBomTables } from "./bom-tables.js";
import {
  isProjectFile,
  MAX_PACKED_BYTES,
  MAX_PROJECT_BYTES,
  type ProjectFile,
  packProject,
  withoutTopFolder,
} from "./project-files.js";
import { readProjectZip } from "./zip-reader.js";

export type Picked = Readonly<{ file: File; path: string }>;

export type CheckAnswer = Readonly<{ report: string; order?: File; orderCode?: string }>;

const MAX_ARCHIVE_BYTES = 300_000_000;

/** The files of the folder that was chosen, with their paths inside it. */
export function pickedFrom(list: Iterable<File>): Picked[] {
  return Array.from(list, (file) => ({ file, path: file.webkitRelativePath || file.name }));
}

async function entryFiles(entry: FileSystemEntry, prefix: string, found: Picked[]): Promise<void> {
  if (found.length > 20_000) return;
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
    found.push({ file, path: `${prefix}${entry.name}` });
    return;
  }
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  for (;;) {
    // A browser hands out a folder in batches and ends with an empty one.
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
    if (batch.length === 0) return;
    for (const child of batch) await entryFiles(child, `${prefix}${entry.name}/`, found);
  }
}

/** What was dropped on the page, folders included. */
export async function pickedFromDrop(data: DataTransfer): Promise<Picked[]> {
  // The entries must be taken before the first await, after which the browser empties the list.
  const entries = Array.from(data.items, (item) => item.webkitGetAsEntry?.()).filter((entry) => entry != null);
  if (entries.length === 0) return pickedFrom(data.files);
  const found: Picked[] = [];
  for (const entry of entries) await entryFiles(entry, "", found);
  return found;
}

/** The KiCad files of a ZIP or of a set of files, and the BOM the settings name. Nothing else leaves the computer. */
export async function projectFiles(picked: readonly Picked[]): Promise<ProjectFile[]> {
  const [only] = picked;
  if (picked.length === 1 && only && /\.zip$/iu.test(only.file.name)) {
    if (only.file.size > MAX_ARCHIVE_BYTES) throw new Error("The ZIP file is too large to open here.");
    return readProjectZip(new Uint8Array(await only.file.arrayBuffer()));
  }
  const bytesOf = async (entry: Picked) => new Uint8Array(await entry.file.arrayBuffer());
  const design = picked.filter((entry) => isProjectFile(entry.path));
  const chosen = [...design, ...(await namedBomTables(picked, design, bytesOf))];
  if (chosen.reduce((total, entry) => total + entry.file.size, 0) > MAX_PROJECT_BYTES) {
    throw new Error("The project is too large to check here.");
  }
  const files = await Promise.all(chosen.map(async (entry) => ({ path: entry.path, bytes: await bytesOf(entry) })));
  return withoutTopFolder(files);
}

/** The project as one compressed upload. */
export async function compressedProject(files: readonly ProjectFile[]): Promise<Blob> {
  const stream = new Blob([packProject(files)]).stream().pipeThrough(new CompressionStream("gzip"));
  const packed = await new Response(stream).blob();
  if (packed.size > MAX_PACKED_BYTES) {
    throw new Error("The project is too large to check here. Run npx boardreadyops in its folder instead.");
  }
  return packed;
}

/** Asks for a check and reads the report, and the order package when there is one. */
export async function requestCheck(url: string, body?: Blob): Promise<CheckAnswer> {
  const response = await fetch(url, {
    method: "POST",
    ...(body ? { body, headers: { "content-type": "application/gzip" } } : {}),
  });
  if (!response.ok) {
    const answer = (await response.json().catch(() => undefined)) as { error?: unknown } | undefined;
    throw new Error(typeof answer?.error === "string" ? answer.error : "The board could not be checked.");
  }
  const form = await response.formData();
  const report = form.get("report");
  if (!(report instanceof File)) throw new Error("The board could not be checked.");
  const order = form.get("order");
  const orderCode = form.get("orderCode");
  return {
    report: await report.text(),
    ...(order instanceof File ? { order } : {}),
    ...(typeof orderCode === "string" ? { orderCode } : {}),
  };
}
