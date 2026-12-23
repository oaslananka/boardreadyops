import { describe, expect, it } from "vitest";
import {
  type OrderBoardFacts,
  type OrderFootprint,
  requiredOrderGerberLayers,
} from "../../../src/release/order-package-board.js";
import {
  checkBomReferences,
  checkDrillHoles,
  checkGerberFiles,
  checkPlacementReferences,
} from "../../../src/release/order-package-compare.js";
import { fileFunctionMatchesLayer, gerberPurpose } from "../../../src/release/order-package-layers.js";

function part(reference: string, changes: Partial<OrderFootprint> = {}): OrderFootprint {
  return {
    reference,
    dnpAttribute: false,
    boardOnly: false,
    excludeFromPosFiles: false,
    excludeFromBom: false,
    hasSymbol: true,
    ...changes,
  };
}

function facts(changes: Partial<OrderBoardFacts> = {}): OrderBoardFacts {
  return {
    requiredGerberLayers: ["F.Cu", "In1.Cu", "B.Cu"],
    holes: { plated: 87, nonPlated: 1 },
    footprints: [part("R1")],
    ...changes,
  };
}

describe("order package layers", () => {
  it.each([
    ["F.Cu", "Copper,L1,Top", "top copper"],
    ["In1.Cu", "Copper,L2,Inr", "inner copper, layer 2"],
    ["In9.Cu", "Copper,L10,Inr", "inner copper, layer 10"],
    ["B.Cu", "Copper,L12,Bot", "bottom copper"],
    ["F.Mask", "SolderMask,Top", "top solder mask"],
    ["B.SilkS", "Legend,Bot", "bottom silkscreen"],
    ["B.Silkscreen", "Legend,Bot", "bottom silkscreen"],
    ["F.Paste", "SolderPaste,Top", "top solder paste"],
    ["Edge.Cuts", "Profile", "board outline"],
  ])("finds %s by its function %s", (layer, fileFunction, purpose) => {
    expect(fileFunctionMatchesLayer(fileFunction, layer)).toBe(true);
    expect(gerberPurpose(fileFunction)).toBe(purpose);
  });

  it.each([
    ["F.Cu", "Copper,L10,Inr"],
    ["In1.Cu", "Copper,L12,Bot"],
    ["In1.Cu", "Copper,L12,Inr"],
    ["B.Mask", "SolderMask,Top"],
    ["F.Cu", "SolderMask,Top"],
    ["Edge.Cuts", "Other,User"],
  ])("does not take another file for %s", (layer, fileFunction) => {
    expect(fileFunctionMatchesLayer(fileFunction, layer)).toBe(false);
  });

  it("falls back to a general name for an unknown function", () => {
    expect(gerberPurpose("Other,User")).toBe("Gerber file");
  });

  it("asks only for layers a manufacturer needs", () => {
    expect(requiredOrderGerberLayers(["F.Cu", "In2.Cu", "F.Fab", "F.Mask", "Edge.Cuts", "Edge.Cuts", "*.Cu"])).toEqual([
      "F.Cu",
      "In2.Cu",
      "F.Mask",
      "Edge.Cuts",
    ]);
  });

  it("names a layer without a file, also when the job file lists one that was not written", () => {
    const job = [
      { path: "b-top.gtl", fileFunction: "Copper,L1,Top" },
      { path: "b-In1.g1", fileFunction: "Copper,L2,Inr" },
      { path: "b-back.gbl", fileFunction: "Copper,L3,Bot" },
    ];
    expect(checkGerberFiles(facts(), ["b-top.gtl", "b-In1.g1", "b-back.gbl"], job)).toEqual([]);
    expect(checkGerberFiles(facts(), ["b-top.gtl", "b-back.gbl"], job)).toEqual([
      "missing Gerber file for layer In1.Cu",
    ]);
  });
});

describe("order package holes", () => {
  const holes = (count: number) => `M48\r\n; DRILL\r\n%\r\nT1\r\n${"X1.0Y-1.0\r\n".repeat(count)}M30\r\n`;

  it("compares plated and non-plated holes with their own file", () => {
    const files = new Map([
      ["b-PTH.drl", holes(87)],
      ["b-NPTH.drl", holes(1)],
    ]);
    expect(checkDrillHoles(facts(), files)).toEqual([]);
    expect(checkDrillHoles(facts({ holes: { plated: 88, nonPlated: 1 } }), files)).toEqual([
      "the drill file has 87 plated hole(s), the board has 88",
    ]);
  });

  it("counts a slot as one hole and reports a missing file", () => {
    const slot = new Map([["b-PTH.drl", "T1\nX1.0Y1.0G85X2.0Y1.0\n"]]);
    expect(checkDrillHoles(facts({ holes: { plated: 1, nonPlated: 1 } }), slot)).toEqual([
      "missing drill file for 1 non-plated hole(s)",
    ]);
  });
});

describe("order package parts", () => {
  it("compares each list with its own marks on the board", () => {
    const board = facts({
      footprints: [
        part("R1"),
        part("J1", { excludeFromPosFiles: true }),
        part("R9", { dnpAttribute: true }),
        part("LOGO1", { hasSymbol: false, excludeFromPosFiles: true }),
        part("H1", { boardOnly: true, excludeFromPosFiles: true }),
      ],
    });
    expect(checkPlacementReferences(board, ["R1"])).toEqual([]);
    expect(checkBomReferences(board, ["R1", "J1"])).toEqual([]);
  });

  it("names every part that is missing, unknown or left out", () => {
    const board = facts({ footprints: [part("R1"), part("R2", { excludeFromBom: true, dnpAttribute: true })] });
    expect(checkPlacementReferences(board, ["R2", "X9"])).toEqual([
      "R1 is missing from the placement file",
      "the placement file lists X9, which is not on the board",
      "the placement file lists R2, but the board marks it as not placed",
    ]);
    expect(checkBomReferences(board, ["R2"])).toEqual([
      "R1 is missing from the BOM",
      "the BOM lists R2, but the board leaves it out of the BOM; update the board from the schematic",
    ]);
  });

  it("accepts a reference that several footprints share", () => {
    const board = facts({ footprints: [part("REF**"), part("REF**", { excludeFromPosFiles: true })] });
    expect(checkPlacementReferences(board, ["REF**"])).toEqual([]);
  });
});
