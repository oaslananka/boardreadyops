import { describe, expect, it } from "vitest";
import { parseKicadReportItems } from "../../../src/kicad/parsers/report-items.js";

const uuid = "11111111-1111-1111-1111-111111111111";

function parse(description: string, extra: Record<string, unknown> = {}, units = "mm") {
  return parseKicadReportItems(
    {
      coordinate_units: units,
      items: [{ description, uuid, pos: { x: 1.5, y: 2.5 }, ...extra }],
    },
    units,
  )[0];
}

describe("parseKicadReportItems", () => {
  it("parses a track with its net, layer and position", () => {
    expect(parse("Track [Net-(J8-SWCLK)] on In4.Cu, length 3.83 mm")).toEqual({
      uuid,
      kind: "track",
      net: "Net-(J8-SWCLK)",
      layer: "In4.Cu",
      x: 1.5,
      y: 2.5,
    });
  });

  it("keeps both layers of a via", () => {
    expect(parse("Via [GND] on F.Cu - B.Cu")).toEqual({
      uuid,
      kind: "via",
      net: "GND",
      layer: "F.Cu - B.Cu",
      x: 1.5,
      y: 2.5,
    });
  });

  it("parses a pad with its number, net and reference", () => {
    expect(parse("Pad 1 [VCC] of U3 on F.Cu")).toEqual({
      uuid,
      kind: "pad",
      pad: "1",
      net: "VCC",
      reference: "U3",
      layer: "F.Cu",
      x: 1.5,
      y: 2.5,
    });
  });

  it("leaves the layer empty for a through-hole pad that reports none", () => {
    expect(parse("PTH pad 1 [+BATT] of J2")).toEqual({
      uuid,
      kind: "pad",
      pad: "1",
      net: "+BATT",
      reference: "J2",
      x: 1.5,
      y: 2.5,
    });
  });

  it("parses a footprint reference", () => {
    expect(parse("Footprint R1")).toEqual({
      uuid,
      kind: "footprint",
      reference: "R1",
      x: 1.5,
      y: 2.5,
    });
  });

  it("parses a zone with multiple layers", () => {
    expect(parse("Zone [GND] on F.Cu and B.Cu")).toEqual({
      uuid,
      kind: "zone",
      net: "GND",
      layer: "F.Cu and B.Cu",
      x: 1.5,
      y: 2.5,
    });
  });

  it("parses an outline segment on Edge.Cuts", () => {
    expect(parse("Segment on Edge.Cuts")).toEqual({
      uuid,
      kind: "segment",
      layer: "Edge.Cuts",
      x: 1.5,
      y: 2.5,
    });
  });

  it("keeps unknown text empty instead of guessing a kind, net or reference", () => {
    expect(parse("Mystery object")).toEqual({ uuid, x: 1.5, y: 2.5 });
  });

  it("converts inches to millimetres", () => {
    const item = parse("Pad 2 [GND] of R1 on B.Cu", {}, "in");
    expect(item?.x).toBeCloseTo(38.1, 6);
    expect(item?.y).toBeCloseTo(63.5, 6);
  });

  it("does not invent a position for unknown units or a wrong position type", () => {
    expect(parse("Track [A] on F.Cu", {}, "mil")).toMatchObject({ kind: "track", net: "A" });
    expect(parse("Track [A] on F.Cu", {}, "mil")).not.toHaveProperty("x");
    expect(parse("Track [A] on F.Cu", { pos: "1,2" })).not.toHaveProperty("x");
    expect(parse("Track [A] on F.Cu", { pos: { x: "1", y: 2 } })).toEqual({
      uuid,
      kind: "track",
      net: "A",
      layer: "F.Cu",
      y: 2,
    });
  });

  it("rejects a malformed uuid and non-object items", () => {
    expect(parse("Footprint R1", { uuid: "not-a-uuid" })).not.toHaveProperty("uuid");
    expect(parseKicadReportItems({ items: [null, 5, "x"] })).toEqual([]);
    expect(parseKicadReportItems({ items: "not-a-list" })).toEqual([]);
  });

  it("removes control characters and bounds untrusted text", () => {
    const item = parse("Track [NET]\u001b[31m on F.Cu");
    expect(item?.net).toBe("NET");
    expect(item?.layer).toBe("F.Cu");
    const longLayer = parse(`Track [NET] on ${"x".repeat(500)}`);
    expect(longLayer?.layer?.length).toBeLessThanOrEqual(200);
    expect(longLayer?.layer?.length).toBeGreaterThan(0);
  });
});
