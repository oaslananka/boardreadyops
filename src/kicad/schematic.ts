import type { BomRow } from "../bom/types.js";
import { readDesignFile } from "./parsers/project-files.js";
import {
  directChildLists,
  findKiCadLists,
  type KiCadDocumentModel,
  listChildValue,
  listHead,
  listValue,
  parseKicadDocument,
  propertyValue,
} from "./project-model.js";

import type { SexprListNode } from "./sexpr.js";

export { extractBlocks } from "./sexpr.js";

/**
 * Reads the requested schematic symbol fields per reference, returning the
 * first field that is present on each symbol. Used to look up part numbers
 * (e.g. LCSC) per reference for vendor order files.
 */
export async function readComponentPartNumbers(
  file: string,
  fieldNames: readonly string[],
): Promise<Map<string, string>> {
  const partNumbers = new Map<string, string>();
  if (fieldNames.length === 0) {
    return partNumbers;
  }
  const text = (await readDesignFile(file)) ?? "";
  const model = parseKicadDocument(text, "schematic");
  for (const symbol of findKiCadLists(model, "symbol")) {
    const reference = propertyValue(symbol, "Reference");
    if (!reference) {
      continue;
    }
    for (const field of fieldNames) {
      const value = propertyValue(symbol, field);
      if (value !== undefined && value !== "") {
        partNumbers.set(reference, value);
        break;
      }
    }
  }
  return partNumbers;
}

export interface SchematicSheetReference {
  sheetName?: string | undefined;
  fileName: string;
  pins: string[];
}

export interface ParsedSchematic {
  components: BomRow[];
  netLabels: Set<string>;
  localLabels: Set<string>;
  globalLabels: Set<string>;
  hierarchicalLabels: Set<string>;
  sheetReferences: SchematicSheetReference[];
  connectedPins: { designator: string; pin: string; net: string }[];
  variantProperties: Map<string, string>;
  hopOverWireCrossings: number;
}

export async function parseSchematic(file: string): Promise<ParsedSchematic> {
  const text = (await readDesignFile(file)) ?? "";
  const model = parseKicadDocument(text, "schematic");
  const components = parsedComponents(model, file, false);
  const localLabels = labelSet(model, "label");
  const globalLabels = labelSet(model, "global_label");
  const hierarchicalLabels = labelSet(model, "hierarchical_label");
  const connectedPins = findKiCadLists(model, "pin")
    .map((pin) => ({
      pin: listValue(pin) ?? "",
      net: listChildValue(pin, "net") ?? "",
      designator: listChildValue(pin, "ref") ?? "",
    }))
    .filter((pin) => pin.pin && pin.net && pin.designator);

  return {
    components,
    netLabels: new Set([...localLabels, ...globalLabels, ...hierarchicalLabels]),
    localLabels,
    globalLabels,
    hierarchicalLabels,
    sheetReferences: sheetReferences(model, false),
    connectedPins,
    variantProperties: new Map(
      components
        .map((component) => [component.reference, component.raw?.Variant])
        .filter((entry): entry is [string, string] => typeof entry[1] === "string"),
    ),
    hopOverWireCrossings: findKiCadLists(model, "hop_over").length,
  };
}

interface BomSheetReference extends SchematicSheetReference {
  uuid?: string | undefined;
}

interface BomSchematic {
  components: BomRow[];
  sheetReferences: BomSheetReference[];
  instancePath?: string | undefined;
  instanceReferencesResolved: boolean;
}

function validUuid(value: string | undefined): string | undefined {
  return value && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu.test(value) ? value.toLowerCase() : undefined;
}

function exactInstanceReference(
  symbol: SexprListNode,
  project: string,
  instancePath: string | undefined,
): string | undefined {
  const instances = directChildLists(symbol, "instances").flatMap((entry) => directChildLists(entry, "project"));
  if (instances.length === 0) return undefined;
  const matchingPaths = (projectName: string) =>
    instances
      .filter((entry) => listValue(entry) === projectName)
      .flatMap((entry) => directChildLists(entry, "path"))
      .filter((entry) => instancePath !== undefined && listValue(entry)?.toLowerCase() === instancePath);
  const named = matchingPaths(project);
  // Some KiCad symbols retain an unnamed project entry. Its exact sheet UUID path
  // is usable only if no active named entry matches; never borrow a foreign named project.
  const matching = named.length > 0 ? named : matchingPaths("");
  const reference = matching.length === 1 && matching[0] ? listChildValue(matching[0], "reference") : undefined;
  if (!reference)
    throw new Error(
      "BOM schematic instance reference is missing or ambiguous; verify the active project and sheet path.",
    );
  return reference;
}

/** BOM extraction reads only placed symbols and declared pages; general net-graph discovery is unchanged. */
export function parseBomSchematic(
  text: string,
  file: string,
  project: string,
  parentInstancePath: string | null = null,
): BomSchematic {
  const model = parseKicadDocument(text, "schematic");
  if (!model.root || listHead(model.root) !== "kicad_sch" || model.ast.errors.length > 0) {
    throw new Error("Cannot extract BOM evidence from a malformed schematic.");
  }
  const rootId = validUuid(listChildValue(model.root, "uuid"));
  const rootInstancePath = rootId ? `/${rootId}` : undefined;
  const instancePath = parentInstancePath === null ? rootInstancePath : parentInstancePath || undefined;
  let instanceReferencesResolved = instancePath !== undefined;
  const components = parsedComponents(model, file, true, (symbol, fallback) => {
    if (listChildValue(symbol, "in_bom") === "no" || fallback?.startsWith("#")) return fallback;
    const reference = exactInstanceReference(symbol, project, instancePath);
    if (reference === undefined) instanceReferencesResolved = false;
    return reference ?? fallback;
  });
  return { components, sheetReferences: sheetReferences(model, true), instancePath, instanceReferencesResolved };
}

function parsedComponents(
  model: KiCadDocumentModel,
  file: string,
  bomHierarchy: boolean,
  resolveReference?: (symbol: SexprListNode, fallback: string | undefined) => string | undefined,
): BomRow[] {
  const components: BomRow[] = [];
  const symbols = bomHierarchy && model.root ? directChildLists(model.root, "symbol") : findKiCadLists(model, "symbol");
  for (const symbol of symbols) {
    const fallback = propertyValue(symbol, "Reference");
    const reference = resolveReference ? resolveReference(symbol, fallback) : fallback;
    if (!reference || !/\d/.test(reference)) {
      continue;
    }
    const variant = propertyValue(symbol, "Variant");
    components.push({
      reference,
      value: propertyValue(symbol, "Value"),
      footprint: propertyValue(symbol, "Footprint"),
      manufacturer: propertyValue(symbol, "Manufacturer") ?? propertyValue(symbol, "Mfr"),
      mpn: propertyValue(symbol, "MPN") ?? propertyValue(symbol, "Manufacturer Part Number"),
      dnp: boolValue(
        (bomHierarchy ? listChildValue(symbol, "dnp") : undefined) ??
          propertyValue(symbol, "DNP") ??
          propertyValue(symbol, "Dopopulate"),
      ),
      ...(listChildValue(symbol, "in_bom") === "no" ? { inBom: false } : {}),
      raw: variant ? { Variant: variant } : undefined,
      sourcePath: file,
      sourceKind: "schematic",
    });
  }
  return components;
}

function labelSet(model: ReturnType<typeof parseKicadDocument>, head: string): Set<string> {
  return new Set(
    findKiCadLists(model, head)
      .map((label) => listValue(label) ?? "")
      .filter(Boolean),
  );
}

function sheetReferences(model: ReturnType<typeof parseKicadDocument>, bomHierarchy: boolean): BomSheetReference[] {
  const sheets = bomHierarchy && model.root ? directChildLists(model.root, "sheet") : findKiCadLists(model, "sheet");
  return sheets.flatMap((sheet) => {
    const fileName =
      (bomHierarchy ? propertyValue(sheet, "Sheetfile") : undefined) ?? propertyValue(sheet, "Sheet file");
    if (!fileName) {
      if (bomHierarchy) throw new Error("BOM schematic sheet is missing its declared filename.");
      return [];
    }
    const reference: BomSheetReference = {
      fileName,
      ...(bomHierarchy ? { uuid: validUuid(listChildValue(sheet, "uuid")) } : {}),
      pins: directChildLists(sheet, "pin")
        .map((pin) => listValue(pin) ?? "")
        .filter(Boolean),
    };
    const sheetName =
      (bomHierarchy ? propertyValue(sheet, "Sheetname") : undefined) ?? propertyValue(sheet, "Sheet name");
    if (sheetName) {
      reference.sheetName = sheetName;
    }
    return [reference];
  });
}

function boolValue(value: string | undefined): boolean {
  return /^(true|yes|1|dnp)$/i.test(value ?? "");
}
