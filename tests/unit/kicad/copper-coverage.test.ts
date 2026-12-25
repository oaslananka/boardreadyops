import { describe, expect, it } from "vitest";
import { copperAreas } from "../../../src/kicad/copper-coverage.js";
import { parseKicadDocument } from "../../../src/kicad/project-model.js";

const areas = (items: string) =>
  copperAreas(parseKicadDocument(`(kicad_pcb ${items})`, "pcb"), ["F.Cu", "In1.Cu", "B.Cu"]);

describe("copper area", () => {
  it("counts a copper drawing", () => {
    const found = areas(`(gr_poly (pts (xy 0 0) (xy 10 0) (xy 10 10) (xy 0 10)) (layer "F.Cu"))`);
    expect(found.get("F.Cu")).toBeCloseTo(100, 0);
    expect(found.has("B.Cu")).toBe(false);
  });

  it("leaves out the rounded corners of a pad, and puts it on every layer it names", () => {
    const found = areas(`(footprint "x:y" (at 10 10)
      (pad "1" smd roundrect (at 0 0) (size 4 2) (roundrect_rratio 0.25) (layers "F&B.Cu")))`);
    // 8 mm2 less the four corners of radius 0.5 mm.
    expect(found.get("F.Cu")).toBeCloseTo(8 - (4 - Math.PI) * 0.25, 1);
    expect(found.get("B.Cu")).toBeCloseTo(found.get("F.Cu") ?? 0, 5);
  });

  it("counts a track over a filled zone once, and adds an arc outside it", () => {
    const zone = `(zone (layer "F.Cu")
      (filled_polygon (layer "F.Cu") (pts (xy 0 0) (xy 10 0) (xy 10 10) (xy 0 10))))`;
    const inside = `(segment (start 1 5) (end 9 5) (width 1) (layer "F.Cu"))`;
    const arc = `(arc (start 20 0) (mid 25 5) (end 30 0) (width 1) (layer "F.Cu"))`;
    expect(areas(`${zone} ${inside}`).get("F.Cu")).toBeCloseTo(100, 0);
    // Two legs of 7.07 mm, 1 mm wide, with round ends.
    expect(areas(`${zone} ${arc}`).get("F.Cu")).toBeGreaterThan(113);
  });

  it("puts a via on every layer between its ends, with its hole left out", () => {
    const found = areas(`(via (at 5 5) (size 2) (drill 1) (layers "F.Cu" "B.Cu"))`);
    for (const layer of ["F.Cu", "In1.Cu", "B.Cu"]) expect(found.get(layer)).toBeCloseTo(Math.PI * 0.75, 1);
  });

  it("turns a pad with its footprint and takes an oval hole out of it", () => {
    const found = areas(`(footprint "x:y" (at 10 10 90)
      (pad "1" thru_hole oval (at 3 0 90) (size 4 2) (drill oval 2 1) (layers "*.Cu" "*.Mask")))`);
    const stadium = (length: number, width: number) => (length - width) * width + Math.PI * (width / 2) ** 2;
    expect(found.get("In1.Cu")).toBeCloseTo(stadium(4, 2) - stadium(2, 1), 1);
  });

  it("has no copper for a hole without plating, or for shapes without a size", () => {
    const found = areas(`(footprint "x:y" (at 0 0)
        (pad "" np_thru_hole circle (at 0 0) (size 3 3) (drill 3) (layers "*.Cu"))
        (pad "1" smd rect (at 5 0) (layers "F.Cu")))
      (segment (start 0 0) (end 1 0) (layer "F.Cu"))
      (via (at 1 1) (layers "F.Cu" "B.Cu"))`);
    expect(found.size).toBe(0);
  });
});
