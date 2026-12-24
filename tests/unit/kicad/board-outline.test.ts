import { describe, expect, it } from "vitest";
import { boardOutlineBounds, boardOutlinePath } from "../../../src/kicad/board-outline.js";
import { describePcb } from "../../../src/kicad/pcb.js";
import { parseKicadDocument } from "../../../src/kicad/project-model.js";

function boundsOf(primitives: string): { minX: number; minY: number; maxX: number; maxY: number } | undefined {
  const model = parseKicadDocument(`(kicad_pcb (version 20241229) (layers (0 "F.Cu" signal)) ${primitives})`, "pcb");
  return boardOutlineBounds(model);
}

function edge(head: string, body: string): string {
  return `(gr_${head} ${body} (layer "Edge.Cuts"))`;
}

function pathOf(primitives: string): string {
  return boardOutlinePath(parseKicadDocument(`(kicad_pcb (version 20241229) ${primitives})`, "pcb"));
}

describe("boardOutlinePath", () => {
  it("joins lines and arcs in any order and direction into one closed path", () => {
    const outline = [
      edge("line", "(start 0 0) (end 10 0)"),
      edge("line", "(start 0 6) (end 0 0)"),
      edge("line", "(start 10 6) (end 0 6)"),
      edge("arc", "(start 10 0) (mid 13 3) (end 10 6)"),
    ].join(" ");
    expect(pathOf(outline)).toBe("M0 0L10 0A3 3 0 0 1 10 6L0 6L0 0Z");
  });

  it("draws an arc backwards with the opposite sweep and marks arcs over half a turn", () => {
    const backwards = [edge("line", "(start 10 6) (end 10 0)"), edge("arc", "(start 10 6) (mid 13 3) (end 10 0)")];
    expect(pathOf(backwards.join(" "))).toBe("M10 6L10 0A3 3 0 0 1 10 6Z");
    const long = [
      edge("line", "(start 1 0) (end 0 1)"),
      edge("arc", "(start 1 0) (mid -0.7071068 -0.7071068) (end 0 1)"),
    ];
    expect(pathOf(long.join(" "))).toBe("M1 0L0 1A1 1 0 1 1 1 0Z");
  });

  it("adds closed shapes and cut-outs as further paths", () => {
    const shapes = [
      edge("rect", "(start 0 0) (end 9 7)"),
      edge("circle", "(center 3 3) (end 4 3)"),
      edge("poly", "(pts (xy 5 5) (xy 6 5) (xy 6 6))"),
    ].join(" ");
    expect(pathOf(shapes)).toBe("M0 0H9V7H0ZM2 3a1 1 0 1 0 2 0a1 1 0 1 0 -2 0ZM5 5L6 5L6 6Z");
  });

  it("joins a curve, also backwards, and points that differ by rounding", () => {
    const outline = [
      edge("curve", "(pts (xy 0 0) (xy 0 5) (xy 10 5) (xy 10 0))"),
      edge("line", "(start 0.004 0) (end 10 0)"),
    ].join(" ");
    expect(pathOf(outline)).toBe("M0.004 0L10 0C10 5 0 5 0 0Z");
    const reversed = [
      edge("line", "(start 10 0) (end 0 0)"),
      edge("curve", "(pts (xy 10 0) (xy 10 5) (xy 0 5) (xy 0 0))"),
    ].join(" ");
    expect(pathOf(reversed)).toBe("M10 0L0 0C0 5 10 5 10 0Z");
  });

  it("gives nothing for an open or missing outline", () => {
    expect(pathOf("")).toBe("");
    expect(pathOf(edge("line", "(start 0 0) (end 10 0)"))).toBe("");
    expect(pathOf([edge("rect", "(start 0 0) (end 9 7)"), edge("line", "(start 1 1) (end 2 2)")].join(" "))).toBe("");
  });

  it("treats an arc whose points lie on one line as a line", () => {
    const outline = [edge("arc", "(start 0 0) (mid 5 0) (end 10 0)"), edge("line", "(start 10 0) (end 0 0)")].join(" ");
    expect(pathOf(outline)).toBe("M10 0L0 0L10 0Z");
  });
});

describe("boardOutlineBounds", () => {
  it("measures line, rect and polygon primitives and ignores other layers", () => {
    expect(boundsOf(edge("line", "(start 1 2) (end 5 8)"))).toEqual({ minX: 1, minY: 2, maxX: 5, maxY: 8 });
    expect(boundsOf(edge("rect", "(start 2 3) (end 9 7)"))).toEqual({ minX: 2, minY: 3, maxX: 9, maxY: 7 });
    expect(
      boundsOf(edge("poly", "(pts (xy 0 0) (xy 4 -1) (xy 2 6)) (pts (xy 99 99) (xy 100 100) (xy 101 101))")),
    ).toEqual({ minX: 0, minY: -1, maxX: 4, maxY: 6 });
    expect(
      boundsOf(`${edge("line", "(start 1 1) (end 2 2)")} (gr_line (start 100 100) (end 200 200) (layer "F.Cu"))`),
    ).toEqual({ minX: 1, minY: 1, maxX: 2, maxY: 2 });
  });

  it("ignores incomplete or degenerate primitives", () => {
    expect(boundsOf("")).toBeUndefined();
    expect(boundsOf(edge("line", "(start 1 1)"))).toBeUndefined();
    expect(boundsOf(edge("line", "(start 1 1) (end 1 5)"))).toBeUndefined();
    expect(boundsOf(edge("poly", "(pts (xy 0 0) (xy 1 1))"))).toBeUndefined();
    expect(boundsOf(edge("curve", "(pts (xy 0 0) (xy 1 1) (xy 2 2))"))).toBeUndefined();
  });

  it("measures circles from center and end with a small table", () => {
    const cases: [string, number, number, number, number][] = [
      ["(center 5 5) (end 8 5)", 2, 2, 8, 8],
      ["(center -2 3) (end -2 7)", -6, -1, 2, 7],
      ["(center 0 0) (end 3 4)", -5, -5, 5, 5],
    ];
    for (const [geometry, minX, minY, maxX, maxY] of cases) {
      expect(boundsOf(edge("circle", geometry))).toEqual({ minX, minY, maxX, maxY });
    }
    expect(boundsOf(edge("circle", "(center 5 5) (end 5 5)"))).toBeUndefined();
    expect(boundsOf(edge("circle", "(center 5 5)"))).toBeUndefined();
  });

  it("measures cubic curves with a small table", () => {
    const cases: [string, number, number, number, number][] = [
      ["(pts (xy 0 0) (xy 1 1) (xy 2 2) (xy 3 3))", 0, 0, 3, 3],
      ["(pts (xy 0 0) (xy 0 10) (xy 20 10) (xy 20 0))", 0, 0, 20, 7.5],
      ["(pts (xy 0 0) (xy 1 30) (xy 2 -30) (xy 3 10))", 0, -4.27, 3, 10],
      ["(pts (xy 0 0) (xy 1 0) (xy 2 10) (xy 4 10))", 0, 0, 4, 10],
    ];
    for (const [geometry, minX, minY, maxX, maxY] of cases) {
      const bounds = boundsOf(edge("curve", geometry));
      expect(bounds).toBeDefined();
      expect(bounds?.minX).toBeCloseTo(minX, 2);
      expect(bounds?.minY).toBeCloseTo(minY, 2);
      expect(bounds?.maxX).toBeCloseTo(maxX, 2);
      expect(bounds?.maxY).toBeCloseTo(maxY, 2);
    }
  });

  it("measures arcs in both sweep directions", () => {
    const cases: [string, number, number, number, number][] = [
      ["(start 10 0) (mid 0 10) (end -10 0)", -10, 0, 10, 10],
      ["(start 10 0) (mid 0 -10) (end -10 0)", -10, -10, 10, 0],
      ["(start 7.0710678 7.0710678) (mid -7.0710678 7.0710678) (end -7.0710678 -7.0710678)", -10, -7.071, 7.071, 10],
      ["(start 7.0710678 7.0710678) (mid 7.0710678 -7.0710678) (end -7.0710678 -7.0710678)", -7.071, -10, 10, 7.071],
    ];
    for (const [geometry, minX, minY, maxX, maxY] of cases) {
      const bounds = boundsOf(edge("arc", geometry));
      expect(bounds).toBeDefined();
      expect(bounds?.minX).toBeCloseTo(minX, 2);
      expect(bounds?.minY).toBeCloseTo(minY, 2);
      expect(bounds?.maxX).toBeCloseTo(maxX, 2);
      expect(bounds?.maxY).toBeCloseTo(maxY, 2);
    }
  });

  it("falls back to arc points when the arc is collinear or incomplete", () => {
    expect(boundsOf(edge("arc", "(start 0 0) (mid 1 1) (end 2 2)"))).toEqual({
      minX: 0,
      minY: 0,
      maxX: 2,
      maxY: 2,
    });
    expect(boundsOf(edge("arc", "(start 0 0) (mid 1 1)"))).toBeUndefined();
    expect(boundsOf(edge("arc", "(start 0 0) (mid 0 0) (end 1 1)"))).toEqual({
      minX: 0,
      minY: 0,
      maxX: 1,
      maxY: 1,
    });
  });
});

describe("board edges that footprints bring", () => {
  const footprint = (at: string, shapes: string) => `(footprint "edge" (layer "F.Cu") (at ${at}) ${shapes})`;
  const fp = (head: string, body: string) => `(fp_${head} ${body} (layer "Edge.Cuts"))`;

  it("are placed and turned with their footprint", () => {
    const line = footprint("10 20 90", fp("line", "(start 0 0) (end 4 0)"));
    const rest = [
      edge("line", "(start 10 16) (end 16 16)"),
      edge("line", "(start 16 16) (end 16 20)"),
      edge("line", "(start 16 20) (end 10 20)"),
    ].join(" ");
    expect(pathOf(`${rest} ${line}`)).toBe("M10 16L16 16L16 20L10 20L10 16Z");
    expect(describePcb(parseKicadDocument(`(kicad_pcb ${rest} ${line})`, "pcb")).outlineClosed).toBe(true);
    expect(describePcb(parseKicadDocument(`(kicad_pcb ${rest})`, "pcb")).outlineClosed).toBe(false);
  });

  it("count towards the size of the board", () => {
    const shapes = [
      footprint("5 5", fp("rect", "(start 0 0) (end 2 1)")),
      footprint("20 5 180", fp("circle", "(center 1 0) (end 2 0)")),
      footprint("0 0", fp("poly", "(pts (xy 1 1) (xy 2 1) (xy 2 2))")),
      footprint("0 0", fp("curve", "(pts (xy 3 3) (xy 4 3) (xy 4 4) (xy 3 4))")),
      footprint("30 30", fp("arc", "(start -1 0) (mid 0 -1) (end 1 0)")),
    ].join(" ");
    expect(boundsOf(shapes)).toEqual({ minX: 1, minY: 1, maxX: 31, maxY: 30 });
  });

  it("are left out when the footprint has no readable place", () => {
    const lost = `(footprint "edge" ${fp("rect", "(start 0 0) (end 2 1)")})`;
    expect(boundsOf(lost)).toBeUndefined();
  });
});
