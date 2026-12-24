import { crc32, deflateSync, inflateSync } from "node:zlib";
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

/** A picture that is passed on as it is. */
export interface PngAsset {
  png: Buffer;
  width: number;
  height: number;
}

const MAX_PNG_BYTES = 32 * 1024 * 1024;
const MAX_PNG_PIXELS = 40_000_000;
/** Red, green, blue and alpha. */
const PIXEL_BYTES = 4;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export async function readPng(file: string): Promise<RgbaImage | undefined> {
  const content = await readPngContent(file);
  return content ? unfilterPng(content.raw, content.width, content.height) : undefined;
}

/** Reads a picture without working out its pixels, which takes most of the time. */
export async function readPngAsset(file: string): Promise<PngAsset | undefined> {
  const content = await readPngContent(file);
  if (!content || content.raw.length < (content.width * PIXEL_BYTES + 1) * content.height) return undefined;
  return { png: content.png, width: content.width, height: content.height };
}

interface PngContent extends PngAsset {
  /** Decompressed rows, each with its filter in front. */
  raw: Buffer;
}

/** The pixels of a picture that is already in memory. */
export function decodePng(png: Buffer): RgbaImage | undefined {
  const content = pngContent(png);
  return content ? unfilterPng(content.raw, content.width, content.height) : undefined;
}

/** Writes the pixels as a PNG file. Each row stores the difference to the pixel on its left, which packs well. */
export function encodePng({ width, height, data }: RgbaImage): Buffer {
  const stride = width * PIXEL_BYTES;
  const raw = Buffer.alloc((stride + 1) * height);
  const source = viewOf(data);
  const target = viewOf(raw);
  for (let y = 0; y < height; y += 1) {
    const to = y * (stride + 1);
    target.setUint8(to, 1);
    for (let x = 0; x < stride; x += 1) {
      const left = x >= PIXEL_BYTES ? source.getUint8(y * stride + x - PIXEL_BYTES) : 0;
      target.setUint8(to + 1 + x, source.getUint8(y * stride + x) - left);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  // Eight bits, red green blue alpha, no interlace.
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    PNG_SIGNATURE,
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const check = Buffer.alloc(4);
  check.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, check]);
}

/** Opens the non-interlaced 8-bit RGBA PNG that kicad-cli emits. */
async function readPngContent(file: string): Promise<PngContent | undefined> {
  const read = await readBinaryFileLimited(file, MAX_PNG_BYTES);
  return read.status === "ok" ? pngContent(read.value) : undefined;
}

function pngContent(png: Buffer): PngContent | undefined {
  if (!png.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) return undefined;
  const header = readPngHeader(png);
  if (!header) return undefined;
  try {
    return { png, width: header.width, height: header.height, raw: inflateSync(Buffer.concat(header.idat)) };
  } catch {
    return undefined;
  }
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
  const stride = width * PIXEL_BYTES;
  if (raw.length < (stride + 1) * height) return undefined;
  const data = Buffer.alloc(stride * height);
  // A picture has millions of pixels: these views read and write several times faster than Buffer methods.
  const source = viewOf(raw);
  const target = viewOf(data);
  for (let y = 0; y < height; y += 1) {
    const from = y * (stride + 1) + 1;
    const row: PngRow = { source, target, from, to: y * stride, stride, first: y === 0 };
    if (!unfilterRow(source.getUint8(from - 1), row)) return undefined;
  }
  return { width, height, data };
}

function viewOf(buffer: Buffer): DataView {
  return new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
}

interface PngRow {
  source: DataView;
  target: DataView;
  /** Offset of the filtered row in the source. */
  from: number;
  /** Offset of the finished row in the target. */
  to: number;
  stride: number;
  first: boolean;
}

function unfilterRow(filter: number, row: PngRow): boolean {
  switch (filter) {
    case 0:
      unfilterNone(row);
      return true;
    case 1:
      unfilterSub(row);
      return true;
    case 2:
      unfilterUp(row);
      return true;
    case 3:
      unfilterAverage(row);
      return true;
    case 4:
      unfilterPaeth(row);
      return true;
    default:
      return false;
  }
}

function unfilterNone({ source, target, from, to, stride }: PngRow): void {
  for (let x = 0; x < stride; x += 1) target.setUint8(to + x, source.getUint8(from + x));
}

// setUint8 keeps the lowest eight bits, which is the arithmetic that the filters need.
function unfilterSub({ source, target, from, to, stride }: PngRow): void {
  for (let x = 0; x < stride; x += 1) {
    const left = x >= PIXEL_BYTES ? target.getUint8(to + x - PIXEL_BYTES) : 0;
    target.setUint8(to + x, source.getUint8(from + x) + left);
  }
}

function unfilterUp({ source, target, from, to, stride, first }: PngRow): void {
  for (let x = 0; x < stride; x += 1) {
    const up = first ? 0 : target.getUint8(to + x - stride);
    target.setUint8(to + x, source.getUint8(from + x) + up);
  }
}

function unfilterAverage({ source, target, from, to, stride, first }: PngRow): void {
  for (let x = 0; x < stride; x += 1) {
    const left = x >= PIXEL_BYTES ? target.getUint8(to + x - PIXEL_BYTES) : 0;
    const up = first ? 0 : target.getUint8(to + x - stride);
    target.setUint8(to + x, source.getUint8(from + x) + ((left + up) >> 1));
  }
}

function unfilterPaeth({ source, target, from, to, stride, first }: PngRow): void {
  for (let x = 0; x < stride; x += 1) {
    const hasLeft = x >= PIXEL_BYTES;
    const left = hasLeft ? target.getUint8(to + x - PIXEL_BYTES) : 0;
    const up = first ? 0 : target.getUint8(to + x - stride);
    const upLeft = hasLeft && !first ? target.getUint8(to + x - stride - PIXEL_BYTES) : 0;
    target.setUint8(to + x, source.getUint8(from + x) + paeth(left, up, upLeft));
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

/** Bounding box of pixels whose alpha is at least `alphaMin` (default 200). */
export function opaqueBounds(image: RgbaImage, alphaMin = 200): PixelRect | undefined {
  const pixels = viewOf(image.data);
  const rect: PixelRect = { minX: image.width, minY: image.height, maxX: -1, maxY: -1 };
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      if (pixels.getUint8((y * image.width + x) * PIXEL_BYTES + 3) < alphaMin) continue;
      rect.minX = Math.min(rect.minX, x);
      rect.maxX = Math.max(rect.maxX, x);
      rect.minY = Math.min(rect.minY, y);
      rect.maxY = y;
    }
  }
  return rect.maxX < 0 ? undefined : rect;
}
