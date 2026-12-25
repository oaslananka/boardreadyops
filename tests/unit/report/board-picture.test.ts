import { describe, expect, it } from "vitest";
import { commentPicture } from "../../../src/report/board/picture.js";
import type { BoardPageData } from "../../../src/report/board/types.js";
import { decodePng, encodePng } from "../../../src/util/png.js";

/** A plain green board of 40 × 20 mm, photographed with 10 pixels for each millimetre. */
function photo(): { src: string; rect: [number, number, number, number] } {
  const data = Buffer.alloc(400 * 200 * 4);
  for (let at = 0; at < data.length; at += 4) data.set([0, 120, 0, 255], at);
  const png = encodePng({ width: 400, height: 200, data });
  return { src: `data:image/png;base64,${png.toString("base64")}`, rect: [100, 50, 40, 20] };
}

type Places = BoardPageData["groups"][number]["places"];

function board(places: Places, level: "block" | "look" | "note" = "block"): BoardPageData {
  return {
    project: "p",
    checked: "",
    tool: "",
    box: [100, 50, 40, 20],
    outline: "",
    photos: { front: photo(), back: photo() },
    layers: {},
    groups: [{ key: "k", level, title: "t", why: "", steps: [], places }],
    parts: [],
    checked_list: [],
    not_checked: [],
    missing: [],
    evidence: [],
  };
}

const place = (rest: Partial<Places[number]>): Places[number] => ({ text: "x", facts: [], ...rest });

/** The colour at a board position of the front, in a picture that is 900 pixels for 44 mm. */
function colourAt(picture: Buffer, x: number, y: number, offset = 0): number[] {
  const image = decodePng(picture);
  if (!image) throw new Error("not a picture");
  const scale = 900 / 44;
  const at = (Math.floor((y - 48) * scale) * image.width + Math.floor((x - 98) * scale + offset)) * 4;
  return [...image.data.subarray(at, at + 3)];
}

describe("board picture of a pull request comment", () => {
  it("writes a picture that can be read again", () => {
    const data = Buffer.from([1, 2, 3, 255, 250, 0, 9, 128]);
    expect([...(decodePng(encodePng({ width: 2, height: 1, data }))?.data ?? [])]).toEqual([...data]);
  });

  it("rings a blocking place in red and leaves the rest of the board", () => {
    const picture = commentPicture(board([place({ x: 110, y: 60 })]));
    expect(picture).toBeDefined();
    expect(colourAt(picture as Buffer, 110, 60, 17)).toEqual([224, 62, 62]);
    expect(colourAt(picture as Buffer, 110, 60)).toEqual([0, 120, 0]);
  });

  it("gives a new place a second ring and no ring to a fixed one", () => {
    const fresh = commentPicture(board([place({ x: 110, y: 60, change: "new" })], "look")) as Buffer;
    expect(colourAt(fresh, 110, 60, 26)).toEqual([227, 160, 8]);
    const fixed = commentPicture(board([place({ x: 110, y: 60, change: "fixed" })])) as Buffer;
    expect(colourAt(fixed, 110, 60, 17)).toEqual([0, 120, 0]);
  });

  it("adds the back, mirrored, only when a place is there", () => {
    expect(decodePng(commentPicture(board([place({ x: 110, y: 60 })])) as Buffer)?.width).toBe(900);
    const both = commentPicture(board([place({ x: 110, y: 60, side: "back" })])) as Buffer;
    expect(decodePng(both)?.width).toBe(1824);
    // x = 110 is seen at 130 from behind.
    expect(colourAt(both, 130, 60, 924 + 17)).toEqual([224, 62, 62]);
    expect(colourAt(both, 110, 60, 17)).toEqual([0, 120, 0]);
  });

  it("numbers the rings like the list and then leaves the amber ones out", () => {
    const data = board([place({ x: 110, y: 60 })]);
    data.groups.push(...board([place({ x: 130, y: 60 })], "look").groups);
    const picture = commentPicture(data) as Buffer;
    // The number sits above and to the right of the ring, on a red disc.
    expect(colourAt(picture, 110, 60 - 18 / (900 / 44), 16 + 9)).toEqual([224, 62, 62]);
    expect(colourAt(picture, 130, 60, 17)).toEqual([0, 120, 0]);
  });

  it("is left out when the board was not drawn", () => {
    expect(commentPicture({ ...board([]), photos: {} })).toBeUndefined();
    const { box: _box, ...unboxed } = board([]);
    expect(commentPicture(unboxed)).toBeUndefined();
  });
});
