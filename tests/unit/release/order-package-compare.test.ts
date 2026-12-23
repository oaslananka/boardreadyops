import { describe, expect, it } from "vitest";
import type { OrderBoardFacts } from "../../../src/release/order-package-board.js";
import {
  checkBomReferences,
  checkDrillHoleCounts,
  checkMissingGerberFiles,
  checkPositionReferences,
} from "../../../src/release/order-package-compare.js";

function facts(overrides: Partial<OrderBoardFacts> = {}): OrderBoardFacts {
  return {
    layerNames: ["F.Cu", "B.Cu", "F.Mask", "B.Mask", "F.SilkS", "B.SilkS", "Edge.Cuts"],
    copperLayers: ["F.Cu", "B.Cu"],
    requiredGerberLayers: ["F.Cu", "B.Cu", "F.Mask", "B.Mask", "F.SilkS", "B.SilkS", "Edge.Cuts"],
    revision: "v1.0",
    width: "50.0000 mm",
    height: "40.0000 mm",
    thickness: "1.6000 mm",
    componentCounts: { tht: 0, smd: 2, unspecified: 0 },
    drillHoles: [
      { count: 1, plated: true },
      { count: 1, plated: false },
    ],
    footprints: [
      {
        reference: "R1",
        dnp: false,
        boardOnly: false,
        excludeFromPosFiles: false,
        excludeFromBom: false,
        layers: ["F.Cu"],
      },
      {
        reference: "R2",
        dnp: true,
        boardOnly: false,
        excludeFromPosFiles: false,
        excludeFromBom: false,
        layers: ["F.Cu"],
      },
      { reference: "R3", dnp: false, boardOnly: true, excludeFromPosFiles: false, excludeFromBom: false, layers: [] },
      { reference: "R4", dnp: false, boardOnly: false, excludeFromPosFiles: true, excludeFromBom: false, layers: [] },
    ],
    ...overrides,
  };
}

describe("order package comparisons", () => {
  it("flags each missing required Gerber layer file", () => {
    const result = checkMissingGerberFiles(facts(), []);
    expect(result.map((failure) => failure.name)).toEqual([
      "missing-gerber:F.Cu",
      "missing-gerber:B.Cu",
      "missing-gerber:F.Mask",
      "missing-gerber:B.Mask",
      "missing-gerber:F.SilkS",
      "missing-gerber:B.SilkS",
      "missing-gerber:Edge.Cuts",
    ]);
  });

  it("accepts gerber files that match the required layer names", () => {
    const result = checkMissingGerberFiles(
      facts(),
      [
        "board-F_Cu.gtl",
        "board-B_Cu.gbl",
        "board-F_Mask.gts",
        "board-B_Mask.gbs",
        "board-F_SilkS.gto",
        "board-B_SilkS.gbo",
        "board-Edge_Cuts.gm1",
      ],
      "board",
    );
    expect(result).toEqual([]);
  });

  it("flags drill file hole count mismatches", () => {
    // Matching counts: both files have 1 coordinate line, facts expects 1 hole each.
    const result = checkDrillHoleCounts(
      facts(),
      new Map([
        ["board-PTH.drl", "X1Y1\n"],
        ["board-NPTH.drl", "X1Y1\n"],
      ]),
    );
    expect(result).toEqual([]);
    // Mismatched counts: PTH has 2 lines vs facts 1 hole, NPTH has 0 lines vs facts 1 hole.
    const mismatched = checkDrillHoleCounts(
      facts(),
      new Map([
        ["board-PTH.drl", "X1Y1\nX2Y2\n"],
        ["board-NPTH.drl", ""],
      ]),
    );
    expect(mismatched).toHaveLength(2);
    expect(mismatched).toContainEqual(expect.objectContaining({ name: "drill-count:board-PTH.drl" }));
    expect(mismatched).toContainEqual(expect.objectContaining({ name: "drill-count:board-NPTH.drl" }));
  });

  it("flags fitted parts missing from the placement file", () => {
    const result = checkPositionReferences(facts(), ["R2"]);
    expect(result.map((failure) => failure.name)).toContain("missing-position:R1");
  });

  it("flags DNP or excluded parts that appear in the placement file", () => {
    const result = checkPositionReferences(facts(), ["R1", "R2", "R3"]);
    expect(result.map((failure) => failure.name)).toContain("dnp-in-position:R2");
    expect(result.map((failure) => failure.name)).toContain("dnp-in-position:R3");
  });

  it("flags placement references that are not footprints on the board", () => {
    const result = checkPositionReferences(facts(), ["R1", "R9"]);
    expect(result.map((failure) => failure.name)).toContain("unknown-position:R9");
  });

  it("flags BOM references that are not on the board and fitted parts without a BOM line", () => {
    const result = checkBomReferences(facts(), ["R1", "R9"]);
    expect(result.map((failure) => failure.name)).toContain("bom-unknown:R9");
    // R1 is fitted AND present in bomReferences, so bom-missing should NOT fire.
    expect(result.map((failure) => failure.name)).not.toContain("bom-missing:R1");
  });

  it("flags non-fitted parts that have a BOM line", () => {
    const result = checkBomReferences(facts(), ["R1", "R2", "R3"]);
    expect(result.map((failure) => failure.name)).toContain("bom-non-fitted:R2");
    expect(result.map((failure) => failure.name)).toContain("bom-non-fitted:R3");
  });
});
