import path from "node:path";
import { parsePcb } from "../../kicad/pcb.js";
import { type OrderBoardFacts, requiredOrderGerberLayers } from "../../release/order-package-board.js";
import { withCleanup } from "../../util/cleanup.js";
import { createTempDirectory, readTextFile, removePath } from "../../util/fs.js";
import { runProcess } from "../../util/process.js";

interface OrderStatsJson {
  board?: { width?: string | null; height?: string | null; board_thickness?: string | null };
  drill_holes?: Array<{ count?: number; plated?: boolean }>;
}

function countHoles(stats: OrderStatsJson, plated: boolean): number {
  return (stats.drill_holes ?? [])
    .filter((hole) => (hole.plated ?? false) === plated)
    .reduce((sum, hole) => sum + (hole.count ?? 0), 0);
}

async function readBoardStats(cliPath: string, boardFile: string): Promise<OrderStatsJson> {
  const workDir = await createTempDirectory("boardreadyops-order-stats-");
  const statsFile = path.join(workDir, "stats.json");
  return withCleanup(
    () => exportBoardStats(cliPath, boardFile, statsFile),
    () => removePath(workDir),
  );
}

async function exportBoardStats(cliPath: string, boardFile: string, statsFile: string): Promise<OrderStatsJson> {
  const args = ["pcb", "export", "stats", "--format", "json", "--units", "mm", "--output", statsFile, boardFile];
  const result = await runProcess(cliPath, args, { timeoutMs: 180_000 });
  if (result.code !== 0) {
    const output = `${result.stdout} ${result.stderr}`.trim();
    throw new Error(`kicad-cli pcb export stats failed: ${output}`);
  }
  return JSON.parse(await readTextFile(statsFile)) as OrderStatsJson;
}

/** Reads what the order package must contain from the board file and from KiCad's board statistics. */
export async function collectOrderBoardFacts(cliPath: string, boardFile: string): Promise<OrderBoardFacts> {
  const board = await parsePcb(boardFile);
  const stats = await readBoardStats(cliPath, boardFile);
  return {
    requiredGerberLayers: requiredOrderGerberLayers(board.layerNames),
    revision: board.revision,
    width: stats.board?.width ?? undefined,
    height: stats.board?.height ?? undefined,
    thickness: stats.board?.board_thickness ?? undefined,
    holes: { plated: countHoles(stats, true), nonPlated: countHoles(stats, false) },
    footprints: board.footprints,
  };
}
