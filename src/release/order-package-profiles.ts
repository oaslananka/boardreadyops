/**
 * Vendor heading specifications for the `order` command.
 *
 * The heading names come from the vendor pages (JLCPCB help article,
 * PCBWay assembly file requirements). The `source` link and `checkedAt`
 * date record where the headings were taken from. They are not invented:
 * when a page cannot be opened, the profile reports the headings as
 * unconfirmed instead of guessing.
 *
 * Each profile keeps one table per output kind: pairs of
 * `[output heading, source field]`. The source field names a column in the
 * KiCad export (BOM or position). `bomColumnMap`, `positionColumnMap` and
 * a single `partNumberProperty` are deliberately absent: one table per
 * profile is enough, and part numbers are looked up per reference from the
 * schematic fields listed in `partNumberFields`.
 */

export type OrderProfileId = "jlcpcb" | "pcbway" | "generic";

export interface OrderProfile {
  id: OrderProfileId;
  name: string;
  /** Link to the vendor page the headings were read from. */
  source?: string;
  /** Date the headings were last checked against the page. */
  checkedAt?: string;
  /** Output BOM header columns, in order. */
  bomColumns: string[];
  /** Output placement header columns, in order. */
  positionColumns: string[];
  /**
   * Maps each output BOM heading to the KiCad BOM column that feeds it.
   * One `[heading, source field]` pair per column.
   */
  bomColumnSource: readonly [string, string][];
  /**
   * Maps each output placement heading to the KiCad position column that
   * feeds it. One `[heading, source field]` pair per column.
   */
  positionColumnSource: readonly [string, string][];
  /**
   * Schematic field names (case-insensitive) read as the part number, in
   * preference order. The first field present on a symbol wins. Empty when
   * the profile does not order by a vendor part number.
   */
  partNumberFields: readonly string[];
}

export const ORDER_PROFILE_IDS: readonly OrderProfileId[] = ["jlcpcb", "pcbway", "generic"];

const jlcpcbProfile: OrderProfile = {
  id: "jlcpcb",
  name: "JLCPCB",
  source: "https://jlcpcb.com/help/article/how-to-generate-the-bom-and-centroid-file-from-kicad",
  checkedAt: "2026-12-23",
  bomColumns: ["Comment", "Designator", "Footprint", "JLCPCB Part #"],
  positionColumns: ["Designator", "Mid X", "Mid Y", "Layer", "Rotation"],
  bomColumnSource: [
    ["Comment", "Value"],
    ["Designator", "Refs"],
    ["Footprint", "Footprint"],
    ["JLCPCB Part #", "Part Number"],
  ],
  positionColumnSource: [
    ["Designator", "Ref"],
    ["Mid X", "PosX"],
    ["Mid Y", "PosY"],
    ["Layer", "Side"],
    ["Rotation", "Rot"],
  ],
  partNumberFields: ["LCSC", "LCSC Part #", "LCSC Part Number", "JLCPCB Part #", "JLCPCB Part"],
};

const pcbwayProfile: OrderProfile = {
  id: "pcbway",
  name: "PCBWay",
  // The PCBWay requirements page lists which fields are needed but does not
  // publish exact column headings, so source/checkedAt are not claimed here.
  bomColumns: ["Designator", "Qty", "Package", "Value", "Part Number"],
  positionColumns: ["Designator", "X", "Y", "Rotation", "Side"],
  bomColumnSource: [
    ["Designator", "Refs"],
    ["Qty", "Qty"],
    ["Package", "Footprint"],
    ["Value", "Value"],
    ["Part Number", "Part Number"],
  ],
  positionColumnSource: [
    ["Designator", "Ref"],
    ["X", "PosX"],
    ["Y", "PosY"],
    ["Rotation", "Rot"],
    ["Side", "Side"],
  ],
  partNumberFields: ["Part Number", "MPN", "Manufacturer Part Number"],
};

const genericProfile: OrderProfile = {
  id: "generic",
  name: "Generic",
  bomColumns: ["Refs", "Value", "Footprint", "Qty"],
  positionColumns: ["Ref", "Val", "Package", "PosX", "PosY", "Rot", "Side"],
  bomColumnSource: [
    ["Refs", "Refs"],
    ["Value", "Value"],
    ["Footprint", "Footprint"],
    ["Qty", "Qty"],
  ],
  positionColumnSource: [
    ["Ref", "Ref"],
    ["Val", "Value"],
    ["Package", "Footprint"],
    ["PosX", "PosX"],
    ["PosY", "PosY"],
    ["Rot", "Rot"],
    ["Side", "Side"],
  ],
  partNumberFields: [],
};

const PROFILES: readonly OrderProfile[] = [jlcpcbProfile, pcbwayProfile, genericProfile];

export function orderProfile(id: string | undefined): OrderProfile | undefined {
  if (id === undefined) {
    return undefined;
  }
  const normalized = id.trim().toLowerCase();
  return PROFILES.find((profile) => profile.id === normalized);
}

export function listOrderProfiles(): OrderProfile[] {
  return [...PROFILES];
}
