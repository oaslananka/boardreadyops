import path from "node:path";
import type { RuleContext } from "../../core/context.js";
import { RULE_CLASSIFICATIONS } from "../../core/rule-registry.js";
import { parsePcb } from "../../kicad/pcb.js";
import { configFor, configuredSeverity, finding, nothingToCheck, rule, shouldRun } from "../helpers.js";

export const copperBalanceRule = rule(
  {
    id: "design.copper-balance",
    title: "A board layer has very little copper",
    description:
      "Measures the copper on every copper layer (filled zones, tracks, vias and pads) against the minimum coverage.",
    rationale: "Low copper coverage can flag process and board-quality risks before release.",
    defaultSeverity: "low",
    appliesTo: ["pcb"],
    configKeys: ["rules.design.copper-balance.min-coverage-percent"],
    kicadVersions: ["9", "10", "future"],
    tags: ["copper", "design", "pcb"],
    ...RULE_CLASSIFICATIONS.manufacturabilityCapabilityThreshold,
  },
  async (context) => {
    if (!shouldRun(context, "design.copper-balance")) {
      return [];
    }
    const rawMinimum = configFor(context, "design.copper-balance")["min-coverage-percent"];
    const minimum = typeof rawMinimum === "number" ? rawMinimum : 15;
    const output = [];
    for (const project of context.projects) {
      for (const board of project.boardFiles) {
        output.push(...(await checkBoardCopperBalance(context, board, minimum)));
      }
    }
    return output;
  },
);

async function checkBoardCopperBalance(context: RuleContext, board: string, minimum: number) {
  const output = [];
  const parsed = await parsePcb(path.resolve(context.root, board));
  if (!parsed.boardArea || parsed.boardArea <= 0) {
    return nothingToCheck(context, "The area of the board outline could not be measured");
  }
  const layers = parsed.copperLayers.length > 0 ? parsed.copperLayers : [...parsed.copperAreas.keys()];
  for (const layer of layers) {
    const area = parsed.copperAreas.get(layer) ?? 0;
    // Copper drawn past the outline, such as an edge finger, cannot make a layer more than full.
    const coveragePercent = Math.min(100, (area / parsed.boardArea) * 100);
    if (coveragePercent < minimum) {
      output.push(
        finding(context, {
          ruleId: "design.copper-balance",
          severity: configuredSeverity(context, "design.copper-balance", "low"),
          message: `${layer} copper coverage is ${coveragePercent.toFixed(1)}%, below ${minimum}%.`,
          path: board,
          kind: "pcb",
          details: { layer, coveragePercent, minimum },
        }),
      );
    }
  }
  return output;
}
