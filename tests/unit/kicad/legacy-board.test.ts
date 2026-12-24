import { describe, expect, it } from "vitest";
import { boardOutlinePath } from "../../../src/kicad/board-outline.js";
import { kicadReportArgs } from "../../../src/kicad/cli.js";
import { parseKicadDocument } from "../../../src/kicad/project-model.js";

// KiCad 5 writes an arc as its centre ("start"), the point it starts from ("end") and the angle it turns.
const roundedCorner = `(kicad_pcb (version 20171130)
  (gr_line (start 0 0) (end 8 0) (layer Edge.Cuts) (width 0.05))
  (gr_arc (start 8 2) (end 8 0) (angle 90) (layer Edge.Cuts) (width 0.05))
  (gr_line (start 10 2) (end 10 10) (layer Edge.Cuts) (width 0.05))
  (gr_line (start 10 10) (end 0 10) (layer Edge.Cuts) (width 0.05))
  (gr_line (start 0 10) (end 0 0) (layer Edge.Cuts) (width 0.05))
)`;

describe("a board saved by KiCad 5", () => {
  it("reads its arcs, so a closed outline is not called open", () => {
    expect(boardOutlinePath(parseKicadDocument(roundedCorner))).toContain("Z");
  });

  it("reads the edges a module carries", () => {
    const board = `(kicad_pcb (version 20171130)
      (module slot (layer F.Cu) (at 5 5)
        (fp_line (start -1 -1) (end 1 -1) (layer Edge.Cuts) (width 0.05))
        (fp_line (start 1 -1) (end 0 1) (layer Edge.Cuts) (width 0.05))
        (fp_line (start 0 1) (end -1 -1) (layer Edge.Cuts) (width 0.05))
      )
    )`;
    expect(boardOutlinePath(parseKicadDocument(board))).toContain("Z");
  });
});

describe("design-rule check of a board", () => {
  it("compares it with the schematic only when there is one", () => {
    const run = (schematicParity?: boolean) =>
      kicadReportArgs("drc", "drc.json", "board.kicad_pcb", {
        version: "10.0.0",
        ...(schematicParity === undefined ? {} : { schematicParity }),
      });
    expect(run()).toContain("--schematic-parity");
    expect(run(false)).not.toContain("--schematic-parity");
  });
});
