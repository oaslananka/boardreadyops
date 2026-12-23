import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { readBinaryFileLimited, readTextFile, readTextFileLimited, sha256File } from "../../../src/util/fs.js";

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

async function withTempFile(bytes: Buffer): Promise<string> {
  const root = await mkdtemp(path.join(os.tmpdir(), "boardreadyops-readtextfile-"));
  roots.push(root);
  const file = path.join(root, "input.txt");
  await writeFile(file, bytes);
  return file;
}

describe("readTextFile", () => {
  it("returns file content unchanged when there is no BOM", async () => {
    const file = await withTempFile(Buffer.from("Reference,Value\nR1,10k\n", "utf8"));
    expect(await readTextFile(file)).toBe("Reference,Value\nR1,10k\n");
  });

  it("strips a leading UTF-8 BOM so the first header cell is not corrupted", async () => {
    const bom = Buffer.from([0xef, 0xbb, 0xbf]);
    const file = await withTempFile(Buffer.concat([bom, Buffer.from("Reference,Value\nR1,10k\n", "utf8")]));
    const text = await readTextFile(file);
    expect(text).toBe("Reference,Value\nR1,10k\n");
    expect(text.charCodeAt(0)).not.toBe(0xfeff);
  });

  it("does not strip a U+FEFF that is not the first character", async () => {
    const file = await withTempFile(Buffer.from("a﻿b", "utf8"));
    expect(await readTextFile(file)).toBe("a﻿b");
  });
});

describe("size-limited readers", () => {
  const content = Buffer.from("R1,10kΩ\n", "utf8");

  it.each([
    ["text", readTextFileLimited, content.toString("utf8")],
    ["binary", readBinaryFileLimited, content],
  ] as const)("returns %s up to the limit and only the size beyond it", async (_kind, read, value) => {
    const file = await withTempFile(content);
    const bytes = content.byteLength;
    expect(await read(file, bytes)).toEqual({ status: "ok", value, bytes });
    expect(await read(file, bytes - 1)).toEqual({ status: "tooLarge", bytes });
  });

  it.each([
    ["text", readTextFileLimited],
    ["binary", readBinaryFileLimited],
  ] as const)("reports a missing file and a folder as missing (%s)", async (_kind, read) => {
    const file = await withTempFile(content);
    expect(await read(`${file}.absent`, 100)).toEqual({ status: "missing" });
    expect(await read(path.dirname(file), 100)).toEqual({ status: "missing" });
  });

  it("measures text on disk and strips the byte order mark", async () => {
    const file = await withTempFile(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from("ab")]));
    expect(await readTextFileLimited(file, 5)).toEqual({ status: "ok", value: "ab", bytes: 5 });
    const invalid = await withTempFile(Buffer.from([0xff, 0xff]));
    expect(await readTextFileLimited(invalid, 2)).toEqual({ status: "ok", value: "\ufffd\ufffd", bytes: 2 });
  });
});

describe("sha256File", () => {
  it("returns digest and size, and rejects for a missing file", async () => {
    const file = await withTempFile(Buffer.from("abc"));
    expect(await sha256File(file)).toEqual({
      sha256: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
      bytes: 3,
    });
    await expect(sha256File(`${file}.absent`)).rejects.toThrow();
  });
});
