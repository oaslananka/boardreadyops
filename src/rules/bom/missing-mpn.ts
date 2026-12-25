import { RULE_CLASSIFICATIONS } from "../../core/rule-registry.js";
import { configFor, configuredSeverity, finding, nothingToCheck, refIgnored, rule, shouldRun } from "../helpers.js";
import { loadBomContext } from "./shared.js";

export const missingMpnRule = rule(
  {
    id: "bom.missing-mpn",
    title: "BOM row is missing manufacturer part number",
    description: "Checks populated BOM and schematic rows for missing manufacturer part numbers.",
    rationale: "Assembly sourcing needs stable part numbers to avoid ambiguous substitutions.",
    defaultSeverity: "high",
    appliesTo: ["bom", "schematic"],
    configKeys: ["rules.bom.missing-mpn.ignore-refs"],
    kicadVersions: ["9", "10", "future"],
    tags: ["bom", "mpn", "sourcing"],
    ...RULE_CLASSIFICATIONS.sourcingPresence,
  },
  async (context) => {
    if (!shouldRun(context, "bom.missing-mpn")) {
      return [];
    }
    const config = configFor(context, "bom.missing-mpn");
    const { bomRows, schematicRows } = await loadBomContext(context);
    const rows = bomRows.length > 0 ? bomRows : schematicRows;
    if (rows.length === 0) return nothingToCheck(context, "No parts were found");
    return rows
      .filter((row) => !row.dnp && !refIgnored(row.reference, config["ignore-refs"]) && !row.mpn)
      .map((row) =>
        finding(context, {
          ruleId: "bom.missing-mpn",
          severity: configuredSeverity(context, "bom.missing-mpn", "high"),
          message: row.reference.startsWith("#")
            ? `KiCad virtual symbol ${row.reference} was included in the exported BOM. Exclude it from the exported BOM.`
            : `${row.reference} is missing an MPN.`,
          path: row.sourcePath,
          kind: row.sourceKind === "bom" ? "bom" : "schematic",
          line: row.line,
          details: { reference: row.reference },
        }),
      );
  },
);
