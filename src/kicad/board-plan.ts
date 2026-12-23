import { cropViewBox } from "./board-images.js";
import { boardOutlineBounds, boardOutlinePath } from "./board-outline.js";
import { readDesignFile } from "./parsers/project-files.js";
import { describePcb, type PcbFootprint } from "./pcb.js";
import { MAX_KICAD_TEXT_BYTES, parseKicadDocument } from "./project-model.js";

type Rectangle = [x: number, y: number, width: number, height: number];

interface PlannedPart {
  ref: string;
  fp: string;
  dnp: boolean;
  x: number;
  y: number;
  side: "front" | "back";
}

/** What the board file itself says, without starting KiCad. */
export interface BoardPlan {
  /** Box around the outline in board millimetres. */
  box?: Rectangle;
  /** The area that drawings of this board show. */
  region?: Rectangle;
  /** SVG path data of the outline; empty when it is missing or open. */
  outline: string;
  revision?: string;
  copper: number;
  parts: PlannedPart[];
}

/** Undefined when the file is missing or is not a board that can be read. */
export async function readBoardPlan(file: string): Promise<BoardPlan | undefined> {
  const text = await readDesignFile(file);
  if (!text || Buffer.byteLength(text) > MAX_KICAD_TEXT_BYTES) return undefined;
  const model = parseKicadDocument(text, "pcb");
  if (!model.root) return undefined;
  const board = describePcb(model);
  const bounds = boardOutlineBounds(model);
  const crop = bounds ? cropViewBox(bounds) : undefined;
  return {
    ...(bounds ? { box: [bounds.minX, bounds.minY, bounds.maxX - bounds.minX, bounds.maxY - bounds.minY] } : {}),
    ...(crop ? { region: [crop.x, crop.y, crop.w, crop.h] } : {}),
    outline: boardOutlinePath(model),
    ...(board.revision ? { revision: board.revision } : {}),
    copper: board.copperLayerCount,
    parts: board.footprints.flatMap(plannedPart),
  };
}

function plannedPart(footprint: PcbFootprint): PlannedPart[] {
  const { reference, at } = footprint;
  if (!reference || !at) return [];
  const side = footprint.layers.at(0)?.startsWith("B.") ? "back" : "front";
  return [{ ref: reference, fp: footprint.footprint, dnp: footprint.dnp, x: at.x, y: at.y, side }];
}
