import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { deflateSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { opaqueBounds, readPng, readPngAsset } from "../../../src/kicad/png-bounds.js";
import { encodePng, fillRect, makeRgba } from "./png-fixture.js";

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
});

async function writeTemp(name: string, data: Buffer): Promise<string> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "png-bounds-test-"));
  roots.push(root);
  const file = path.join(root, name);
  await fs.writeFile(file, data);
  return file;
}

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function rawChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  return Buffer.concat([length, Buffer.from(type, "latin1"), data, Buffer.alloc(4)]);
}

interface PngOptions {
  signature?: Buffer;
  width?: number;
  height?: number;
  bitDepth?: number;
  colorType?: number;
  interlace?: number;
  ihdrLength?: number;
  raw?: Buffer;
  includeHeader?: boolean;
  includeData?: boolean;
  truncatedChunk?: boolean;
}

function customPng(options: PngOptions = {}): Buffer {
  const width = options.width ?? 1;
  const height = options.height ?? 1;
  const header = Buffer.alloc(options.ihdrLength ?? 13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = options.bitDepth ?? 8;
  header[9] = options.colorType ?? 6;
  header[12] = options.interlace ?? 0;
  const parts: Buffer[] = [options.signature ?? SIGNATURE];
  if (options.includeHeader !== false) parts.push(rawChunk("IHDR", header));
  if (options.includeData !== false) {
    const raw = options.raw ?? Buffer.alloc((width * 4 + 1) * height);
    parts.push(rawChunk("IDAT", deflateSync(raw)));
  }
  if (options.truncatedChunk) {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(99, 0);
    parts.push(length, Buffer.from("IDAT", "latin1"), Buffer.alloc(2));
  }
  parts.push(rawChunk("IEND", Buffer.alloc(0)));
  return Buffer.concat(parts);
}

describe("readPng and unfiltering", () => {
  it("decodes rows using filters 0 to 4", async () => {
    const image = makeRgba(4, 5, 0);
    fillRect(image, 0, 0, 4, 5, [10, 20, 30, 255]);
    fillRect(image, 1, 1, 2, 3, [200, 100, 50, 128]);
    fillRect(image, 3, 0, 1, 5, [5, 250, 100, 220]);
    const file = await writeTemp("filters.png", encodePng(image, [0, 1, 2, 3, 4]));
    const asset = await readPngAsset(file);
    expect(asset).toBeDefined();
    expect(asset).toMatchObject({ width: 4, height: 5 });
    expect((await readPng(file))?.data.equals(image.data)).toBe(true);
  });

  it("decodes the transparent pixel and paeth choices", async () => {
    const image = makeRgba(3, 1, 0);
    fillRect(image, 0, 0, 3, 1, [255, 0, 0, 255]);
    fillRect(image, 2, 0, 1, 1, [0, 255, 0, 255]);
    const file = await writeTemp("paeth.png", encodePng(image, [4]));
    const decoded = await readPng(file);
    expect(decoded?.data.equals(image.data)).toBe(true);
  });

  it("rejects wrong signatures and headers", async () => {
    const cases: Buffer[] = [
      Buffer.from("not a png"),
      Buffer.concat([Buffer.from([0, 1, 2, 3]), SIGNATURE.subarray(0, 4)]),
      customPng({ signature: Buffer.from("12345678") }),
      customPng({ ihdrLength: 12 }),
      customPng({ bitDepth: 16 }),
      customPng({ colorType: 2 }),
      customPng({ interlace: 1 }),
      customPng({ width: 0 }),
      customPng({ height: 0 }),
      customPng({ width: 20_000, height: 2_001, includeData: false }),
      customPng({ includeHeader: false }),
      customPng({ includeData: false }),
      customPng({ truncatedChunk: true }),
      customPng({ raw: Buffer.alloc(0), width: 2, height: 2 }),
    ];
    for (const [index, bytes] of cases.entries()) {
      const file = await writeTemp(`bad-${index}.png`, bytes);
      expect(await readPng(file)).toBeUndefined();
      expect(await readPngAsset(file)).toBeUndefined();
    }
    const unknownFilter = customPng({ raw: Buffer.from([5, 0, 0, 0, 0]), width: 1, height: 1 });
    expect(await readPng(await writeTemp("filter.png", unknownFilter))).toBeUndefined();
  });

  it("rejects invalid compressed data", async () => {
    const header = Buffer.alloc(13);
    header.writeUInt32BE(1, 0);
    header.writeUInt32BE(1, 4);
    header[8] = 8;
    header[9] = 6;
    const bytes = Buffer.concat([
      SIGNATURE,
      rawChunk("IHDR", header),
      rawChunk("IDAT", Buffer.from("not zlib", "utf8")),
      rawChunk("IEND", Buffer.alloc(0)),
    ]);
    const file = await writeTemp("bad-zlib.png", bytes);
    expect(await readPng(file)).toBeUndefined();
  });

  it("returns undefined for missing, empty and oversized files", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "png-bounds-test-"));
    roots.push(root);
    expect(await readPng(path.join(root, "missing.png"))).toBeUndefined();
    expect(await readPng(await writeTemp("empty.png", Buffer.alloc(0)))).toBeUndefined();
    const huge = path.join(root, "huge.png");
    const handle = await fs.open(huge, "w");
    try {
      await handle.truncate(33 * 1024 * 1024);
    } finally {
      await handle.close();
    }
    expect(await readPng(huge)).toBeUndefined();
  });
});

describe("opaqueBounds", () => {
  it("finds the bounding box over the alpha threshold", () => {
    const image = makeRgba(4, 3, 0);
    fillRect(image, 1, 1, 1, 1, [0, 0, 0, 100]);
    fillRect(image, 2, 2, 1, 1, [0, 0, 0, 255]);
    expect(opaqueBounds(image)).toEqual({ minX: 2, minY: 2, maxX: 2, maxY: 2 });
    expect(opaqueBounds(image, 50)).toEqual({ minX: 1, minY: 1, maxX: 2, maxY: 2 });
    expect(opaqueBounds(makeRgba(2, 2, 0))).toBeUndefined();
  });
});
