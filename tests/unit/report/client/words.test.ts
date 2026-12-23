import { describe, expect, it } from "vitest";
import {
  answer,
  boardFacts,
  partMatches,
  partWords,
  placeWhere,
  sourceLine,
} from "../../../../src/report/board/client/words.js";
import { group, place, sampleData } from "./sample.js";

const NO_PROBLEMS = { groups: [] };

describe("the answer at the top of the report", () => {
  it("counts the problems that block an order and their places", () => {
    expect(answer(sampleData(), true)).toEqual({
      tone: "block",
      title: "1 problem to fix before you order",
      text: "It appears in 3 places. Choose one to see it on the board.",
    });
    const two = sampleData({ groups: [group("a", "block", [place("x")]), group("b", "block", [place("y")])] });
    expect(answer(two, false)).toMatchObject({
      title: "2 problems to fix before you order",
      text: "They appear in 2 places. Choose one for the details.",
    });
  });

  it("names the checks that could not run, with and without problems", () => {
    expect(answer(sampleData({ missing: ["KiCad design rules"] }), true).text).toContain(
      "Could not be checked: KiCad design rules.",
    );
    expect(answer(sampleData({ ...NO_PROBLEMS, missing: ["Net list", "Outline"] }), true)).toEqual({
      tone: "open",
      title: "Not fully checked",
      text: "Could not be checked: Net list, Outline. The other checks found nothing that blocks an order.",
    });
  });

  it("is clear only when every check that should run did run", () => {
    expect(answer(sampleData(NO_PROBLEMS), true)).toEqual({
      tone: "clear",
      title: "Nothing found that blocks an order",
      text: "2 checks ran, 1 did not. The Checks tab says which.",
    });
    expect(answer(sampleData({ ...NO_PROBLEMS, not_checked: [] }), true).text).toBe("2 checks ran.");
    expect(answer(sampleData({ ...NO_PROBLEMS, checked_list: [] }), true).text).toBe(
      "The Checks tab shows what was covered.",
    );
  });
});

describe("words for the board, places and parts", () => {
  it("lists only the facts that are known", () => {
    expect(boardFacts(sampleData())).toEqual([
      "60.0 × 40.0 mm",
      "4 copper layers",
      "3 parts",
      "Revision B",
      "Checked 2026-12-23 11:15 UTC",
    ]);
    const { size: _size, copper: _copper, revision: _revision, kicad: _kicad, ...rest } = sampleData({ parts: [] });
    expect(boardFacts(rest)).toEqual(["Checked 2026-12-23 11:15 UTC"]);
    expect(sourceLine(sampleData())).toContain("KiCad 10.0.9 and BoardReadyOps 1.75.0");
    expect(sourceLine(rest)).toContain("Made with BoardReadyOps 1.75.0.");
  });

  it("measures a position from the corner of the board", () => {
    const { box } = sampleData();
    const at = { x: 110, y: 60.5 };
    expect(placeWhere(place("a", { ...at, side: "front", layer: "F.Cu", value: "0.1 mm" }), box)).toBe(
      "Front, 10.00 × 10.50 mm, 0.1 mm",
    );
    expect(placeWhere(place("a", { ...at, layer: "In2.Cu" }), box)).toBe("In2 copper, 10.00 × 10.50 mm");
    expect(placeWhere(place("a", { ...at, layer: "Edge.Cuts" }), box)).toBe("Board edge, 10.00 × 10.50 mm");
    expect(placeWhere(place("a", at), undefined)).toBe("Both sides, 110.00 × 60.50 mm");
  });

  it("names the sheet or the file of a place without a position", () => {
    expect(placeWhere(place("a", { sheet: "/", value: "U1" }), undefined)).toBe("Schematic sheet (main), U1");
    expect(placeWhere(place("a", { sheet: "/Power/" }), undefined)).toBe("Schematic sheet /Power/");
    expect(placeWhere(place("a", { file: "bom.csv" }), undefined)).toBe("bom.csv");
  });

  it("describes and finds parts", () => {
    const [mcu, capacitor, spacer] = sampleData().parts;
    if (!mcu || !capacitor || !spacer) throw new Error("the sample has three parts");
    expect(partWords(mcu)).toBe("QFN-48, ABC1, front");
    expect(partWords(capacitor)).toBe("C_0402, no part number, not fitted, back");
    expect(partWords(spacer)).toBe("no part number, not on the board");
    expect(partMatches(mcu, " qfn ")).toBe(true);
    expect(partMatches(mcu, "abc1")).toBe(true);
    expect(partMatches(mcu, "C7")).toBe(false);
  });
});
