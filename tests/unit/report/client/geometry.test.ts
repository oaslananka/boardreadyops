import { describe, expect, it } from "vitest";
import {
  between,
  centreOn,
  fitCamera,
  fitScale,
  limitScale,
  rulerTicks,
  seenX,
  toScreen,
  travelTime,
  turned,
  zoomAt,
} from "../../../../src/report/board/client/geometry.js";

const BOX: [number, number, number, number] = [100, 50, 60, 40];
const FRAME = { width: 1000, height: 800 };
const PHONE = { width: 380, height: 360 };

describe("camera of the board drawing", () => {
  it("shows the back as it looks from behind", () => {
    expect(seenX(110, "front", BOX)).toBe(110);
    expect(seenX(110, "back", BOX)).toBe(150);
    expect(toScreen({ x: 110, y: 60 }, { k: 10, tx: -900, ty: -400 }, "back", BOX)).toEqual({ x: 600, y: 200 });
  });

  it.each([FRAME, PHONE])("fits the whole board into a window of %o", (frame) => {
    const camera = fitCamera(frame, BOX);
    const first = toScreen({ x: 100, y: 50 }, camera, "front", BOX);
    const last = toScreen({ x: 160, y: 90 }, camera, "front", BOX);
    expect(Math.min(first.x, first.y)).toBeGreaterThan(0);
    expect(last.x).toBeLessThan(frame.width);
    expect(last.y).toBeLessThan(frame.height);
  });

  it("limits the zoom at both ends", () => {
    expect(limitScale(5000, FRAME, BOX)).toBe(400);
    expect(limitScale(0.001, FRAME, BOX)).toBeCloseTo(fitScale(FRAME, BOX) * 0.6);
    expect(fitScale({ width: 10, height: 10 }, BOX)).toBe(0.05);
  });

  it("keeps the place under the pointer while zooming", () => {
    const camera = fitCamera(FRAME, BOX);
    const pointer = { x: 300, y: 200 };
    const point = { x: (pointer.x - camera.tx) / camera.k, y: (pointer.y - camera.ty) / camera.k };
    const after = toScreen(point, zoomAt(camera, 3, pointer, FRAME, BOX), "front", BOX);
    expect(after.x).toBeCloseTo(300);
    expect(after.y).toBeCloseTo(200);
  });

  it("keeps the same place in the middle when the board is turned", () => {
    const camera = centreOn({ x: 110, y: 60 }, 30, FRAME);
    const inMiddle = (500 - camera.tx) / camera.k;
    const back = toScreen({ x: inMiddle, y: 60 }, turned(camera, FRAME, BOX), "back", BOX);
    expect(back.x).toBeCloseTo(500);
    expect(turned(turned(camera, FRAME, BOX), FRAME, BOX).tx).toBeCloseTo(camera.tx);
  });

  it("travels from one camera to the other without a jump", () => {
    const from = fitCamera(FRAME, BOX);
    const to = centreOn({ x: 150, y: 80 }, 60, FRAME);
    const start = between(from, to, 0, FRAME);
    expect(start.k).toBeCloseTo(from.k);
    expect(start.tx).toBeCloseTo(from.tx);
    const almost = between(from, to, 0.999_999, FRAME);
    expect(almost.tx).toBeCloseTo(to.tx, 1);
    expect(between(from, to, 1, FRAME)).toBe(to);
    const sameScale = centreOn({ x: 120, y: 80 }, 60, FRAME);
    expect(between(sameScale, to, 0.5, FRAME).tx).toBeCloseTo((sameScale.tx + to.tx) / 2);
    expect(travelTime(from, to, FRAME)).toBeGreaterThan(travelTime(to, to, FRAME));
    expect(travelTime(fitCamera(FRAME, BOX), { k: 400, tx: -90_000, ty: 0 }, FRAME)).toBe(620);
  });
});

describe("rulers", () => {
  it("labels millimetres from the corner of the board", () => {
    const ticks = rulerTicks(100, 20, 400);
    expect(ticks.filter((tick) => tick.label !== undefined)).toEqual([
      { at: 0, label: "-5" },
      { at: 100, label: "0" },
      { at: 200, label: "5" },
      { at: 300, label: "10" },
    ]);
    expect(ticks.length).toBe(20);
  });

  it("counts to the left on the back", () => {
    const labels = rulerTicks(100, 20, 400, true).flatMap((tick) => tick.label ?? []);
    expect(labels).toEqual(["5", "0", "-5", "-10"]);
  });

  it("shows tenths when it is close and whole metres when it is far away", () => {
    expect(rulerTicks(0, 400, 200).flatMap((tick) => tick.label ?? [])).toEqual(["0", "0.2", "0.4"]);
    expect(rulerTicks(0, 0.05, 120).flatMap((tick) => tick.label ?? [])).toEqual(["0", "1000", "2000"]);
  });
});
