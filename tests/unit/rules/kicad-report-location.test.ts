import { describe, expect, it } from "vitest";
import { fingerprintFor } from "../../../src/core/findings.js";
import { runPipeline } from "../../../src/core/pipeline.js";
import { copyFixture, expectRule, fakeKicadCli } from "./helpers.js";

const trackUuid = "22222222-2222-2222-2222-222222222222";
const viaUuid = "33333333-3333-3333-3333-333333333333";
const edgeUuid = "44444444-4444-4444-4444-444444444444";

function drcReport(entries: { violations?: unknown[]; unconnected_items?: unknown[]; schematic_parity?: unknown[] }) {
  return {
    $schema: "https://schemas.kicad.org/drc.v1.json",
    coordinate_units: "mm",
    violations: entries.violations ?? [],
    unconnected_items: entries.unconnected_items ?? [],
    schematic_parity: entries.schematic_parity ?? [],
  };
}

async function runDrc(report: unknown) {
  const fixture = await copyFixture("safe-basic", true);
  const cli = await fakeKicadCli(fixture, report);
  return runPipeline({ path: fixture, kicadCli: cli, rules: ["drc.kicad"], failOn: "never" });
}

describe("KiCad finding locations", () => {
  it("anchors a copper-edge finding on the first item that is not on Edge.Cuts", async () => {
    const result = await runDrc(
      drcReport({
        violations: [
          {
            type: "copper_edge_clearance",
            severity: "error",
            description: "Copper too close to the board edge",
            items: [
              { description: "Segment on Edge.Cuts", pos: { x: 0, y: 0 }, uuid: edgeUuid },
              {
                description: "Track [Net-(J8-SWCLK)] on In4.Cu, length 3.83 mm",
                pos: { x: 12.5, y: 7.25 },
                uuid: trackUuid,
              },
              { description: "Via [GND] on F.Cu - B.Cu", pos: { x: 13, y: 8 }, uuid: viaUuid },
            ],
          },
        ],
      }),
    );
    const [finding] = expectRule(result, "drc.copper_edge_clearance", 1);
    expect(finding?.location?.boardCoordinates).toEqual({
      x: 12.5,
      y: 7.25,
      layer: "In4.Cu",
      units: "mm",
    });
    expect(finding?.affectedItems).toHaveLength(3);
    expect(finding?.affectedItems?.[0]).toMatchObject({ uuid: edgeUuid, kind: "segment", layer: "Edge.Cuts" });
    expect(finding?.affectedItems?.[1]).toMatchObject({
      uuid: trackUuid,
      kind: "track",
      net: "Net-(J8-SWCLK)",
      layer: "In4.Cu",
      x: 12.5,
      y: 7.25,
    });
    expect(finding?.affectedItems?.[2]).toMatchObject({
      uuid: viaUuid,
      kind: "via",
      net: "GND",
      layers: ["F.Cu", "B.Cu"],
    });
  });

  it("uses the first layer of a multi-layer item for board coordinates", async () => {
    const result = await runDrc(
      drcReport({
        violations: [
          {
            type: "clearance",
            severity: "error",
            description: "Clearance violation",
            items: [{ description: "Via [GND] on F.Cu - B.Cu", pos: { x: 3, y: 4 }, uuid: viaUuid }],
          },
        ],
      }),
    );
    const [finding] = expectRule(result, "drc.clearance", 1);
    expect(finding?.location?.boardCoordinates).toEqual({ x: 3, y: 4, layer: "F.Cu", units: "mm" });
    expect(finding?.affectedItems?.[0]).toMatchObject({ uuid: viaUuid, kind: "via", layers: ["F.Cu", "B.Cu"] });
  });

  it("takes the track position even when the zone comes first", async () => {
    const result = await runDrc(
      drcReport({
        violations: [
          {
            type: "clearance",
            severity: "error",
            description: "Clearance violation",
            items: [
              { description: "Zone [GND] on F.Cu, priority 0", pos: { x: 0, y: 0 }, uuid: edgeUuid },
              { description: "Track [Net] on F.Cu, length 1 mm", pos: { x: 5, y: 6 }, uuid: trackUuid },
            ],
          },
        ],
      }),
    );
    const [finding] = expectRule(result, "drc.clearance", 1);
    expect(finding?.location?.boardCoordinates).toEqual({ x: 5, y: 6, layer: "F.Cu", units: "mm" });
    expect(finding?.affectedItems?.[0]).toMatchObject({ uuid: edgeUuid, kind: "zone", net: "GND", layer: "F.Cu" });
    expect(finding?.affectedItems?.[1]).toMatchObject({ uuid: trackUuid, kind: "track", net: "Net" });
  });

  it("sets no board coordinates when only zones have positions", async () => {
    const result = await runDrc(
      drcReport({
        violations: [
          {
            type: "clearance",
            severity: "error",
            description: "Clearance violation",
            items: [
              { description: "Zone [GND] on F.Cu", pos: { x: 0, y: 0 }, uuid: edgeUuid },
              { description: "Zone [VCC] on F.Cu", pos: { x: 9, y: 9 }, uuid: viaUuid },
            ],
          },
        ],
      }),
    );
    const [finding] = expectRule(result, "drc.clearance", 1);
    expect(finding?.location?.boardCoordinates).toBeUndefined();
    expect(finding?.affectedItems).toHaveLength(2);
  });

  it("falls back to the first Edge.Cuts item when no other item has a position", async () => {
    const result = await runDrc(
      drcReport({
        violations: [
          {
            type: "invalid_outline",
            severity: "error",
            description: "Board has malformed outline",
            items: [
              { description: "Segment on Edge.Cuts", pos: { x: 1, y: 2 }, uuid: edgeUuid },
              { description: "Segment on Edge.Cuts", pos: { x: 50, y: 0 }, uuid: trackUuid },
            ],
          },
        ],
      }),
    );
    const [finding] = expectRule(result, "drc.invalid_outline", 1);
    expect(finding?.location?.boardCoordinates).toEqual({ x: 1, y: 2, layer: "Edge.Cuts", units: "mm" });
  });

  it("keeps a through-hole pad without a reported layer", async () => {
    const result = await runDrc(
      drcReport({
        violations: [
          {
            type: "shorting_items",
            severity: "error",
            description: "Items shorting",
            items: [{ description: "PTH pad 1 [+BATT] of J2", pos: { x: 4, y: 5 }, uuid: trackUuid }],
          },
        ],
      }),
    );
    const [finding] = expectRule(result, "drc.shorting_items", 1);
    expect(finding?.location?.boardCoordinates).toEqual({ x: 4, y: 5, units: "mm" });
    expect(finding?.affectedItems?.[0]).toEqual({
      uuid: trackUuid,
      kind: "pad",
      pad: "1",
      net: "+BATT",
      reference: "J2",
      x: 4,
      y: 5,
    });
  });

  it("converts report inches to millimetres", async () => {
    const result = await runDrc({
      coordinate_units: "in",
      violations: [
        {
          type: "clearance",
          severity: "error",
          description: "Clearance",
          items: [{ description: "Track [A] on F.Cu", pos: { x: 1, y: 2 }, uuid: trackUuid }],
        },
      ],
    });
    const [finding] = expectRule(result, "drc.clearance", 1);
    expect(finding?.location?.boardCoordinates?.x).toBeCloseTo(25.4, 6);
    expect(finding?.location?.boardCoordinates?.y).toBeCloseTo(50.8, 6);
    expect(finding?.location?.boardCoordinates?.units).toBe("mm");
    expect(finding?.affectedItems?.[0]?.x).toBeCloseTo(25.4, 6);
  });

  it("converts report mils to millimetres", async () => {
    const result = await runDrc({
      coordinate_units: "mils",
      violations: [
        {
          type: "clearance",
          severity: "error",
          description: "Clearance",
          items: [{ description: "Track [A] on F.Cu", pos: { x: 1, y: 2 }, uuid: trackUuid }],
        },
      ],
    });
    const [finding] = expectRule(result, "drc.clearance", 1);
    expect(finding?.location?.boardCoordinates?.x).toBeCloseTo(0.0254, 6);
    expect(finding?.location?.boardCoordinates?.y).toBeCloseTo(0.0508, 6);
    expect(finding?.location?.boardCoordinates?.units).toBe("mm");
    expect(finding?.affectedItems?.[0]?.x).toBeCloseTo(0.0254, 6);
  });

  it("anchors unconnected and parity findings too", async () => {
    const result = await runDrc(
      drcReport({
        unconnected_items: [
          {
            type: "unconnected_items",
            severity: "error",
            description: "Missing connection between items",
            items: [{ description: "Pad 1 [GND] of R1 on F.Cu", pos: { x: 9, y: 10 }, uuid: trackUuid }],
          },
        ],
        schematic_parity: [
          {
            type: "lib_footprint_mismatch",
            severity: "warning",
            description: "Footprint does not match symbol",
            items: [{ description: "Footprint R1", pos: { x: 11, y: 12 }, uuid: viaUuid }],
          },
        ],
      }),
    );
    const [unconnected] = expectRule(result, "drc.unconnected_items", 1);
    expect(unconnected?.location?.boardCoordinates).toEqual({ x: 9, y: 10, layer: "F.Cu", units: "mm" });
    const [parity] = expectRule(result, "drc.lib_footprint_mismatch", 1);
    expect(parity?.location?.boardCoordinates).toEqual({ x: 11, y: 12, units: "mm" });
    expect(parity?.affectedItems?.[0]).toMatchObject({ kind: "footprint", reference: "R1" });
  });

  it("names the sheet for an ERC finding instead of reporting board coordinates", async () => {
    const fixture = await copyFixture("safe-basic", true);
    const report = {
      $schema: "https://schemas.kicad.org/erc.v1.json",
      coordinate_units: "mm",
      sheets: [
        {
          path: "/Child/",
          uuid_path: "/root/child",
          violations: [
            {
              type: "label_dangling",
              severity: "error",
              description: "Label not connected",
              items: [{ description: "Label 'DANGLING'", pos: { x: 100, y: 100 }, uuid: trackUuid }],
            },
          ],
        },
      ],
    };
    const cli = await fakeKicadCli(fixture, report);
    const result = await runPipeline({ path: fixture, kicadCli: cli, rules: ["erc.kicad"], failOn: "never" });
    const [finding] = expectRule(result, "erc.label_dangling", 1);
    expect(finding?.location?.sheet).toBe("/Child/");
    expect(finding?.location?.boardCoordinates).toBeUndefined();
  });

  it("keeps the pre-change fingerprint and does not merge violations that differ only by position", async () => {
    const violation = (x: number, uuid: string) => ({
      type: "clearance",
      severity: "error",
      description: "Clearance violation",
      items: [{ description: "Track [A] on F.Cu", pos: { x, y: 2 }, uuid }],
    });
    const result = await runDrc(drcReport({ violations: [violation(1, trackUuid), violation(2, viaUuid)] }));
    const findings = expectRule(result, "drc.clearance", 2);
    expect(findings[0]?.fingerprint).not.toBe(findings[1]?.fingerprint);
    expect(findings.map((finding) => finding.location?.boardCoordinates?.x)).toEqual([1, 2]);

    for (const finding of findings) {
      const legacyLocation = { ...finding.location };
      delete legacyLocation.boardCoordinates;
      delete legacyLocation.sheet;
      const legacyInput = { ...finding };
      delete legacyInput.location;
      if (Object.keys(legacyLocation).length > 0) {
        legacyInput.location = legacyLocation;
      }
      expect(finding.fingerprint).toBe(fingerprintFor(legacyInput));
    }
  });
});
