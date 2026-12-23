import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readBoardPlan } from "../../../src/kicad/board-plan.js";

async function write(text: string): Promise<string> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "boardreadyops-board-plan-"));
  const file = path.join(root, "main.kicad_pcb");
  await fs.writeFile(file, text);
  return file;
}

const part = (ref: string, layer: string, rest = "(at 10 20)") =>
  `(footprint "Lib:R" (layer "${layer}") ${rest} (property "Reference" "${ref}"))`;

describe("board plan", () => {
  it("reads the outline, the drawn area and the parts with their sides", async () => {
    const plan = await readBoardPlan(
      await write(`(kicad_pcb (title_block (rev "2"))
        (layers (0 "F.Cu" signal) (31 "B.Cu" signal))
        (gr_rect (start 5 6) (end 25 46) (layer "Edge.Cuts") (width 0.1))
        ${part("R1", "F.Cu")} ${part("R2", "B.Cu", "(at 12 22 90) (attr smd dnp)")}
        ${part("", "F.Cu")} ${part("R3", "F.Cu", "")})`),
    );
    expect(plan).toMatchObject({
      box: [5, 6, 20, 40],
      region: [-2, 2, 34, 48],
      revision: "2",
      copper: 2,
      parts: [
        { ref: "R1", fp: "Lib:R", side: "front", x: 10, y: 20, dnp: false },
        { ref: "R2", fp: "Lib:R", side: "back", x: 12, y: 22, dnp: true },
      ],
    });
    expect(plan?.parts).toHaveLength(2);
    expect(plan?.outline).toMatch(/^M.*Z/u);
  });

  it("leaves out what the board does not say", async () => {
    const plan = await readBoardPlan(await write("(kicad_pcb)"));
    expect(plan).toMatchObject({ outline: "", parts: [] });
    for (const key of ["box", "region", "revision"]) expect(plan).not.toHaveProperty(key);
  });

  it("returns nothing for a missing file and for a file that is not a board", async () => {
    expect(await readBoardPlan(path.join(os.tmpdir(), "no-such-board.kicad_pcb"))).toBeUndefined();
    expect(await readBoardPlan(await write("plain text"))).toBeUndefined();
  });
});
