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

const table: Array<{ description: string; units?: string; expected: Record<string, unknown> }> = [
  {
    description: "Track [Net-(J8-SWCLK)] on In4.Cu, length 3.83 mm",
    expected: { uuid, kind: "track", net: "Net-(J8-SWCLK)", layer: "In4.Cu", x: 1.5, y: 2.5 },
  },
  {
    description: "Track [/D[0]] on F.Cu, length 1 mm",
    expected: { uuid, kind: "track", net: "/D[0]", layer: "F.Cu", x: 1.5, y: 2.5 },
  },
  {
    description: "Via [GND] on F.Cu - B.Cu",
    expected: { uuid, kind: "via", net: "GND", layers: ["F.Cu", "B.Cu"], x: 1.5, y: 2.5 },
  },
  {
    description: "Blind via [GND] on F.Cu - B.Cu",
    expected: { uuid, kind: "via", net: "GND", layers: ["F.Cu", "B.Cu"], x: 1.5, y: 2.5 },
  },
  {
    description: "Buried via [GND] on F.Cu - B.Cu",
    expected: { uuid, kind: "via", net: "GND", layers: ["F.Cu", "B.Cu"], x: 1.5, y: 2.5 },
  },
  {
    description: "Micro via [GND] on F.Cu - B.Cu",
    expected: { uuid, kind: "via", net: "GND", layers: ["F.Cu", "B.Cu"], x: 1.5, y: 2.5 },
  },
  {
    description: "Zone [GND] on F.Cu, priority 0",
    expected: { uuid, kind: "zone", net: "GND", layer: "F.Cu", x: 1.5, y: 2.5 },
  },
  {
    description: "Zone [GND] on F.Cu, B.Cu and 3 more, priority 0",
    expected: { uuid, kind: "zone", net: "GND", layers: ["F.Cu", "B.Cu"], x: 1.5, y: 2.5 },
  },
  {
    description: "Zone [GND] on F.Cu and B.Cu, priority 1",
    expected: { uuid, kind: "zone", net: "GND", layers: ["F.Cu", "B.Cu"], x: 1.5, y: 2.5 },
  },
  {
    description: "Zone [GND] on bottom_copper and PWR",
    expected: { uuid, kind: "zone", net: "GND", layers: ["bottom_copper", "PWR"], x: 1.5, y: 2.5 },
  },
  {
    description: "Via [GND] on F.Cu",
    expected: { uuid, kind: "via", net: "GND", layer: "F.Cu", x: 1.5, y: 2.5 },
  },
  {
    description: "Zone [GND] on F.Cu and B.Cu",
    expected: { uuid, kind: "zone", net: "GND", layers: ["F.Cu", "B.Cu"], x: 1.5, y: 2.5 },
  },
  {
    description: "NPTH pad 1 [X] of U1",
    expected: { uuid, kind: "pad", pad: "1", net: "X", reference: "U1", x: 1.5, y: 2.5 },
  },
  {
    description: "Symbol J3",
    expected: { uuid, kind: "symbol", reference: "J3", x: 1.5, y: 2.5 },
  },
  {
    description: "Symbol TP7 Pin 1",
    expected: { uuid, kind: "pin", reference: "TP7", pad: "1", x: 1.5, y: 2.5 },
  },
  {
    description: "Pad 1 [VCC] of U3 on F.Cu",
    expected: { uuid, kind: "pad", pad: "1", net: "VCC", reference: "U3", layer: "F.Cu", x: 1.5, y: 2.5 },
  },
  {
    description: "PTH pad 1 [+BATT] of J2",
    expected: { uuid, kind: "pad", pad: "1", net: "+BATT", reference: "J2", x: 1.5, y: 2.5 },
  },
  {
    description: "NPTH pad of Module301",
    expected: { uuid, kind: "pad", reference: "Module301", x: 1.5, y: 2.5 },
  },
  {
    description: "PTH pad [<no net>] of BAT1",
    expected: { uuid, kind: "pad", reference: "BAT1", x: 1.5, y: 2.5 },
  },
  {
    description: "Footprint R1",
    expected: { uuid, kind: "footprint", reference: "R1", x: 1.5, y: 2.5 },
  },
  {
    description: "Footprint <no reference designator>",
    expected: { uuid, kind: "footprint", x: 1.5, y: 2.5 },
  },
  {
    description: "Reference field of R12",
    expected: { uuid, reference: "R12", x: 1.5, y: 2.5 },
  },
  {
    description: "Value field of POLY (VAL**)",
    expected: { uuid, reference: "POLY", x: 1.5, y: 2.5 },
  },
  {
    description: "Segment of J1 on F.Silkscreen",
    expected: { uuid, kind: "segment", reference: "J1", layer: "F.Silkscreen", x: 1.5, y: 2.5 },
  },
  {
    description: "Circle of J701 on F.Silkscreen",
    expected: { uuid, reference: "J701", layer: "F.Silkscreen", x: 1.5, y: 2.5 },
  },
  {
    description: "Polygon [<no net>] of POLY on F.Cu",
    expected: { uuid, reference: "POLY", layer: "F.Cu", x: 1.5, y: 2.5 },
  },
  {
    description: "Segment [<no net>] of F2 on B.Cu",
    expected: { uuid, kind: "segment", reference: "F2", layer: "B.Cu", x: 1.5, y: 2.5 },
  },
  {
    description: "Symbol J3 [USB_C_Receptacle_USB2.0_16P]",
    expected: { uuid, kind: "symbol", reference: "J3", x: 1.5, y: 2.5 },
  },
  {
    description: "Symbol TP7 Pin 1 [1, Passive, Line]",
    expected: { uuid, kind: "pin", reference: "TP7", pad: "1", x: 1.5, y: 2.5 },
  },
  {
    description: "Label 'VSYS'",
    expected: { uuid, x: 1.5, y: 2.5 },
  },
  {
    description: "Horizontal Wire, length 6.399 mm",
    expected: { uuid, x: 1.5, y: 2.5 },
  },
  {
    description: "Segment on Edge.Cuts",
    expected: { uuid, kind: "segment", layer: "Edge.Cuts", x: 1.5, y: 2.5 },
  },
  {
    description: "Mystery object",
    expected: { uuid, x: 1.5, y: 2.5 },
  },
  {
    description: "PCB text 'made of wood' on F.Silkscreen",
    expected: { uuid, layer: "F.Silkscreen", x: 1.5, y: 2.5 },
  },
  {
    description: "Text 'REV of board' of U1 on F.Fab",
    expected: { uuid, reference: "U1", layer: "F.Fab", x: 1.5, y: 2.5 },
  },
  {
    description: "Pad 1 [Net of A] of J1 on F.Cu",
    expected: {
      uuid,
      kind: "pad",
      pad: "1",
      net: "Net of A",
      reference: "J1",
      layer: "F.Cu",
      x: 1.5,
      y: 2.5,
    },
  },
  {
    description: "Track [GND] on Bestückung oben, length 1 mm",
    expected: { uuid, kind: "track", net: "GND", layer: "Bestückung oben", x: 1.5, y: 2.5 },
  },
  {
    description: "Zone [GND] on Bestückung oben and B.Cu, priority 0",
    expected: {
      uuid,
      kind: "zone",
      net: "GND",
      layers: ["Bestückung oben", "B.Cu"],
      x: 1.5,
      y: 2.5,
    },
  },
  {
    description: "Track [GND] on F.Cu",
    units: "in",
    expected: { uuid, kind: "track", net: "GND", layer: "F.Cu", x: 1.5 * 25.4, y: 2.5 * 25.4 },
  },
  {
    description: "Track [GND] on F.Cu",
    units: "mils",
    expected: { uuid, kind: "track", net: "GND", layer: "F.Cu", x: 1.5 * 0.0254, y: 2.5 * 0.0254 },
  },
];

describe("parseKicadReportItems", () => {
  it("parses every listed report item text", () => {
    for (const testCase of table) {
      expect(parse(testCase.description, undefined, testCase.units)).toEqual(testCase.expected);
    }
  });

  it("converts inches to millimetres", () => {
    const item = parse("Pad 2 [GND] of R1 on B.Cu", {}, "in");
    expect(item?.x).toBeCloseTo(38.1, 6);
    expect(item?.y).toBeCloseTo(63.5, 6);
  });

  it("converts mils to millimetres", () => {
    const item = parse("Pad 2 [GND] of R1 on B.Cu", {}, "mils");
    expect(item?.x).toBeCloseTo(1.5 * 0.0254, 6);
    expect(item?.y).toBeCloseTo(2.5 * 0.0254, 6);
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
