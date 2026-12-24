import { decodePng, encodePng, type RgbaImage } from "../../kicad/png-bounds.js";
import type { BoardPageData, BoardPagePlace } from "./types.js";

/**
 * The picture of the board for a pull request comment: the photograph of the board with a ring
 * around every place that needs work. A place that is new against the earlier result has two rings.
 */

type Side = "front" | "back";
type Box = NonNullable<BoardPageData["box"]>;
type Colour = readonly [red: number, green: number, blue: number];

const BLOCK: Colour = [224, 62, 62];
const LOOK: Colour = [227, 160, 8];
const HALO: Colour = [255, 255, 255];
const BACKGROUND: Colour = [28, 33, 40];
const SIDE_WIDTH = 900;
const MARGIN_MM = 2;
const GAP = 24;
const MAX_RINGS = 80;

interface Mark {
  x: number;
  y: number;
  colour: Colour;
  added: boolean;
}

function marksOf(data: BoardPageData, side: Side): Mark[] {
  const marks: Mark[] = [];
  for (const group of data.groups) {
    if (group.level === "note") continue;
    const colour = group.level === "block" ? BLOCK : LOOK;
    for (const place of group.places) {
      if (place.change === "fixed" || place.x === undefined || place.y === undefined) continue;
      if (sideOf(place) !== side) continue;
      marks.push({ x: place.x, y: place.y, colour, added: place.change === "new" });
    }
  }
  // Blocking places are drawn last, so that they stay on top where rings overlap.
  return marks
    .slice(0, MAX_RINGS)
    .sort((left, right) => Number(left.colour === BLOCK) - Number(right.colour === BLOCK));
}

function sideOf(place: BoardPagePlace): Side {
  return place.side === "back" ? "back" : "front";
}

/** The board on one side, cut to its outline and brought to a fixed width, with its rings. */
function sidePicture(data: BoardPageData, side: Side, box: Box, marks: readonly Mark[]): RgbaImage | undefined {
  const photo = data.photos[side];
  if (!photo) return undefined;
  const source = decodePng(Buffer.from(photo.src.slice(photo.src.indexOf(",") + 1), "base64"));
  const [left, top, width, height] = photo.rect;
  if (!source || width <= 0 || height <= 0) return undefined;
  const view = [box[0] - MARGIN_MM, box[1] - MARGIN_MM, box[2] + 2 * MARGIN_MM, box[3] + 2 * MARGIN_MM] as const;
  const scale = SIDE_WIDTH / view[2];
  const target = blank(SIDE_WIDTH, Math.max(1, Math.round(view[3] * scale)));
  for (let y = 0; y < target.height; y += 1) {
    for (let x = 0; x < target.width; x += 1) {
      // Four samples for each pixel, which keeps fine tracks readable when the photograph is larger.
      const sum: [number, number, number] = [0, 0, 0];
      for (const [dx, dy] of SAMPLES) {
        const atX = ((view[0] + (x + dx) / scale - left) / width) * source.width;
        const atY = ((view[1] + (y + dy) / scale - top) / height) * source.height;
        addSample(sum, source, Math.floor(atX), Math.floor(atY));
      }
      const to = (y * target.width + x) * 4;
      for (const channel of CHANNELS) target.data.writeUInt8(clamp(sum[channel] / SAMPLES.length), to + channel);
    }
  }
  for (const mark of marks) {
    // The back is seen from behind: left and right are swapped around the middle of the board.
    const seen = side === "back" ? 2 * box[0] + box[2] - mark.x : mark.x;
    ring(target, (seen - view[0]) * scale, (mark.y - view[1]) * scale, mark);
  }
  return target;
}

const CHANNELS = [0, 1, 2] as const;

const SAMPLES = [
  [0.25, 0.25],
  [0.75, 0.25],
  [0.25, 0.75],
  [0.75, 0.75],
] as const;

function blank(width: number, height: number): RgbaImage {
  const data = Buffer.alloc(width * height * 4);
  for (let at = 0; at < data.length; at += 4) data.set([...BACKGROUND, 255], at);
  return { width, height, data };
}

/** Adds a source pixel, laid over the background, to the sum of one target pixel. */
function addSample(sum: [number, number, number], source: RgbaImage, atX: number, atY: number): void {
  const inside = atX >= 0 && atY >= 0 && atX < source.width && atY < source.height;
  const from = inside ? (atY * source.width + atX) * 4 : 0;
  const alpha = inside ? source.data.readUInt8(from + 3) / 255 : 0;
  for (const channel of CHANNELS) {
    const under = BACKGROUND[channel];
    sum[channel] += alpha === 0 ? under : under + (source.data.readUInt8(from + channel) - under) * alpha;
  }
}

function clamp(value: number): number {
  return Math.min(255, Math.max(0, Math.round(value)));
}

function ring(image: RgbaImage, x: number, y: number, mark: Mark): void {
  const radius = 17;
  circle(image, x, y, radius, 7, HALO);
  circle(image, x, y, radius, 4, mark.colour);
  if (mark.added) {
    circle(image, x, y, radius + 9, 6, HALO);
    circle(image, x, y, radius + 9, 3, mark.colour);
  }
}

function circle(image: RgbaImage, cx: number, cy: number, radius: number, thickness: number, colour: Colour): void {
  const reach = radius + thickness;
  for (let y = Math.floor(cy - reach); y <= cy + reach; y += 1) {
    for (let x = Math.floor(cx - reach); x <= cx + reach; x += 1) {
      if (x < 0 || y < 0 || x >= image.width || y >= image.height) continue;
      const distance = Math.abs(Math.hypot(x + 0.5 - cx, y + 0.5 - cy) - radius);
      const cover = Math.min(1, Math.max(0, thickness / 2 + 0.5 - distance));
      if (cover === 0) continue;
      const at = (y * image.width + x) * 4;
      for (const channel of CHANNELS) {
        const before = image.data.readUInt8(at + channel);
        image.data.writeUInt8(clamp(before + (colour[channel] - before) * cover), at + channel);
      }
    }
  }
}

function beside(left: RgbaImage, right: RgbaImage): RgbaImage {
  const target = blank(left.width + GAP + right.width, Math.max(left.height, right.height));
  for (const [image, offset] of [
    [left, 0],
    [right, left.width + GAP],
  ] as const) {
    for (let y = 0; y < image.height; y += 1) {
      image.data.copy(target.data, (y * target.width + offset) * 4, y * image.width * 4, (y + 1) * image.width * 4);
    }
  }
  return target;
}

/** The picture as a PNG file, or nothing when the board was not drawn. The back is added when it has places. */
export function commentPicture(data: BoardPageData): Buffer | undefined {
  const box = data.box;
  if (!box || box[2] <= 0 || box[3] <= 0) return undefined;
  const front = sidePicture(data, "front", box, marksOf(data, "front"));
  if (!front) return undefined;
  const backMarks = marksOf(data, "back");
  const back = backMarks.length > 0 ? sidePicture(data, "back", box, backMarks) : undefined;
  return encodePng(back ? beside(front, back) : front);
}
