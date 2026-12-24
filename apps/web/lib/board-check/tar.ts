import { gzipSync } from "node:zlib";
import type { ProjectFile } from "./project-files.js";

const BLOCK = 512;

function header(name: string, size: number, type: "0" | "x"): Buffer {
  const block = Buffer.alloc(BLOCK);
  const octal = (value: number, at: number, length: number) =>
    block.write(`${value.toString(8).padStart(length - 1, "0")}\0`, at, "ascii");
  block.write(name, 0, 100, "utf8");
  octal(0o644, 100, 8);
  octal(1000, 108, 8);
  octal(1000, 116, 8);
  octal(size, 124, 12);
  octal(0, 136, 12);
  block.fill(" ", 148, 156);
  block.write(type, 156, "ascii");
  block.write("ustar\u000000", 257, "ascii");
  const sum = block.reduce((total, byte) => total + byte, 0);
  block.write(`${sum.toString(8).padStart(6, "0")}\0 `, 148, "ascii");
  return block;
}

/** A PAX record, whose length counts its own digits. */
function record(key: string, value: string): Buffer {
  const rest = ` ${key}=${value}\n`;
  let length = Buffer.byteLength(rest);
  while (String(length).length + Buffer.byteLength(rest) !== length) {
    length = String(length).length + Buffer.byteLength(rest);
  }
  return Buffer.from(`${length}${rest}`, "utf8");
}

function padded(bytes: Uint8Array): Buffer[] {
  return [Buffer.from(bytes), Buffer.alloc((BLOCK - (bytes.byteLength % BLOCK)) % BLOCK)];
}

/** The files as a gzipped tar archive, the form a sandbox takes them in. */
export function tarGzip(files: readonly ProjectFile[]): Buffer {
  const parts: Buffer[] = [];
  files.forEach((file, index) => {
    // A name that does not fit the old field, or is not ASCII, goes in a PAX record before the file.
    const long = Buffer.byteLength(file.path) > 99 || /[^\u0020-\u007e]/u.test(file.path);
    if (long) {
      const pax = record("path", file.path);
      parts.push(header(`pax/${index}`, pax.byteLength, "x"), ...padded(pax));
    }
    parts.push(header(long ? `file-${index}` : file.path, file.bytes.byteLength, "0"), ...padded(file.bytes));
  });
  parts.push(Buffer.alloc(2 * BLOCK));
  return gzipSync(Buffer.concat(parts), { level: 1 });
}
