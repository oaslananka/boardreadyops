import { describe, expect, it } from "vitest";
import { runPipeline } from "../../../../src/core/pipeline.js";
import { writeFixture } from "../helpers.js";

describe("design.copper-balance", () => {
  it("flags layers below the minimum copper coverage", async () => {
    const root = await writeFixture({
      "copper.kicad_pro": "{}",
      "copper.kicad_sch": "(kicad_sch)",
      "copper.kicad_pcb": `(kicad_pcb
        (title_block (rev "v1.0"))
        (gr_rect (start 0 0) (end 10 10) (layer "Edge.Cuts"))
        (zone (net 1) (layer "F.Cu") (filled_polygon (pts (xy 0 0) (xy 1 0) (xy 1 1) (xy 0 1))))
      )`,
      "boardreadyops.yml":
        "version: 1\nrules:\n  design.copper-balance:\n    min-coverage-percent: 2\nfail-on: never\n",
    });

    const result = await runPipeline({ path: root, rules: ["design.copper-balance"], failOn: "never" });

    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({
      ruleId: "design.copper-balance",
      severity: "low",
      message: "F.Cu copper coverage is 1.0%, below 2%.",
      resource: { kind: "pcb", path: "copper.kicad_pcb" },
      details: { layer: "F.Cu", coveragePercent: 1, minimum: 2 },
    });
  });

  it("does not flag layers that meet the configured coverage threshold", async () => {
    const root = await writeFixture({
      "copper.kicad_pro": "{}",
      "copper.kicad_sch": "(kicad_sch)",
      "copper.kicad_pcb": `(kicad_pcb
        (title_block (rev "v1.0"))
        (gr_rect (start 0 0) (end 10 10) (layer "Edge.Cuts"))
        (zone (net 1) (layer "F.Cu") (filled_polygon (pts (xy 0 0) (xy 5 0) (xy 5 5) (xy 0 5))))
      )`,
      "boardreadyops.yml":
        "version: 1\nrules:\n  design.copper-balance:\n    min-coverage-percent: 20\nfail-on: never\n",
    });

    const result = await runPipeline({ path: root, rules: ["design.copper-balance"], failOn: "never" });

    expect(result.findings).toEqual([]);
  });

  it("checks copper layers with no filled copper zones", async () => {
    const root = await writeFixture({
      "copper.kicad_pro": "{}",
      "copper.kicad_sch": "(kicad_sch)",
      "copper.kicad_pcb": `(kicad_pcb
        (layers (0 "Top" signal) (31 "Bottom" signal))
        (title_block (rev "v1.0"))
        (gr_rect (start 0 0) (end 10 10) (layer "Edge.Cuts"))
        (zone (net 1) (layer "Top") (filled_polygon (pts (xy 0 0) (xy 5 0) (xy 5 5) (xy 0 5))))
      )`,
      "boardreadyops.yml":
        "version: 1\nrules:\n  design.copper-balance:\n    min-coverage-percent: 1\nfail-on: never\n",
    });

    const result = await runPipeline({ path: root, rules: ["design.copper-balance"], failOn: "never" });

    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({
      message: "Bottom copper coverage is 0.0%, below 1%.",
      details: { layer: "Bottom", coveragePercent: 0, minimum: 1 },
    });
  });

  it("counts tracks, not only filled zones", async () => {
    const found = await coverage(`(segment (start 1 5) (end 9 5) (width 2) (layer "F.Cu"))`);

    // 8 mm x 2 mm plus two round ends of radius 1 mm, on a 100 mm2 board.
    expect(found).toBeCloseTo(16 + Math.PI, 0);
  });

  it("counts copper that overlaps only once", async () => {
    const found = await coverage(`
      (zone (layer "F.Cu") (filled_polygon (pts (xy 0 0) (xy 5 0) (xy 5 5) (xy 0 5))))
      (segment (start 1 2) (end 4 2) (width 1) (layer "F.Cu"))`);

    expect(found).toBeCloseTo(25, 0);
  });

  it("counts pads where the footprint and the pad put them, and vias without their holes", async () => {
    const found = await coverage(`
      (footprint "R" (layer "F.Cu") (at 5 5 90)
        (pad "1" smd rect (at -2 0 90) (size 4 1) (layers "F.Cu"))
        (pad "2" smd roundrect (at 2 0 90) (size 4 1) (layers "F.Cu") (roundrect_rratio 0))
        (pad "" np_thru_hole circle (at 0 3) (size 3 3) (drill 3) (layers "*.Cu")))
      (via (at 1 1) (size 2) (drill 1) (layers "F.Cu" "B.Cu"))`);

    // Two 4 mm2 pads and one ring of 2 mm over a 1 mm hole.
    expect(found).toBeCloseTo(8 + Math.PI * 0.75, 0);
  });
});

/** F.Cu coverage in percent of a 10 mm x 10 mm board with these items. */
async function coverage(items: string): Promise<number> {
  const root = await writeFixture({
    "copper.kicad_pro": "{}",
    "copper.kicad_sch": "(kicad_sch)",
    "copper.kicad_pcb": `(kicad_pcb
      (layers (0 "F.Cu" signal) (2 "B.Cu" signal))
      (gr_rect (start 0 0) (end 10 10) (layer "Edge.Cuts"))
      ${items}
    )`,
    "boardreadyops.yml":
      "version: 1\nrules:\n  design.copper-balance:\n    min-coverage-percent: 100\nfail-on: never\n",
  });
  const result = await runPipeline({ path: root, rules: ["design.copper-balance"], failOn: "never" });
  const front = result.findings.find((finding) => finding.details?.layer === "F.Cu");
  return front?.details?.coveragePercent as number;
}
