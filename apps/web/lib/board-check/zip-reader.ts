import { namedBomTables } from "./bom-tables.js";
import {
  isProjectFile,
  MAX_PROJECT_BYTES,
  MAX_PROJECT_FILES,
  type ProjectFile,
  withoutTopFolder,
} from "./project-files.js";

/** A message the person can act on, for an archive that cannot be used. */
export class ZipError extends Error {}

const END = 0x06054b50;
const ENTRY = 0x02014b50;
const LOCAL = 0x04034b50;

function findEnd(view: DataView): number {
  const lowest = Math.max(0, view.byteLength - 22 - 0xffff);
  for (let at = view.byteLength - 22; at >= lowest; at -= 1) {
    if (view.getUint32(at, true) === END) return at;
  }
  throw new ZipError("This is not a ZIP file.");
}

/** Inflates one entry and stops as soon as it is larger than the archive said it would be. */
async function inflate(bytes: Uint8Array, size: number): Promise<Uint8Array> {
  const stream = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const out = new Uint8Array(size);
  let at = 0;
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (at + value.byteLength > size) {
      await reader.cancel();
      throw new ZipError("The ZIP file is damaged.");
    }
    out.set(value, at);
    at += value.byteLength;
  }
  if (at !== size) throw new ZipError("The ZIP file is damaged.");
  return out;
}

/** The bytes of one entry, stored as they are or deflated. */
async function unpacked(method: number, data: Uint8Array, size: number): Promise<Uint8Array> {
  if (method === 0) return data;
  if (method === 8) return inflate(data, size);
  throw new ZipError("The ZIP file uses a compression that cannot be read here.");
}

type Listed = Readonly<{
  path: string;
  encrypted: boolean;
  method: number;
  packedSize: number;
  size: number;
  local: number;
}>;

/** What the archive says it holds. Nothing is unpacked. */
function listed(archive: Uint8Array, view: DataView): Listed[] {
  const end = findEnd(view);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  if (count === 0xffff || at === 0xffffffff) throw new ZipError("The ZIP file is too large.");
  const entries: Listed[] = [];
  for (let index = 0; index < count; index += 1) {
    if (at + 46 > view.byteLength || view.getUint32(at, true) !== ENTRY) throw new ZipError("The ZIP file is damaged.");
    const encrypted = (view.getUint16(at + 8, true) & 1) === 1;
    const method = view.getUint16(at + 10, true);
    const packedSize = view.getUint32(at + 20, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const skip = nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const path = new TextDecoder().decode(archive.subarray(at + 46, at + 46 + nameLength));
    at += 46 + skip;
    entries.push({ path, encrypted, method, packedSize, size, local });
  }
  return entries;
}

async function contents(archive: Uint8Array, view: DataView, entry: Listed): Promise<Uint8Array> {
  if (entry.encrypted) throw new ZipError("The ZIP file is protected with a password.");
  if (entry.size > MAX_PROJECT_BYTES) throw new ZipError("The project is too large to check here.");
  const { local } = entry;
  if (local + 30 > view.byteLength || view.getUint32(local, true) !== LOCAL) {
    throw new ZipError("The ZIP file is damaged.");
  }
  const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
  return unpacked(entry.method, archive.subarray(start, start + entry.packedSize), entry.size);
}

/**
 * The KiCad files of a ZIP archive, and the BOM its settings name. Everything else in it is left
 * alone and never unpacked.
 */
export async function readProjectZip(archive: Uint8Array): Promise<ProjectFile[]> {
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const entries = listed(archive, view);
  const design = entries.filter((entry) => isProjectFile(entry.path));
  const boms = await namedBomTables(entries, design, (entry) => contents(archive, view, entry));
  const chosen = [...design, ...boms];
  if (chosen.length > MAX_PROJECT_FILES || chosen.reduce((sum, entry) => sum + entry.size, 0) > MAX_PROJECT_BYTES) {
    throw new ZipError("The project is too large to check here.");
  }
  const files: ProjectFile[] = [];
  for (const entry of chosen) files.push({ path: entry.path, bytes: await contents(archive, view, entry) });
  return withoutTopFolder(files);
}
