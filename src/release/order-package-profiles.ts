/** Output heading and the column of the KiCad export that feeds it. */
export type OrderColumn = readonly [heading: string, source: string];

export interface OrderProfile {
  id: string;
  name: string;
  /** Vendor page the headings were read from. Absent when the page names no exact headings. */
  headings?: { source: string; checkedAt: string };
  bom: readonly OrderColumn[];
  placement: readonly OrderColumn[];
  /** Schematic fields that hold the vendor's part number; the first one that is filled in counts. */
  partNumberFields: readonly string[];
}

const PROFILES: readonly OrderProfile[] = [
  {
    id: "jlcpcb",
    name: "JLCPCB",
    headings: {
      source: "https://jlcpcb.com/help/article/how-to-generate-the-bom-and-centroid-file-from-kicad",
      checkedAt: "2026-12-23",
    },
    bom: [
      ["Comment", "Value"],
      ["Designator", "Refs"],
      ["Footprint", "Footprint"],
      ["JLCPCB Part #", "Part Number"],
    ],
    placement: [
      ["Designator", "Ref"],
      ["Mid X", "PosX"],
      ["Mid Y", "PosY"],
      ["Layer", "Layer"],
      ["Rotation", "Rot"],
    ],
    partNumberFields: ["LCSC", "LCSC Part #", "LCSC Part", "LCSC Part Number", "JLCPCB Part #", "JLCPCB Part"],
  },
  {
    id: "pcbway",
    name: "PCBWay",
    bom: [
      ["Designator", "Refs"],
      ["Qty", "Qty"],
      ["Package", "Footprint"],
      ["Value", "Value"],
      ["Part Number", "Part Number"],
    ],
    placement: [
      ["Designator", "Ref"],
      ["X", "PosX"],
      ["Y", "PosY"],
      ["Rotation", "Rot"],
      ["Side", "Side"],
    ],
    partNumberFields: ["MPN", "Manufacturer Part Number", "Mfr Part Number", "Part Number"],
  },
  {
    id: "generic",
    name: "Generic",
    bom: [
      ["Refs", "Refs"],
      ["Value", "Value"],
      ["Footprint", "Footprint"],
      ["Qty", "Qty"],
    ],
    placement: ["Ref", "Val", "Package", "PosX", "PosY", "Rot", "Side"].map((name) => [name, name] as const),
    partNumberFields: [],
  },
];

export const ORDER_PROFILE_IDS: readonly string[] = PROFILES.map((profile) => profile.id);

export function orderProfile(id: string): OrderProfile | undefined {
  const normalized = id.trim().toLowerCase();
  return PROFILES.find((profile) => profile.id === normalized);
}
