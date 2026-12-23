import { describe, expect, it } from "vitest";
import { diffVerifiedPcbFootprints } from "../../../src/kicad/footprint-diff.js";
import { verifiedPcbFootprintInventory } from "../../../src/kicad/footprint-inventory.js";
import { parsePcb } from "../../../src/kicad/pcb.js";
import { writeFixture } from "../rules/helpers.js";

const firstUuid = "11111111-1111-4111-8111-111111111111";
const secondUuid = "22222222-2222-4222-8222-222222222222";

function libraryFootprint(uuid: string, reference: string, placement: string): string {
  return `(footprint "Resistor_SMD:R_0603" (layer "F.Cu") (uuid "${uuid}") ${placement} (property "Reference" "${reference}"))`;
}

function board(...footprints: string[]): string {
  return `(kicad_pcb (version 20250114) ${footprints.join(" ")})`;
}

// Both placement forms are cut from real KiCad 10 and KiCad 11.0.0-rc1 upgraded boards.
const kicad10At = `(at 100 100 90)`;
const kicad11Transform = `(transform
  (translate 100 100)
  (rotate 90)
  (scale 1 1)
)`;

describe("KiCad footprint placement parsing", () => {
  it("accepts both KiCad 10 at and KiCad 11 transform forms in one board", async () => {
    const source = board(
      libraryFootprint(firstUuid, "R1", kicad10At),
      libraryFootprint(secondUuid, "R2", kicad11Transform),
    );
    const root = await writeFixture({ "mixed.kicad_pcb": source });
    const parsed = await parsePcb(`${root}/mixed.kicad_pcb`);
    expect(parsed.footprints.map((footprint) => footprint.at)).toEqual([
      { x: 100, y: 100, rotation: 90 },
      { x: 100, y: 100, rotation: 90 },
    ]);

    const inventory = verifiedPcbFootprintInventory(source);
    expect(inventory).toMatchObject({
      status: "complete",
      footprints: [
        {
          sourceUuid: firstUuid,
          reference: "R1",
          positionMm: { x: 100, y: 100 },
          rotationDeg: 90,
        },
        {
          sourceUuid: secondUuid,
          reference: "R2",
          positionMm: { x: 100, y: 100 },
          rotationDeg: 90,
        },
      ],
    });
    expect(
      diffVerifiedPcbFootprints(
        board(libraryFootprint(firstUuid, "R1", kicad10At)),
        board(libraryFootprint(firstUuid, "R1", kicad11Transform)),
      ),
    ).toMatchObject({ status: "complete", changes: [] });
  });

  it("accepts a KiCad 11 transform without rotation and refuses malformed or non-unit transforms", async () => {
    const valid = board(libraryFootprint(firstUuid, "R1", `(transform (translate 12.5 -3.25) (rotate 0) (scale 1 1))`));
    const root = await writeFixture({ "valid.kicad_pcb": valid });
    expect((await parsePcb(`${root}/valid.kicad_pcb`)).footprints[0]?.at).toEqual({ x: 12.5, y: -3.25, rotation: 0 });

    const invalidPlacements = [
      `(transform (rotate 90) (scale 1 1))`,
      `(transform (translate 1 2) (scale 1))`,
      `(transform (translate 1 2) (rotate 0))`,
      `(transform (translate 1 2) (rotate 0) (scale 2 1))`,
      `(transform (translate 1 2) (rotate 0) (scale 1 2))`,
      `(transform (translate nope 2) (rotate 0) (scale 1 1))`,
      `(transform (translate 1 2) (rotate nope) (scale 1 1))`,
      `(transform (translate 1 2) (rotate 0) (scale 1 1 1))`,
      `(transform (translate 1 2) (rotate 0) (scale 1 1) (extra 1))`,
      `(at 1 2) (transform (translate 1 2) (rotate 0) (scale 1 1))`,
    ];
    for (const placement of invalidPlacements) {
      const invalid = board(libraryFootprint(firstUuid, "R1", placement));
      expect(verifiedPcbFootprintInventory(invalid), placement).toEqual({
        status: "unavailable",
        reason: "missing-source-identity",
      });
    }
  });

  it.each([
    ["", undefined],
    [".", undefined],
    ["1.", 1],
    [".5", 0.5],
    ["-2", -2],
    ["1e3", 1000],
    ["0x10", undefined],
    [" 1", undefined],
    ["Infinity", undefined],
    ["1,5", undefined],
  ])("checks the strict decimal slot for %j", (raw, expected) => {
    const source = board(libraryFootprint(firstUuid, "R1", `(at "${raw}" 2)`));
    const inventory = verifiedPcbFootprintInventory(source);
    if (expected === undefined) {
      expect(inventory, raw).toEqual({ status: "unavailable", reason: "missing-source-identity" });
      return;
    }
    expect(inventory, raw).toMatchObject({
      status: "complete",
      footprints: [{ positionMm: { x: expected, y: 2 } }],
    });
  });
});
