import type { BoardPageData, BoardPageGroup, BoardPagePlace } from "../../../../src/report/board/types.js";

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg"><path fill="#C83434" d="M0 0"/><path fill="#ffffff" d="M1 1"/></svg>';

export function place(text: string, rest: Partial<BoardPagePlace> = {}): BoardPagePlace {
  return { text, facts: [], ...rest };
}

export function group(key: string, level: BoardPageGroup["level"], places: BoardPagePlace[]): BoardPageGroup {
  return { key, level, title: `Title of ${key}`, why: "", steps: [], places };
}

/** A board of 60 by 40 mm whose corner is at 100, 50, with a problem of every level. */
export function sampleData(rest: Partial<BoardPageData> = {}): BoardPageData {
  return {
    project: "Main board",
    revision: "B",
    checked: "2026-12-23 11:15 UTC",
    kicad: "10.0.9",
    tool: "1.75.0",
    size: [60, 40],
    copper: 4,
    box: [100, 50, 60, 40],
    region: [93, 46, 74, 48],
    outline: "M100 50H160V90H100Z",
    photos: {
      front: { src: "data:image/png;base64,AAAA", rect: [90, 45, 80, 45] },
      back: { src: "data:image/png;base64,BBBB", rect: [90, 45, 80, 45] },
    },
    layers: { F_Cu: SVG, B_Cu: SVG, F_Mask: SVG, B_Mask: SVG, In1_Cu: SVG, F_Silkscreen: SVG },
    groups: [
      {
        ...group("drc.clearance", "block", [
          place("Track too close to pad 1", {
            x: 110,
            y: 60,
            side: "front",
            layer: "F.Cu",
            value: "required 0.2 mm, actual 0.1 mm",
            facts: [["File", "main.kicad_pcb"]],
          }),
          place("Track too close to pad 2", { x: 150, y: 70, side: "back", layer: "B.Cu" }),
          place("Zone too close", { x: 130, y: 80, side: "both", layer: "In1.Cu" }),
        ]),
        why: "Copper that is too close can short.",
        steps: ["Open the board.", "Move the track."],
        link: "https://example.test/clearance",
      },
      group("erc.pin", "look", [place("Pin 3 is open", { sheet: "/", value: "U1" })]),
      group("design.note", "note", [place("No fiducials", { x: 105, y: 55, side: "front", layer: "Edge.Cuts" })]),
    ],
    parts: [
      { ref: "U1", value: "MCU", fp: "QFN-48", mpn: "ABC1", dnp: false, x: 120, y: 65, side: "front" },
      { ref: "C7", value: "", fp: "C_0402", mpn: "", dnp: true, x: 140, y: 75, side: "back" },
      { ref: "H1", value: "Spacer", fp: "", mpn: "", dnp: false },
    ],
    checked_list: [
      ["Clearance", "3 results"],
      ["Outline", "Nothing found"],
    ],
    not_checked: [["Drill files", "No drill file"]],
    missing: [],
    evidence: [
      { title: "This run", rows: [["Problems", "5"]] },
      { title: "Other files of this run", rows: [], links: [["JSON report", "out.json"]] },
    ],
    ...rest,
  };
}
