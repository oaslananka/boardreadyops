/** One entry of the job file (.gbrjob) KiCad writes next to the Gerber files. */
export interface GerberJobFile {
  path: string;
  fileFunction: string;
}

const SIDE_NAMES = new Map([
  ["top", "top"],
  ["bot", "bottom"],
]);

const SIDE_PURPOSES = new Map([
  ["soldermask", "solder mask"],
  ["legend", "silkscreen"],
  ["solderpaste", "solder paste"],
]);

const SIDE_FUNCTIONS = new Map([
  ["Mask", "soldermask"],
  ["SilkS", "legend"],
  ["Silkscreen", "legend"],
  ["Paste", "solderpaste"],
]);

function functionParts(fileFunction: string): string[] {
  return fileFunction
    .toLowerCase()
    .split(",")
    .map((part) => part.trim());
}

/** Says in plain words what a Gerber file is for, from its file function ("Copper,L2,Inr"). */
export function gerberPurpose(fileFunction: string): string {
  const [kind = "", first = "", second = ""] = functionParts(fileFunction);
  if (kind === "profile") {
    return "board outline";
  }
  if (kind === "copper") {
    const side = SIDE_NAMES.get(second);
    return side ? `${side} copper` : `inner copper, layer ${first.replace("l", "")}`;
  }
  const side = SIDE_NAMES.get(first);
  const purpose = SIDE_PURPOSES.get(kind);
  return side && purpose ? `${side} ${purpose}` : "Gerber file";
}

/** True when the file function belongs to the board layer; names the user gave to layers do not matter. */
export function fileFunctionMatchesLayer(fileFunction: string, layer: string): boolean {
  const [kind, first, second] = functionParts(fileFunction);
  if (layer === "Edge.Cuts") {
    return kind === "profile";
  }
  const [side = "", type = ""] = layer.split(".");
  if (type !== "Cu") {
    return kind === SIDE_FUNCTIONS.get(type) && first === (side === "F" ? "top" : "bot");
  }
  if (kind !== "copper") {
    return false;
  }
  if (side.startsWith("In")) {
    return second === "inr" && first === `l${Number(side.slice(2)) + 1}`;
  }
  return second === (side === "F" ? "top" : "bot");
}
