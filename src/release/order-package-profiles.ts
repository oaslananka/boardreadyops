/**
 * Vendor heading specifications for the `order` command.
 *
 * The heading names come from the vendor pages (JLCPCB help article,
 * PCBWay assembly file requirements). The `source` link and `checkedAt`
 * date record where the headings were taken from. They are not invented:
 * when a page cannot be opened, the profile reports the headings as
 * unconfirmed instead of guessing.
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
   * Maps default KiCad BOM column names to output column names.
   * An empty string drops the column.
   */
  bomColumnMap: Record<string, string>;
  /**
   * Maps default KiCad placement column names to output column names.
   * An empty string drops the column.
   */
  positionColumnMap: Record<string, string>;
  /**
   * Schematic property (or field) name used as the manufacturer part number.
   */
  partNumberProperty?: string;
}

export const ORDER_PROFILE_IDS: readonly OrderProfileId[] = ["jlcpcb", "pcbway", "generic"];

export const DEFAULT_BOM_COLUMNS = ["Refs", "Value", "Footprint", "Qty", "DNP"];
export const DEFAULT_POSITION_COLUMNS = ["Ref", "Val", "Package", "PosX", "PosY", "Rot", "Side"];

const jlcpcbProfile: OrderProfile = {
  id: "jlcpcb",
  name: "JLCPCB",
  source: "https://jlcpcb.com/help/article/how-to-generate-the-bom-and-centroid-file-from-kicad",
  checkedAt: "2026-12-23",
  bomColumns: ["Comment", "Designator", "Footprint", "JLCPCB Part #"],
  positionColumns: ["Designator", "Mid X", "Mid Y", "Layer", "Rotation"],
  bomColumnMap: {
    Refs: "Designator",
    Value: "Comment",
    Footprint: "Footprint",
    Qty: "",
    DNP: "",
  },
  positionColumnMap: {
    Ref: "Designator",
    Val: "",
    Package: "",
    PosX: "Mid X",
    PosY: "Mid Y",
    Rot: "Rotation",
    Side: "Layer",
  },
  partNumberProperty: "LCSC Part #",
};

const pcbwayProfile: OrderProfile = {
  id: "pcbway",
  name: "PCBWay",
  source: "https://www.pcbway.com/assembly-file-requirements.html",
  checkedAt: "2026-12-23",
  bomColumns: ["Designator", "Qty", "Package", "Value", "Part Number"],
  positionColumns: ["Designator", "X", "Y", "Rotation", "Side"],
  bomColumnMap: {
    Refs: "Designator",
    Value: "Value",
    Footprint: "Package",
    Qty: "Qty",
    DNP: "",
  },
  positionColumnMap: {
    Ref: "Designator",
    Val: "",
    Package: "",
    PosX: "X",
    PosY: "Y",
    Rot: "Rotation",
    Side: "Side",
  },
  partNumberProperty: "Part Number",
};

const genericProfile: OrderProfile = {
  id: "generic",
  name: "Generic",
  bomColumns: [...DEFAULT_BOM_COLUMNS],
  positionColumns: [...DEFAULT_POSITION_COLUMNS],
  bomColumnMap: {},
  positionColumnMap: {},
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
  return PROFILES.map((profile) => ({
    ...profile,
    bomColumnMap: { ...profile.bomColumnMap },
    positionColumnMap: { ...profile.positionColumnMap },
  }));
}
