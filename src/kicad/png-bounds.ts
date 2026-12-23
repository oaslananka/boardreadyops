import { inflateSync } from "node:zlib";
import { readBinaryFileLimited } from "../util/fs.js";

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

export interface PngAsset {
  png: Buffer;
  image: RgbaImage;
}

const MAX_PNG_BYTES = 32 * 1024 * 1024;
const MAX_PNG_PIXELS = 40_000_000;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export async function readPng(file: string): Promise<RgbaImage | undefined> {
  const asset = await readPngAsset(file);
  return asset?.image;
}

export async function readPngAsset(file: string): Promise<PngAsset | undefined> {
  const read = await readBinaryFileLimited(file, MAX_PNG_BYTES);
  if (read.status !== "ok" || read.value.length === 0) return undefined;
  const image = decodePng(read.value);
  return image ? { png: read.value, image } : undefined;
}

/** Decodes the non-interlaced 8-bit RGBA PNG that kicad-cli emits. */
function decodePng(buffer: Buffer): RgbaImage | undefined {
  if (buffer.length < PNG_SIGNATURE.length || !buffer.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    return undefined;
  }
  const header = readPngHeader(buffer);
  if (!header) return undefined;
  let raw: Buffer;
  try {
    raw = inflateSync(Buffer.concat(header.idat));
  } catch {
    return undefined;
  }
  return unfilterPng(raw, header.width, header.height);
}

interface PngHeader {
  width: number;
  height: number;
  idat: Buffer[];
}

function readPngHeader(buffer: Buffer): PngHeader | undefined {
  let offset = PNG_SIGNATURE.length;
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
      bitDepth = data.at(8) ?? 0;
      colorType = data.at(9) ?? 0;
      interlace = data.at(12) ?? 0;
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
    const filter = raw.at(y * (stride + 1)) ?? 255;
    const rowStart = y * (stride + 1) + 1;
    const row = raw.subarray(rowStart, rowStart + stride);
    const previous = y > 0 ? out.subarray((y - 1) * stride, y * stride) : undefined;
    const current = out.subarray(y * stride, (y + 1) * stride);
    if (!unfilterRow(filter, row, previous, current)) return undefined;
  }
  return { width, height, data: out };
}

function unfilterRow(filter: number, row: Buffer, previous: Buffer | undefined, current: Buffer): boolean {
  switch (filter) {
    case 0:
      unfilterNone(row, current);
      return true;
    case 1:
      unfilterSub(row, current);
      return true;
    case 2:
      unfilterUp(row, previous, current);
      return true;
    case 3:
      unfilterAverage(row, previous, current);
      return true;
    case 4:
      unfilterPaeth(row, previous, current);
      return true;
    default:
      return false;
  }
}

function unfilterNone(row: Buffer, current: Buffer): void {
  row.copy(current);
}

function unfilterSub(row: Buffer, current: Buffer): void {
  for (let x = 0; x < row.length; x += 1) {
    const left = x >= 4 ? (current.at(x - 4) ?? 0) : 0;
    current.writeUInt8(((row.at(x) ?? 0) + left) & 0xff, x);
  }
}

function unfilterUp(row: Buffer, previous: Buffer | undefined, current: Buffer): void {
  for (let x = 0; x < row.length; x += 1) {
    const up = previous ? (previous.at(x) ?? 0) : 0;
    current.writeUInt8(((row.at(x) ?? 0) + up) & 0xff, x);
  }
}

function unfilterAverage(row: Buffer, previous: Buffer | undefined, current: Buffer): void {
  for (let x = 0; x < row.length; x += 1) {
    const left = x >= 4 ? (current.at(x - 4) ?? 0) : 0;
    const up = previous ? (previous.at(x) ?? 0) : 0;
    current.writeUInt8(((row.at(x) ?? 0) + ((left + up) >> 1)) & 0xff, x);
  }
}

function unfilterPaeth(row: Buffer, previous: Buffer | undefined, current: Buffer): void {
  for (let x = 0; x < row.length; x += 1) {
    const left = x >= 4 ? (current.at(x - 4) ?? 0) : 0;
    const up = previous ? (previous.at(x) ?? 0) : 0;
    const upLeft = previous && x >= 4 ? (previous.at(x - 4) ?? 0) : 0;
    current.writeUInt8(((row.at(x) ?? 0) + paeth(left, up, upLeft)) & 0xff, x);
  }
}

function paeth(left: number, up: number, upLeft: number): number {
  const estimate = left + up - upLeft;
  const distanceLeft = Math.abs(estimate - left);
  const distanceUp = Math.abs(estimate - up);
  const distanceUpLeft = Math.abs(estimate - upLeft);
  if (distanceLeft <= distanceUp && distanceLeft <= distanceUpLeft) return left;
  return distanceUp <= distanceUpLeft ? up : upLeft;
}

function opaqueRowBounds(row: Buffer, width: number, alphaMin: number): { minX: number; maxX: number } | undefined {
  let minX = -1;
  let maxX = -1;
  for (let x = 0; x < width; x += 1) {
    const alpha = row.at(x * 4 + 3) ?? 0;
    if (alpha < alphaMin) continue;
    if (minX < 0) minX = x;
    maxX = x;
  }
  if (minX < 0) return undefined;
  return { minX, maxX };
}

/** Bounding box of pixels whose alpha is at least `alphaMin` (default 200). */
export function opaqueBounds(image: RgbaImage, alphaMin = 200): PixelRect | undefined {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < image.height; y += 1) {
    const row = image.data.subarray(y * image.width * 4, (y + 1) * image.width * 4);
    const bounds = opaqueRowBounds(row, image.width, alphaMin);
    if (!bounds) continue;
    if (bounds.minX < minX) minX = bounds.minX;
    if (bounds.maxX > maxX) maxX = bounds.maxX;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  if (maxX < 0 || maxY < 0) return undefined;
  return { minX, minY, maxX, maxY };
}
