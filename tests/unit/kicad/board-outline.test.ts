import { describe, expect, it } from "vitest";
import { boardOutlineBounds } from "../../../src/kicad/board-outline.js";
import { parseKicadDocument } from "../../../src/kicad/project-model.js";

function boundsOf(primitives: string): { minX: number; minY: number; maxX: number; maxY: number } | undefined {
  const model = parseKicadDocument(`(kicad_pcb (version 20241229) (layers (0 "F.Cu" signal)) ${primitives})`, "pcb");
  return boardOutlineBounds(model);
}

function edge(head: string, body: string): string {
  return `(gr_${head} ${body} (layer "Edge.Cuts"))`;
}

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
