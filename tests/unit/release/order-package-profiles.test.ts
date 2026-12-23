import { describe, expect, it } from "vitest";
import {
  DEFAULT_BOM_COLUMNS,
  DEFAULT_POSITION_COLUMNS,
  listOrderProfiles,
  orderProfile,
} from "../../../src/release/order-package-profiles.js";

describe("order profile heading specifications", () => {
  it("exposes the three order profiles", () => {
    expect(listOrderProfiles().map((profile) => profile.id)).toEqual(["jlcpcb", "pcbway", "generic"]);
  });

  it("resolves jlcpcb with source and checkedAt and the JLCPCB headings", () => {
    const profile = orderProfile("jlcpcb");
    expect(profile).toBeDefined();
    expect(profile?.source).toBe(
      "https://jlcpcb.com/help/article/how-to-generate-the-bom-and-centroid-file-from-kicad",
    );
    expect(profile?.checkedAt).toBe("2026-12-23");
    expect(profile?.bomColumns).toEqual(["Comment", "Designator", "Footprint", "JLCPCB Part #"]);
    expect(profile?.positionColumns).toEqual(["Designator", "Mid X", "Mid Y", "Layer", "Rotation"]);
  });

  it("resolves pcbway with source and checkedAt and the PCBWay headings", () => {
    const profile = orderProfile("pcbway");
    expect(profile).toBeDefined();
    expect(profile?.source).toBe("https://www.pcbway.com/assembly-file-requirements.html");
    expect(profile?.checkedAt).toBe("2026-12-23");
    expect(profile?.bomColumns).toEqual(["Designator", "Qty", "Package", "Value", "Part Number"]);
    expect(profile?.positionColumns).toEqual(["Designator", "X", "Y", "Rotation", "Side"]);
  });

  it("uses the plain KiCad column names for the generic profile", () => {
    const profile = orderProfile("generic");
    expect(profile?.bomColumns).toEqual(DEFAULT_BOM_COLUMNS);
    expect(profile?.positionColumns).toEqual(DEFAULT_POSITION_COLUMNS);
    expect(profile?.source).toBeUndefined();
    expect(profile?.checkedAt).toBeUndefined();
  });

  it("returns undefined for unknown or missing profiles", () => {
    expect(orderProfile(undefined)).toBeUndefined();
    expect(orderProfile("oshpark")).toBeUndefined();
  });
});
