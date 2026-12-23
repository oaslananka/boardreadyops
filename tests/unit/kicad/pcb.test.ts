import { describe, expect, it } from "vitest";
import { parsePcb } from "../../../src/kicad/pcb.js";
import { MAX_KICAD_TEXT_BYTES } from "../../../src/kicad/project-model.js";
import { HostileInputError } from "../../../src/util/errors.js";
import { writeFixture } from "../rules/helpers.js";

describe("parsePcb hostile input guard", () => {
  it("rejects an oversized .kicad_pcb file instead of parsing it", async () => {
    const dir = await writeFixture({
      "oversized.kicad_pcb": `(kicad_pcb ${"a".repeat(MAX_KICAD_TEXT_BYTES + 1)})`,
    });
    await expect(parsePcb(`${dir}/oversized.kicad_pcb`)).rejects.toThrow(HostileInputError);
  });
});

describe("parsePcb parts and layers", () => {
  it("keeps KiCad's own not-fitted mark apart from a text that says so", async () => {
    const dir = await writeFixture({
      "board.kicad_pcb": `(kicad_pcb
        (footprint "A" (layer "F.Cu") (property "Reference" "J1") (property "Description" "Not Populated") (path "/1"))
        (footprint "B" (layer "F.Cu") (property "Reference" "R1") (attr smd dnp)))`,
    });
    const { footprints } = await parsePcb(`${dir}/board.kicad_pcb`);
    expect(footprints).toMatchObject([
      { reference: "J1", dnp: true, dnpAttribute: false, hasSymbol: true },
      { reference: "R1", dnp: true, dnpAttribute: true, hasSymbol: false },
    ]);
  });

  it("names the layers of the board, not the wildcards of its pads", async () => {
    const dir = await writeFixture({
      "table.kicad_pcb": `(kicad_pcb (layers (0 "F.Cu" signal) (2 "B.Cu" signal "Back"))
        (footprint "A" (layer "F.Cu") (pad "1" thru_hole circle (layers "*.Cu" "*.Mask")) (fp_line (layer "F.Fab"))))`,
      "bare.kicad_pcb": '(kicad_pcb (footprint "A" (layer "F.Cu")))',
    });
    expect((await parsePcb(`${dir}/table.kicad_pcb`)).layerNames).toEqual(["F.Cu", "B.Cu"]);
    expect((await parsePcb(`${dir}/bare.kicad_pcb`)).layerNames).toEqual(["F.Cu"]);
  });
});
