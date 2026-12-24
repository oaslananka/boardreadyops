import { crc32, deflateSync } from "node:zlib";

export interface FixtureImage {
  width: number;
  height: number;
  data: Buffer;
}

export function makeRgba(width: number, height: number, fill = 0): FixtureImage {
  const data = Buffer.alloc(width * height * 4, fill);
  return { width, height, data };
}

function setPixel(image: FixtureImage, x: number, y: number, rgba: [number, number, number, number]): void {
  const index = (y * image.width + x) * 4;
  image.data[index] = rgba[0];
  image.data[index + 1] = rgba[1];
  image.data[index + 2] = rgba[2];
  image.data[index + 3] = rgba[3];
}

export function fillRect(
  image: FixtureImage,
  x: number,
  y: number,
  width: number,
  height: number,
  rgba: [number, number, number, number],
): void {
  for (let row = y; row < y + height; row += 1) {
    for (let col = x; col < x + width; col += 1) setPixel(image, col, row, rgba);
  }
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeAndData = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(typeAndData) >>> 0, 0);
  return Buffer.concat([length, typeAndData, checksum]);
}

const FILTERS = [
  (value: number, _left: number, _up: number, _upLeft: number) => value,
  (value: number, left: number, _up: number, _upLeft: number) => (value - left) & 0xff,
  (value: number, _left: number, up: number, _upLeft: number) => (value - up) & 0xff,
  (value: number, left: number, up: number, _upLeft: number) => (value - ((left + up) >> 1)) & 0xff,
  (value: number, left: number, up: number, upLeft: number) => (value - paeth(left, up, upLeft)) & 0xff,
];

function paeth(left: number, up: number, upLeft: number): number {
  const estimate = left + up - upLeft;
  const distanceLeft = Math.abs(estimate - left);
  const distanceUp = Math.abs(estimate - up);
  const distanceUpLeft = Math.abs(estimate - upLeft);
  if (distanceLeft <= distanceUp && distanceLeft <= distanceUpLeft) return left;
  return distanceUp <= distanceUpLeft ? up : upLeft;
}

export function encodePng(image: FixtureImage, rowFilters?: number[]): Buffer {
  const stride = image.width * 4;
  const raw = Buffer.alloc((stride + 1) * image.height);
  for (let y = 0; y < image.height; y += 1) {
    const filter = rowFilters?.at(y) ?? 0;
    const filterRow = FILTERS.at(filter);
    if (!filterRow) throw new Error(`unknown filter ${filter}`);
    raw[y * (stride + 1)] = filter;
    for (let x = 0; x < stride; x += 1) {
      const value = image.data.at(y * stride + x) ?? 0;
      const left = x >= 4 ? (image.data.at(y * stride + x - 4) ?? 0) : 0;
      const up = y > 0 ? (image.data.at((y - 1) * stride + x) ?? 0) : 0;
      const upLeft = y > 0 && x >= 4 ? (image.data.at((y - 1) * stride + x - 4) ?? 0) : 0;
      raw[y * (stride + 1) + 1 + x] = filterRow(value, left, up, upLeft);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(image.width, 0);
  header.writeUInt32BE(image.height, 4);
  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
