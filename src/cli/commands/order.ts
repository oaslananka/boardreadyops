import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { discoverProjects } from "../../core/discovery.js";
import type { FailOn, Finding } from "../../core/findings.js";
import { shouldFail } from "../../core/findings.js";
import { canonicalRoot, runPipeline } from "../../core/pipeline.js";
import { resolveLocale, t } from "../../i18n/t.js";
import { detectKicadCli } from "../../kicad/cli.js";
import { parsePcb } from "../../kicad/pcb.js";
import { parseSchematic } from "../../kicad/schematic.js";
import { parseKicadMajor } from "../../kicad/version.js";
import { type OrderPackageContext, runOrderPackage } from "../../release/order-package.js";
import type { OrderBoardFacts } from "../../release/order-package-board.js";
import { requiredOrderGerberLayers } from "../../release/order-package-board.js";
import { type OrderProfile, orderProfile } from "../../release/order-package-profiles.js";
import { runProcess } from "../../util/process.js";
import { type CommonCliOptions, loadConfigOrReportErrors, pipelineInputFromCli } from "./run.js";

type Streams = { stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream };

export interface OrderOptions extends CommonCliOptions {
  for?: string;
  out?: string;
  dryRun?: boolean;
}

const ORDER_PROFILE_IDS = ["jlcpcb", "pcbway", "generic"];

interface OrderStatsJson {
  board?: {
    width?: string | null;
    height?: string | null;
    board_thickness?: string | null;
  };
  components?: {
    tht?: { total?: number };
    smd?: { total?: number };
    unspecified?: { total?: number };
  };
  drill_holes?: Array<{
    count?: number;
    plated?: boolean;
    start_layer?: string;
    stop_layer?: string;
  }>;
}

export async function orderCommand(
  pathInput: string | undefined,
  options: OrderOptions,
  streams: Streams,
): Promise<number> {
  const locale = resolveLocale();
  const root = await canonicalRoot(path.resolve(path.normalize(pathInput ?? ".")));
  if (!(await loadConfigOrReportErrors(root, options.config, streams, locale))) {
    return 2;
  }
  if (options.for === undefined || options.for.trim() === "") {
    streams.stderr.write(`Missing --for. Choose from: ${ORDER_PROFILE_IDS.join(", ")}\n`);
    return 2;
  }
  const profile: OrderProfile | undefined = orderProfile(options.for);
  if (!profile) {
    streams.stderr.write(`Unknown vendor profile: ${options.for}. Choose from: ${ORDER_PROFILE_IDS.join(", ")}\n`);
    return 2;
  }
  const projects = await discoverProjects(root, options.project);
  if (options.project === undefined && projects.length > 1) {
    streams.stderr.write(
      `Multiple projects found without --project. List: ${projects.map((project) => path.relative(root, project.projectFile)).join(", ")}\n`,
    );
    return 2;
  }
  const project = projects[0];
  if (!project) {
    streams.stderr.write(`No KiCad project found in ${root}.\n`);
    return 2;
  }
  const boardFile = project.boardFiles[0] ? path.resolve(root, project.boardFiles[0]) : undefined;
  if (!boardFile) {
    streams.stderr.write(`No .kicad_pcb board file found in ${root}.\n`);
    return 2;
  }
  if (options.out !== undefined) {
    const target = path.resolve(options.out);
    if (!target.endsWith(".zip")) {
      streams.stderr.write(`--out must be a ZIP file path (ending in .zip).\n`);
      return 2;
    }
    const stat = await statOptional(target);
    if (stat?.isDirectory()) {
      streams.stderr.write(`--out must not be an existing folder: ${target}\n`);
      return 2;
    }
  }
  const cli = await detectKicadCli(options.kicadCli);
  if (!cli.found || !cli.path) {
    streams.stderr.write(`${t("cli.error.environment.kicadMissing", {}, locale)}\n`);
    return 3;
  }
  if (!kicadCliHasStatsSupport(cli.version)) {
    streams.stderr.write("order requires KiCad 9 or newer (pcb export stats is required).\n");
    return 3;
  }
  const schematicFile = project.schematicFiles[0] ? path.resolve(root, project.schematicFiles[0]) : undefined;
  const facts = await collectOrderBoardFacts(cli.path, boardFile);
  const partNumbers = await collectPartNumbers(schematicFile);
  const pipelineResult = await runPipeline(pipelineInputFromCli(root, options, false));
  if (pipelineResult.summary.failed) {
    printBlockingFindings(pipelineResult.findings, options.failOn ?? "high", streams.stderr);
    return 1;
  }
  const context: OrderPackageContext = {
    root,
    profile,
    boardFile,
    facts,
    partNumbers,
    cliPath: cli.path,
    streams,
  };
  if (schematicFile) {
    context.schematicFile = schematicFile;
  }
  if (options.variant !== undefined) {
    context.variant = options.variant;
  }
  if (options.out !== undefined) {
    context.out = options.out;
  }
  if (options.dryRun) {
    context.dryRun = true;
  }
  return await runOrderPackage(context);
}

async function statOptional(target: string): Promise<{ isDirectory(): boolean } | undefined> {
  try {
    return await fs.stat(target);
  } catch {
    return undefined;
  }
}

export function kicadCliHasStatsSupport(version?: string): boolean {
  if (version === undefined || version.trim() === "") {
    return true;
  }
  const major = parseKicadMajor(version);
  return major === undefined || major >= 9;
}

async function collectOrderBoardFacts(cliPath: string, boardFile: string): Promise<OrderBoardFacts> {
  try {
    const board = await parsePcb(boardFile);
    const stats = await collectOrderBoardStats(cliPath, boardFile);
    return {
      layerNames: board.layerNames,
      copperLayers: board.copperLayers,
      requiredGerberLayers: requiredOrderGerberLayers(board.layerNames),
      revision: board.revision,
      width: stats.width,
      height: stats.height,
      thickness: stats.thickness,
      componentCounts: {
        tht: stats.components.tht ?? 0,
        smd: stats.components.smd ?? 0,
        unspecified: stats.components.unspecified ?? 0,
      },
      drillHoles: (stats.drillHoles ?? []).map((hole) => ({
        count: hole.count ?? 0,
        plated: hole.plated ?? false,
        ...(hole.start_layer ? { startLayer: hole.start_layer } : {}),
        ...(hole.stop_layer ? { stopLayer: hole.stop_layer } : {}),
      })),
      footprints: board.footprints,
    };
  } catch {
    // Unreadable board or stats: report "not stated in the board file"
    // instead of guessing.
    return {
      layerNames: [],
      copperLayers: [],
      requiredGerberLayers: [],
      revision: undefined,
      width: undefined,
      height: undefined,
      thickness: undefined,
      componentCounts: { tht: 0, smd: 0, unspecified: 0 },
      drillHoles: [],
      footprints: [],
    };
  }
}

async function collectOrderBoardStats(
  cliPath: string,
  boardFile: string,
): Promise<{
  width?: string | undefined;
  height?: string | undefined;
  thickness?: string | undefined;
  components: { tht: number; smd: number; unspecified: number };
  drillHoles: Array<{ count?: number; plated?: boolean; start_layer?: string; stop_layer?: string }>;
}> {
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "boardreadyops-order-stats-"));
  try {
    const statsPath = path.join(workDir, "order-board-stats.json");
    const result = await runProcess(cliPath, [
      "pcb",
      "export",
      "stats",
      "--format",
      "json",
      "--units",
      "mm",
      "--output",
      statsPath,
      boardFile,
    ]);
    if (result.code !== 0) {
      throw new Error(
        `kicad-cli pcb export stats failed: ${[result.stdout, result.stderr]
          .map((text) => text.trim())
          .filter(Boolean)
          .join(" ")}`,
      );
    }
    const json = JSON.parse(await fs.readFile(statsPath, "utf8")) as OrderStatsJson;
    const components = json.components ?? {};
    return {
      width: json.board?.width ?? undefined,
      height: json.board?.height ?? undefined,
      thickness: json.board?.board_thickness ?? undefined,
      components: {
        tht: components.tht?.total ?? 0,
        smd: components.smd?.total ?? 0,
        unspecified: components.unspecified?.total ?? 0,
      },
      drillHoles: json.drill_holes ?? [],
    };
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function collectPartNumbers(schematicFile?: string): Promise<Map<string, string>> {
  const partNumbers = new Map<string, string>();
  if (!schematicFile) {
    return partNumbers;
  }
  const schematic = await parseSchematic(schematicFile);
  for (const component of schematic.components) {
    if (component.reference && component.mpn) {
      partNumbers.set(component.reference, component.mpn);
    }
  }
  return partNumbers;
}

function printBlockingFindings(findings: Finding[], failOn: FailOn, stream: NodeJS.WritableStream): void {
  for (const finding of findings) {
    if (!shouldFail([finding], failOn)) {
      continue;
    }
    stream.write(`Blocking finding: ${finding.ruleId}: ${finding.message} (${finding.resource.path})\n`);
  }
}
