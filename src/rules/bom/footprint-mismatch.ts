import { RULE_CLASSIFICATIONS } from "../../core/rule-registry.js";
import { configuredSeverity, finding, nothingToCheck, rule, shouldRun } from "../helpers.js";
import { loadBomContext } from "./shared.js";

export const footprintMismatchRule = rule(
  {
    id: "bom.footprint-mismatch",
    title: "BOM footprint differs from PCB footprint",
    description: "Compares normalized BOM footprint values with PCB footprint assignments.",
    rationale: "Footprint mismatches can make sourced parts incompatible with the fabricated board.",
    defaultSeverity: "medium",
    appliesTo: ["bom", "pcb"],
    configKeys: ["rules.bom.footprint-mismatch.severity"],
    kicadVersions: ["9", "10", "future"],
    tags: ["bom", "footprint", "pcb"],
    ...RULE_CLASSIFICATIONS.manufacturabilityPresence,
  },
  async (context) => {
    if (!shouldRun(context, "bom.footprint-mismatch")) {
      return [];
    }
    const { bomRows, pcbFootprints } = await loadBomContext(context);
    if (bomRows.length === 0) return nothingToCheck(context, "No parts list file (BOM) was found");
    if (!bomRows.some((row) => row.footprint)) return nothingToCheck(context, "The parts list names no footprints");
    return bomRows
      .filter(
        (row) =>
          row.footprint &&
          pcbFootprints.has(row.reference) &&
          pcbFootprints.get(row.reference)?.footprint !== row.footprint,
      )
      .map((row) =>
        finding(context, {
          ruleId: "bom.footprint-mismatch",
          severity: configuredSeverity(context, "bom.footprint-mismatch", "medium"),
          message: pcbFootprints.get(row.reference)?.footprint
            ? `${row.reference} BOM footprint ${row.footprint} does not match PCB footprint ${pcbFootprints.get(row.reference)?.footprint}.`
            : `${row.reference} BOM footprint ${row.footprint} cannot be compared: the PCB footprint assignment is missing.`,
          path: row.sourcePath,
          kind: "bom",
          line: row.line,
          details: {
            reference: row.reference,
            bom: row.footprint,
            pcb: pcbFootprints.get(row.reference)?.footprint,
          },
        }),
      );
  },
);
