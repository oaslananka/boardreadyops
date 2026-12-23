import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export type BoundedFileRead<T> =
  | { status: "ok"; value: T; bytes: number }
  | { status: "missing" }
  | { status: "tooLarge"; bytes: number };

async function withFileContent<T>(file: string, use: (content: Buffer) => T): Promise<T> {
  const content = await fs.readFile(file);
  return use(content);
}

export function sha256File(file: string): Promise<{ sha256: string; bytes: number }> {
  return withFileContent(file, (content) => ({
    sha256: createHash("sha256").update(content).digest("hex"),
    bytes: content.byteLength,
  }));
}

export async function pathExists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

export async function readTextFile(file: string): Promise<string> {
  const text = await fs.readFile(file, "utf8");
  // Node's utf8 decoder does not strip a leading UTF-8 BOM (U+FEFF); it stays as the first
  // character. Common exporters (Excel, some KiCad BOM plugins) write one, which would
  // otherwise corrupt the first CSV header cell or make JSON.parse/YAML parsing fail.
  return text.codePointAt(0) === 0xfeff ? text.slice(1) : text;
}

function withinLimit<T>(value: T, bytes: number, maxBytes: number): BoundedFileRead<T> {
  return bytes > maxBytes ? { status: "tooLarge", bytes } : { status: "ok", value, bytes };
}

/** Reads a UTF-8 text file with the limit on its size on disk. */
export async function readTextFileLimited(file: string, maxBytes: number): Promise<BoundedFileRead<string>> {
  const read = await readBinaryFileLimited(file, maxBytes);
  // TextDecoder drops a leading byte order mark, as readTextFile does.
  return read.status === "ok" ? { ...read, value: new TextDecoder().decode(read.value) } : read;
}

/** Reads a binary file; a missing or unreadable file is a result, not an error. */
export async function readBinaryFileLimited(file: string, maxBytes: number): Promise<BoundedFileRead<Buffer>> {
  try {
    return await withFileContent(file, (content) => withinLimit(content, content.byteLength, maxBytes));
  } catch {
    return { status: "missing" };
  }
}

export function createTempDirectory(prefix: string): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix));
}

export async function removePath(target: string): Promise<void> {
  await fs.rm(target, { recursive: true, force: true }).catch(() => undefined);
}

export async function removeFile(file: string): Promise<void> {
  await fs.rm(file, { force: true }).catch(() => undefined);
}

export async function writeTextFile(file: string, text: string): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, text, "utf8");
}

export async function fileMtimeMs(file: string): Promise<number | undefined> {
  try {
    return (await fs.stat(file)).mtimeMs;
  } catch {
    return undefined;
  }
}
