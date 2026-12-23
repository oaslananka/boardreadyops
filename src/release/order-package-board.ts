export interface OrderFootprintView {
  reference: string;
  dnp: boolean;
  boardOnly: boolean;
  excludeFromPosFiles: boolean;
  excludeFromBom: boolean;
  layers: string[];
}

export interface OrderDrillHoleGroup {
  count: number;
  plated: boolean;
  startLayer?: string | undefined;
  stopLayer?: string | undefined;
}

export interface OrderComponentCounts {
  tht: number;
  smd: number;
  unspecified: number;
}

export interface OrderBoardFacts {
  layerNames: string[];
  copperLayers: string[];
  requiredGerberLayers: string[];
  revision?: string | undefined;
  width?: string | undefined;
  height?: string | undefined;
  thickness?: string | undefined;
  componentCounts: OrderComponentCounts;
  drillHoles: OrderDrillHoleGroup[];
  footprints: OrderFootprintView[];
}

function isCopperLayer(name: string): boolean {
  return name.endsWith(".Cu");
}

function isMaskLayer(name: string): boolean {
  return name.includes(".Mask");
}

function isSilkscreenLayer(name: string): boolean {
  return name.includes(".Silks") || name.includes(".Silkscreen");
}

function isEdgeCutsLayer(name: string): boolean {
  return name === "Edge.Cuts";
}

/**
 * Layer names that must have a Gerber file: copper layers, both mask layers,
 * both silkscreen layers and the board edge layer.
 */
export function requiredOrderGerberLayers(layerNames: readonly string[]): string[] {
  return [
    ...new Set(
      layerNames.filter(
        (name) => isCopperLayer(name) || isMaskLayer(name) || isSilkscreenLayer(name) || isEdgeCutsLayer(name),
      ),
    ),
  ];
}
