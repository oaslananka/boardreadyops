import { decodePng, encodePng, type RgbaImage } from "../../util/png.js";
import type { BoardPageData, BoardPageGroup, BoardPagePlace } from "./types.js";
import { blockingGroups, SHOWN_PROBLEMS } from "./words.js";

/**
 * The picture of the board for a pull request comment: the photograph of the board with a ring
 * around every place that blocks an order, numbered like the list of the comment. Only when nothing
 * blocks are the places to look at ringed. A place that is new against the earlier result has two rings.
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
  side: Side;
  colour: Colour;
  added: boolean;
  /** The number of the problem in the list of the comment. */
  number?: number;
}

function marksOfGroups(groups: readonly BoardPageGroup[], colour: Colour, numbered: boolean): Mark[] {
  return groups.flatMap((group, index) =>
    group.places.flatMap((place) => {
      if (place.change === "fixed" || place.x === undefined || place.y === undefined) return [];
      const mark = { x: place.x, y: place.y, side: sideOf(place), colour, added: place.change === "new" };
      return [numbered && index < SHOWN_PROBLEMS ? { ...mark, number: index + 1 } : mark];
    }),
  );
}

/** What blocks an order; when nothing on the board does, what to look at. */
function marksOf(data: BoardPageData): Mark[] {
  const blocking = marksOfGroups(blockingGroups(data), BLOCK, true);
  const marks =
    blocking.length > 0
      ? blocking
      : marksOfGroups(
          data.groups.filter((group) => group.level === "look"),
          LOOK,
          false,
        );
  return marks.slice(0, MAX_RINGS);
}

function sideOf(place: BoardPagePlace): Side {
  return place.side === "back" ? "back" : "front";
}

/** The board on one side, cut to its outline and brought to a fixed width, with its rings. */
function sidePicture(data: BoardPageData, side: Side, box: Box, marks: readonly Mark[]): RgbaImage | undefined {
  const photo = side === "back" ? data.photos.back : data.photos.front;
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
      sum.forEach((total, channel) => {
        target.data.writeUInt8(clamp(total / SAMPLES.length), to + channel);
      });
    }
  }
  const drawn = marks.map((mark) => {
    // The back is seen from behind: left and right are swapped around the middle of the board.
    const seen = side === "back" ? 2 * box[0] + box[2] - mark.x : mark.x;
    return { mark, x: (seen - view[0]) * scale, y: (mark.y - view[1]) * scale };
  });
  for (const { mark, x, y } of drawn) ring(target, x, y, mark);
  // The numbers go over all rings, the first of the list on top.
  for (const { mark, x, y } of drawn.toReversed()) {
    if (mark.number !== undefined) badge(target, x + 16, y - 18, mark.number, mark.colour);
  }
  return target;
}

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
  BACKGROUND.forEach((under, channel) => {
    sum[channel as 0 | 1 | 2] += alpha === 0 ? under : under + (source.data.readUInt8(from + channel) - under) * alpha;
  });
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

/** The digits of the list numbers, three points wide and five high. */
const DIGITS = [".#.##..#..#.###", "##...#.#.#..###", "##...#.#...###.", "#.##.####..#..#", "####..##...###."] as const;
const BADGE_RADIUS = 12;
const DOT = 3;

function badge(image: RgbaImage, x: number, y: number, number: number, colour: Colour): void {
  const cx = Math.min(image.width - BADGE_RADIUS - 2, Math.max(BADGE_RADIUS + 2, x));
  const cy = Math.min(image.height - BADGE_RADIUS - 2, Math.max(BADGE_RADIUS + 2, y));
  // A ring as thick as its radius is a disc.
  circle(image, cx, cy, (BADGE_RADIUS + 2) / 2, BADGE_RADIUS + 2, HALO);
  circle(image, cx, cy, BADGE_RADIUS / 2, BADGE_RADIUS, colour);
  const digit = DIGITS[number - 1] ?? "";
  for (const [index, point] of [...digit].entries()) {
    if (point !== "#") continue;
    const left = Math.round(cx - 1.5 * DOT) + (index % 3) * DOT;
    const top = Math.round(cy - 2.5 * DOT) + Math.floor(index / 3) * DOT;
    square(image, left, top, DOT, HALO);
  }
}

function square(image: RgbaImage, left: number, top: number, size: number, colour: Colour): void {
  for (let y = Math.max(0, top); y < Math.min(image.height, top + size); y += 1) {
    for (let x = Math.max(0, left); x < Math.min(image.width, left + size); x += 1) {
      image.data.set(colour, (y * image.width + x) * 4);
    }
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
      colour.forEach((value, channel) => {
        const before = image.data.readUInt8(at + channel);
        image.data.writeUInt8(clamp(before + (value - before) * cover), at + channel);
      });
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
  const marks = marksOf(data);
  const onSide = (side: Side) => marks.filter((mark) => mark.side === side);
  const front = sidePicture(data, "front", box, onSide("front"));
  if (!front) return undefined;
  const back = onSide("back").length > 0 ? sidePicture(data, "back", box, onSide("back")) : undefined;
  return encodePng(back ? beside(front, back) : front);
}
