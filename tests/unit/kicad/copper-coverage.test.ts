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
});
