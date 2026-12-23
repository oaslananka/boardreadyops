import { describe, expect, it } from "vitest";
import {
  bomExportOptions,
  csvCell,
  readBomParts,
  readPlacementRows,
  writeVendorBom,
  writeVendorPlacement,
} from "../../../src/release/order-package-files.js";
import { ORDER_PROFILE_IDS, type OrderProfile, orderProfile } from "../../../src/release/order-package-profiles.js";
import { withFixedDates } from "../../../src/release/order-package-zip.js";

function profile(id: string): OrderProfile {
  const found = orderProfile(id);
  if (!found) throw new Error(`No profile ${id}`);
  return found;
}

const BOM = [
  '"Refs","Value","Footprint","Off board","Part number 1","Part number 2"',
  '"R10","10k","R_0603","","C1",""',
  '"R2","10k","R_0603","","","C1"',
  '"R1","10k","R_0603","","C2",""',
  '"J-1","USB","USB_C","","",""',
  '"W1","Cable","","Excluded from board","",""',
  "",
].join("\n");

const PLACEMENT = [
  "Ref,Val,Package,PosX,PosY,Rot,Side",
  '"R10","10k","R_0603",10.5,-3.25,90.0,top',
  '"R2","10k","R_0603",1.0,-2.0,-45.0,bottom',
  "",
].join("\r\n");

describe("order package BOM", () => {
  it("never puts parts with different part numbers on one line", () => {
    expect(writeVendorBom(profile("jlcpcb"), readBomParts(BOM))).toBe(
      [
        "Comment,Designator,Footprint,JLCPCB Part #",
        "USB,J-1,USB_C,",
        "10k,R1,R_0603,C2",
        '10k,"R2,R10",R_0603,C1',
        "Cable,W1,,",
        "",
      ].join("\n"),
    );
  });

  it("writes the headings of the other manufacturers", () => {
    const parts = readBomParts(BOM).slice(0, 2);
    expect(writeVendorBom(profile("pcbway"), parts)).toBe(
      'Designator,Qty,Package,Value,Part Number\n"R2,R10",2,R_0603,10k,C1\n',
    );
    expect(writeVendorBom(profile("generic"), parts)).toBe('Refs,Value,Footprint,Qty\n"R2,R10",10k,R_0603,2\n');
  });

  it("keeps apart what is bought but not placed on the board", () => {
    expect(
      readBomParts(BOM)
        .filter((part) => !part.onBoard)
        .map((part) => part.reference),
    ).toEqual(["W1"]);
  });

  it("asks KiCad for one row per part and never for reference ranges", () => {
    const options = bomExportOptions(["LCSC", "LCSC Part #"]);
    expect(options).toContain("Reference,Value,Footprint,\u0024{EXCLUDE_FROM_BOARD},LCSC,LCSC Part #");
    expect(options).toContain("Refs,Value,Footprint,Off board,Part number 1,Part number 2");
    expect(options[options.indexOf("--group-by") + 1]).toBe("");
    expect(options[options.indexOf("--ref-range-delimiter") + 1]).toBe("");
  });
});

describe("order package placement", () => {
  it.each([
    ["jlcpcb", "Designator,Mid X,Mid Y,Layer,Rotation\nR2,1.0,-2.0,Bottom,-45.0\nR10,10.5,-3.25,Top,90.0\n"],
    ["pcbway", "Designator,X,Y,Rotation,Side\nR2,1.0,-2.0,-45.0,bottom\nR10,10.5,-3.25,90.0,top\n"],
    [
      "generic",
      "Ref,Val,Package,PosX,PosY,Rot,Side\nR2,10k,R_0603,1.0,-2.0,-45.0,bottom\nR10,10k,R_0603,10.5,-3.25,90.0,top\n",
    ],
  ])("fills every column for %s and ends without an empty line", (id, expected) => {
    expect(writeVendorPlacement(profile(id), readPlacementRows(PLACEMENT))).toBe(expected);
  });
});

describe("order package cells", () => {
  it.each(["10k", "+5V", "+3V3", "-12.5", "-45.0", "+", "µF"])("leaves the plain value %s alone", (value) => {
    expect(csvCell(value)).toBe(value);
  });

  it.each(["=1+1", "@SUM(A1)", "+A1*2", "-cmd|x", " =1"])("keeps a spreadsheet from running %s", (value) => {
    expect(csvCell(value)).toBe(`"'${value}"`);
  });

  it("quotes separators and quotes", () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
  });
});

describe("order package profiles", () => {
  it("offers three manufacturers and names a source only where headings were read", () => {
    expect(ORDER_PROFILE_IDS).toEqual(["jlcpcb", "pcbway", "generic"]);
    expect(profile(" JLCPCB ").headings?.source).toMatch(/^https:\/\/jlcpcb\.com\//u);
    expect(profile("pcbway").headings).toBeUndefined();
    expect(orderProfile("unknown")).toBeUndefined();
  });
});

describe("order package dates", () => {
  const fixed = (text: string) =>
    withFixedDates({ name: "x", data: Buffer.from(text, "latin1") }).data.toString("latin1");

  it.each([
    "%TF.CreationDate,DATE+03:00*%\r\n",
    "; #@! TF.CreationDate,DATE+03:00\r\n",
    "; DRILL file KiCad 10.0.9 date DATE\r\n",
    '"CreationDate": "DATE+03:00",\n',
  ])("replaces only the date in %j", (line) => {
    const first = fixed(line.replace("DATE", "2026-12-23T11:23:39"));
    expect(first).toBe(fixed(line.replace("DATE", "2025-01-02T03:04:05")));
    expect(first).toBe(line.replace(/DATE(?:\+03:00)?/u, "1980-01-01T00:00:00+00:00"));
  });

  it("keeps the end of a Gerber comment and every other byte", () => {
    const text = "G04 Created by KiCad (PCBNEW 10.0.9) date 2026-12-23 11:23:39*\r\nX1980Y2026D01*\r\n\u00e9\u00ff";
    expect(fixed(text)).toBe(text.replace("2026-12-23 11:23:39", "1980-01-01T00:00:00+00:00"));
  });
});
