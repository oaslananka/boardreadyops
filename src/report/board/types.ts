/** What a running check tells an open page. The version grows with every new result. */
export interface LiveState {
  phase: "checking" | "drawing" | "ready" | "failed" | "stopped";
  version: number;
  message?: string;
}

/** Everything the page needs. The page draws this and computes nothing about the board itself. */
export interface BoardPageData {
  project: string;
  revision?: string;
  /** Date and time of the run, already formatted. */
  checked: string;
  kicad?: string;
  tool: string;
  /** Width and height of the outline in mm. */
  size?: [number, number];
  copper?: number;
  /** Outline box in board millimetres: x, y, width, height. */
  box?: [number, number, number, number];
  /** Drawn area around the box. It has the same centre as the box, because the back side is mirrored around it. */
  region?: [number, number, number, number];
  /** SVG path data of the closed outline in board millimetres; empty when it is not known or not closed. */
  outline: string;
  /** Data URL of the picture and the rectangle in mm that it covers. For the back, x is measured in the mirrored view. */
  photos: Partial<Record<"front" | "back", { src: string; rect: [number, number, number, number] }>>;
  /** The board as it was before the change, placed in the same millimetres. Absent when the board did not change. */
  before?: { name: string; photos: BoardPageData["photos"] };
  /** Sanitised SVG text by layer name with an underscore, for example F_Cu, In1_Cu, B_Silkscreen, Edge_Cuts. viewBox equals region. */
  layers: Record<string, string>;
  /** The project has no settings file yet. */
  unconfigured?: boolean;
  /** The earlier result that this one is compared with, for example "commit 1a2b3c4". Only then places have a change. */
  compared?: string;
  /** Sorted: level first, then number of places. */
  groups: BoardPageGroup[];
  parts: BoardPagePart[];
  checked_list: [name: string, result: string][];
  not_checked: [name: string, reason: string][];
  /** Checks that should have run but could not. The headline names them. */
  missing: string[];
  /** Further facts of the run for release records, shown under Checks. */
  evidence: BoardPageEvidence[];
}

export interface BoardPageEvidence {
  title: string;
  rows: [name: string, value: string][];
  /** Files next to the page: label and relative path. */
  links?: [label: string, href: string][];
}

export interface BoardPageGroup {
  /** Rule id. */
  key: string;
  /** block: do not order yet. look: decide yourself. note: for information. */
  level: "block" | "look" | "note";
  title: string;
  why: string;
  steps: string[];
  /** Page that describes the check. */
  link?: string;
  places: BoardPagePlace[];
}

export interface BoardPagePlace {
  text: string;
  /** Against the earlier result. A fixed place is not a problem any more and does not count. */
  change?: "new" | "fixed" | "unchanged";
  /** Position in board millimetres. Without it the place is only in the list. */
  x?: number;
  y?: number;
  side?: "front" | "back" | "both";
  layer?: string;
  /** Schematic sheet path, for places without a position on the board. */
  sheet?: string;
  /** Required and actual value, for example "required 0.254 mm, actual 0.185 mm". */
  value?: string;
  /** Design file, for places that are neither on the drawn board nor on a sheet. */
  file?: string;
  /** Everything else that is known about this place, for release records. */
  facts: [name: string, value: string][];
}

export interface BoardPagePart {
  ref: string;
  value: string;
  fp: string;
  mpn: string;
  dnp: boolean;
  x?: number;
  y?: number;
  side?: "front" | "back";
}
