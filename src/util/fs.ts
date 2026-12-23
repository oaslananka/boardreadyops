import { createHash } from "node:crypto";
import { constants } from "node:fs";
import fs, { type FileHandle, open } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export type BoundedFileRead<T> =
  | { status: "ok"; value: T; bytes: number }
  | { status: "missing" }
  | { status: "tooLarge"; bytes: number };

export async function sha256File(file: string): Promise<{ sha256: string; bytes: number }> {
  const content = await fs.readFile(file);
  return { sha256: createHash("sha256").update(content).digest("hex"), bytes: content.byteLength };
}

export async function pathExists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

function stripBom(text: string): string {
  return text.codePointAt(0) === 0xfeff ? text.slice(1) : text;
}

export async function readTextFile(file: string): Promise<string> {
  // Node's utf8 decoder does not strip a leading UTF-8 BOM (U+FEFF); it stays as the first
  // character. Common exporters (Excel, some KiCad BOM plugins) write one, which would
  // otherwise corrupt the first CSV header cell or make JSON.parse/YAML parsing fail.
  return stripBom(await fs.readFile(file, "utf8"));
}

async function readFileLimited(file: string, maxBytes: number): Promise<BoundedFileRead<Buffer>> {
  let handle: FileHandle | undefined;
  try {
    handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    const stat = await handle.stat();
    if (!stat.isFile()) return { status: "missing" };
    if (stat.size > maxBytes) return { status: "tooLarge", bytes: stat.size };
    const value = await handle.readFile();
    return { status: "ok", value, bytes: stat.size };
  } catch {
    return { status: "missing" };
  } finally {
    await handle?.close().catch(() => undefined);
  }
}

export async function readTextFileLimited(file: string, maxBytes: number): Promise<BoundedFileRead<string>> {
  const read = await readFileLimited(file, maxBytes);
  if (read.status !== "ok") return read;
  return { status: "ok", value: stripBom(read.value.toString("utf8")), bytes: read.bytes };
}

export async function readBinaryFileLimited(file: string, maxBytes: number): Promise<BoundedFileRead<Buffer>> {
  return readFileLimited(file, maxBytes);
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
