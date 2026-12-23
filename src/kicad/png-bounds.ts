import fs from "node:fs/promises";
import { inflateSync } from "node:zlib";

export interface RgbaImage {
  width: number;
  height: number;
  data: Buffer;
}

export interface PixelRect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const MAX_PNG_BYTES = 32 * 1024 * 1024;
const MAX_PNG_PIXELS = 40_000_000;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export async function readPng(file: string): Promise<RgbaImage | undefined> {
  try {
    const stat = await fs.stat(file);
    if (!stat.isFile() || stat.size === 0 || stat.size > MAX_PNG_BYTES) return undefined;
    return decodePng(await fs.readFile(file));
  } catch {
    return undefined;
  }
}

/** Decodes the non-interlaced 8-bit RGBA PNG that kicad-cli emits. */
export function decodePng(buffer: Buffer): RgbaImage | undefined {
  if (buffer.length < 8 || PNG_SIGNATURE.some((byte, index) => buffer[index] !== byte)) return undefined;
  const header = readPngHeader(buffer);
  if (!header) return undefined;
  const { width, height, idat } = header;
  let raw: Buffer;
  try {
    raw = inflateSync(Buffer.concat(idat));
  } catch {
    return undefined;
  }
  return unfilterPng(raw, width, height);
}

interface PngHeader {
  width: number;
  height: number;
  idat: Buffer[];
}

function readPngHeader(buffer: Buffer): PngHeader | undefined {
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let sawHeader = false;
  const idat: Buffer[] = [];
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("latin1", offset + 4, offset + 8);
    if (offset + 12 + length > buffer.length) return undefined;
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      if (length !== 13) return undefined;
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8] ?? 0;
      colorType = data[9] ?? 0;
      interlace = data[12] ?? 0;
      sawHeader = true;
    } else if (type === "IDAT") {
      idat.push(data);
    } else if (type === "IEND") {
      break;
    }
    offset += 12 + length;
  }
  // Only non-interlaced 8-bit RGBA is accepted; other modes would make the
  // transparent-background silhouette measurement unreliable.
  if (!sawHeader || idat.length === 0 || bitDepth !== 8 || colorType !== 6 || interlace !== 0) return undefined;
  if (!width || !height || width * height > MAX_PNG_PIXELS) return undefined;
  return { width, height, idat };
}

function unfilterPng(raw: Buffer, width: number, height: number): RgbaImage | undefined {
  const stride = width * 4;
  if (raw.length < (stride + 1) * height) return undefined;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)] ?? 255;
    const rowStart = y * (stride + 1) + 1;
    const row = raw.subarray(rowStart, rowStart + stride);
    const previous = y > 0 ? out.subarray((y - 1) * stride, y * stride) : undefined;
    const current = out.subarray(y * stride, (y + 1) * stride);
    if (!unfilterRow(filter, row, previous, current)) return undefined;
  }
  return { width, height, data: out };
}

function unfilterRow(filter: number, row: Buffer, previous: Buffer | undefined, current: Buffer): boolean {
  for (let x = 0; x < row.length; x += 1) {
    const left = x >= 4 ? (current[x - 4] ?? 0) : 0;
    const up = previous ? (previous[x] ?? 0) : 0;
    const upLeft = previous && x >= 4 ? (previous[x - 4] ?? 0) : 0;
    const value = row[x] ?? 0;
    current[x] = applyFilter(filter, value, left, up, upLeft);
    if (filter < 0 || filter > 4) return false;
  }
  return filter >= 0 && filter <= 4;
}

function applyFilter(filter: number, value: number, left: number, up: number, upLeft: number): number {
  if (filter === 0) return value;
  if (filter === 1) return (value + left) & 0xff;
  if (filter === 2) return (value + up) & 0xff;
  if (filter === 3) return (value + ((left + up) >> 1)) & 0xff;
  return (value + paeth(left, up, upLeft)) & 0xff;
}

function paeth(left: number, up: number, upLeft: number): number {
  const estimate = left + up - upLeft;
  const distanceLeft = Math.abs(estimate - left);
  const distanceUp = Math.abs(estimate - up);
  const distanceUpLeft = Math.abs(estimate - upLeft);
  if (distanceLeft <= distanceUp && distanceLeft <= distanceUpLeft) return left;
  return distanceUp <= distanceUpLeft ? up : upLeft;
}

/** Bounding box of pixels whose alpha is at least `alphaMin` (default 200). */
export function opaqueBounds(image: RgbaImage, alphaMin = 200): PixelRect | undefined {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const alpha = image.data[(y * image.width + x) * 4 + 3] ?? 0;
      if (alpha < alphaMin) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0 || maxY < 0) return undefined;
  return { minX, minY, maxX, maxY };
}

export function photoRect(
  image: RgbaImage,
  alphaMin = 200,
): { x: number; y: number; width: number; height: number } | undefined {
  const box = opaqueBounds(image, alphaMin);
  if (!box) return undefined;
  return {
    x: box.minX / image.width,
    y: box.minY / image.height,
    width: (box.maxX + 1 - box.minX) / image.width,
    height: (box.maxY + 1 - box.minY) / image.height,
  };
}
