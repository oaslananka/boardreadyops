import path from "node:path";
import { loadBom } from "../../bom/loader.js";
import type { BomRow } from "../../bom/types.js";
import type { RuleContext } from "../../core/context.js";
import { parsePcb } from "../../kicad/pcb.js";
import { mapLimit } from "../../util/async.js";
import { resolveProjectBomPaths } from "./project-files.js";
import { loadProjectSchematicRows } from "./schematic-rows.js";

export async function loadBomContext(
  context: RuleContext,
  includeSchematicWithBom = false,
): Promise<{
  bomRows: BomRow[];
  schematicRows: BomRow[];
  pcbFootprints: Map<string, { footprint: string; dnp: boolean }>;
}> {
  const bomPath = await resolveBomPath(context);
  const bomRows = bomPath ? await loadBom(bomPath) : [];
  const schematicRows: BomRow[] = [];
  const pcbFootprints = new Map<string, { footprint: string; dnp: boolean }>();
  await mapLimit(context.projects, 1, async (project) => {
    if (includeSchematicWithBom || bomRows.length === 0) {
      for (const row of await loadProjectSchematicRows(context.root, project)) schematicRows.push(row);
    }
    for (const board of project.boardFiles) {
      const parsed = await parsePcb(path.resolve(context.root, board));
      for (const footprint of parsed.footprints) {
        pcbFootprints.set(footprint.reference, { footprint: footprint.footprint, dnp: footprint.dnp });
      }
    }
  });
  return { bomRows, schematicRows, pcbFootprints };
}

async function resolveBomPath(context: RuleContext): Promise<string | undefined> {
  const paths = await resolveProjectBomPaths(context.root, context.projects, context.options, context.config);
  return paths[0];
}
