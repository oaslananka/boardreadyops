/** What the board file says about one part. */
export interface OrderFootprint {
  reference: string;
  /** KiCad's own "do not populate" attribute. */
  dnpAttribute: boolean;
  boardOnly: boolean;
  excludeFromPosFiles: boolean;
  excludeFromBom: boolean;
  /** Linked to a schematic symbol. */
  hasSymbol: boolean;
}

/** What the package is compared with, read from the board file and from KiCad's board statistics. */
export interface OrderBoardFacts {
  requiredGerberLayers: string[];
  revision?: string | undefined;
  /** Board size and thickness as KiCad states them, for example "16.5000 mm". */
  width?: string | undefined;
  height?: string | undefined;
  thickness?: string | undefined;
  holes: { plated: number; nonPlated: number };
  footprints: OrderFootprint[];
}

const FABRICATION_LAYER = /^(?:(?:F|B|In\d+)\.Cu|[FB]\.(?:Mask|SilkS|Silkscreen|Paste)|Edge\.Cuts)$/u;

/** Layers a manufacturer needs a Gerber file for: copper, mask, silkscreen, paste and the board edge. */
export function requiredOrderGerberLayers(layerNames: readonly string[]): string[] {
  return [...new Set(layerNames.filter((name) => FABRICATION_LAYER.test(name)))];
}
