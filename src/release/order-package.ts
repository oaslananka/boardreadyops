import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createKicadCliRunner, type GenerateRecipe, runGenerate } from "./generate.js";
import type { OrderBoardFacts } from "./order-package-board.js";
import {
  checkBomReferences,
  checkDrillHoleCounts,
  checkMissingGerberFiles,
  checkPositionReferences,
  collectBomReferences,
  collectPositionReferences,
} from "./order-package-compare.js";
import { parseCsv, rewriteBomCsv, rewritePositionCsv } from "./order-package-files.js";
import type { OrderProfile } from "./order-package-profiles.js";
import { buildOrderZipBuffer, collectOrderZipEntries, normalizeOrderFileData } from "./order-package-zip.js";

export interface OrderPackageContext {
  root: string;
  profile: OrderProfile;
  boardFile: string;
  facts: OrderBoardFacts;
  partNumbers: Map<string, string>;
  schematicFile?: string;
  cliPath: string;
  variant?: string;
  out?: string;
  dryRun?: boolean;
  streams: { stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream };
}

export interface OrderGeneratedFile {
  name: string;
  data: Buffer;
}

export interface OrderGeneratedFiles {
  gerbers: OrderGeneratedFile[];
  drills: OrderGeneratedFile[];
  bom?: OrderGeneratedFile;
  position?: OrderGeneratedFile;
}

function boardBaseName(boardFile: string): string {
  return path.basename(boardFile).replace(/\.[^.]+$/, "");
}

function buildOrderRecipe(): GenerateRecipe {
  return {
    schemaVersion: 1,
    steps: [
      { kind: "gerbers", output: "gerbers" },
      { kind: "drill", output: "drill" },
      { kind: "bom", output: "assembly/bom.csv" },
      { kind: "positions", output: "assembly/positions.csv" },
    ],
  };
}

function buildOrderStepOptions(facts: OrderBoardFacts): Record<string, string[]> {
  return {
    gerbers: ["--layers", facts.requiredGerberLayers.join(",")],
    drill: ["--excellon-separate-th"],
    bom: [
      "--fields",
      "Reference,Value,Footprint," + "$" + "{QUANTITY}",
      "--labels",
      "Refs,Value,Footprint,Qty",
      "--group-by",
      "Value,Footprint",
      "--ref-range-delimiter",
      "",
      "--exclude-dnp",
    ],
    positions: ["--exclude-dnp"],
  };
}

async function walkFiles(directory: string): Promise<string[]> {
  const output: string[] = [];
  let entries: import("node:fs").Dirent[] | undefined;
  try {
    entries = await fs.readdir(directory, { withFileTypes: true });
  } catch {
    return output;
  }
  if (!entries) {
    return output;
  }
  for (const entry of entries) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      output.push(...(await walkFiles(target)));
    } else if (entry.isFile()) {
      output.push(target);
    }
  }
  return output;
}

async function readGeneratedFiles(
  result: Awaited<ReturnType<typeof runGenerate>>,
  outputDir: string,
): Promise<OrderGeneratedFiles> {
  const files: OrderGeneratedFiles = { gerbers: [], drills: [] };
  for (const step of result.steps) {
    if (step.status !== "generated") {
      continue;
    }
    if (step.kind === "gerbers" || step.kind === "drill") {
      const directory = path.join(outputDir, step.output ?? "");
      for (const file of await walkFiles(directory)) {
        if (file.toLowerCase().endsWith(".gbrjob")) {
          continue;
        }
        const entry: OrderGeneratedFile = { name: path.basename(file), data: await fs.readFile(file) };
        if (step.kind === "gerbers") {
          files.gerbers.push(entry);
        } else {
          files.drills.push(entry);
        }
      }
    } else if (step.kind === "bom" || step.kind === "positions") {
      const artifact = result.artifacts.find((entry) => entry.path === (step.output ?? ""));
      if (artifact) {
        const entry: OrderGeneratedFile = {
          name: path.basename(artifact.path),
          data: await fs.readFile(path.join(outputDir, artifact.path)),
        };
        if (step.kind === "bom") {
          files.bom = entry;
        } else {
          files.position = entry;
        }
      }
    }
  }
  return files;
}

interface GerberJobFile {
  path: string;
  fileFunction: string;
}

async function readGerberJob(gerberDir: string): Promise<GerberJobFile[]> {
  const jobFiles = await walkFiles(gerberDir);
  const gbrjob = jobFiles.find((file) => file.toLowerCase().endsWith(".gbrjob"));
  if (!gbrjob) {
    return [];
  }
  try {
    const text = await fs.readFile(gbrjob, "utf8");
    const json = JSON.parse(text) as { FilesAttributes?: Array<{ Path?: string; FileFunction?: string }> };
    const attributes = json.FilesAttributes ?? [];
    return attributes
      .filter((entry): entry is { Path: string; FileFunction?: string } => typeof entry.Path === "string")
      .map((entry) => ({ path: entry.Path, fileFunction: entry.FileFunction ?? "" }));
  } catch {
    return [];
  }
}

function gerberPurpose(fileFunction: string): string {
  const lower = fileFunction.toLowerCase();
  if (lower.includes("copper")) {
    return lower.includes("top") ? "top copper" : "bottom copper";
  }
  if (lower.includes("soldermask") || lower.includes("mask")) {
    return lower.includes("top") ? "top solder mask" : "bottom solder mask";
  }
  if (lower.includes("legend") || lower.includes("silk")) {
    return lower.includes("top") ? "top silkscreen" : "bottom silkscreen";
  }
  if (lower.includes("solderpaste") || lower.includes("paste")) {
    return lower.includes("top") ? "top solder paste" : "bottom solder paste";
  }
  if (lower.includes("profile") || lower.includes("edge")) {
    return "board outline";
  }
  return "Gerber file";
}

export async function runOrderPackage(context: OrderPackageContext): Promise<number> {
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "boardreadyops-order-"));
  try {
    return await buildOrderPackage(context, workDir);
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function buildOrderPackage(context: OrderPackageContext, workDir: string): Promise<number> {
  const { boardFile, schematicFile, partNumbers, cliPath, root, dryRun, out } = context;
  const boardBase = boardBaseName(boardFile);
  const generateOutputDir = path.join(workDir, "generate");

  // Remember whether a .kicad_prl editor file already sat next to the board so
  // kicad-cli is not allowed to leave one behind.
  const prlFile = path.join(path.dirname(boardFile), `${boardBase}.kicad_prl`);
  let prlExisted = false;
  try {
    prlExisted = (await fs.stat(prlFile)).isFile();
  } catch {
    prlExisted = false;
  }

  const recipe = buildOrderRecipe();
  try {
    return await runBuildOrderPackage(
      context,
      boardBase,
      boardFile,
      schematicFile,
      partNumbers,
      cliPath,
      root,
      generateOutputDir,
      recipe,
      dryRun,
      out,
    );
  } finally {
    if (!prlExisted) {
      await fs.rm(prlFile, { force: true }).catch(() => undefined);
    }
  }
}

async function runBuildOrderPackage(
  context: OrderPackageContext,
  boardBase: string,
  boardFile: string,
  schematicFile: string | undefined,
  partNumbers: Map<string, string>,
  cliPath: string,
  root: string,
  generateOutputDir: string,
  recipe: GenerateRecipe,
  dryRun: boolean | undefined,
  out: string | undefined,
): Promise<number> {
  const { facts, profile, streams, variant } = context;
  const generated = await runGenerate(recipe, {
    outputDir: generateOutputDir,
    boardFile,
    schematicFile,
    variant,
    runner: createKicadCliRunner(cliPath),
    projectName: boardBase,
    gitRoot: root,
    stepOptions: buildOrderStepOptions(facts),
  });
  if (generated.failures > 0) {
    streams.stderr.write(
      `Order package generation failed for ${generated.failures} step(s): ${generated.steps.map((s) => `${s.kind}:${s.status}`).join(",")}\n`,
    );
    return 1;
  }
  const generatedFiles = await readGeneratedFiles(generated, generateOutputDir);
  const gerberJob = await readGerberJob(path.join(generateOutputDir, "gerbers"));

  const failures: Array<{ name: string; message: string }> = [];
  failures.push(
    ...checkMissingGerberFiles(
      facts,
      generatedFiles.gerbers.map((file) => file.name),
      boardBase,
      gerberJob,
    ),
  );
  const drillFileMap = new Map(generatedFiles.drills.map((file) => [file.name, file.data.toString("utf8")]));
  failures.push(...checkDrillHoleCounts(facts, drillFileMap));
  const bomText = generatedFiles.bom ? generatedFiles.bom.data.toString("utf8") : "";
  const positionText = generatedFiles.position ? generatedFiles.position.data.toString("utf8") : "";
  const bomReferences = collectBomReferences(parseCsv(bomText));
  const positionReferences = collectPositionReferences(parseCsv(positionText));
  failures.push(...checkPositionReferences(facts, positionReferences));
  failures.push(...checkBomReferences(facts, bomReferences));
  if (failures.length > 0) {
    for (const failure of failures) {
      streams.stderr.write(`Order package check failed: ${failure.message}\n`);
    }
    return 1;
  }

  const bomOutput = rewriteBomCsv(profile, bomText, partNumbers);
  const positionOutput = rewritePositionCsv(profile, positionText);
  const orderText = buildOrderText(context, profile, generatedFiles, gerberJob);

  const zipEntries: Array<{ name: string; data: Buffer }> = [];
  for (const file of generatedFiles.gerbers) {
    zipEntries.push({ name: file.name, data: normalizeOrderFileData(file.data) });
  }
  for (const file of generatedFiles.drills) {
    zipEntries.push({ name: file.name, data: normalizeOrderFileData(file.data) });
  }
  if (generatedFiles.bom) {
    zipEntries.push({
      name: path.basename(generatedFiles.bom.name),
      data: Buffer.from(bomOutput, "utf8"),
    });
  }
  if (generatedFiles.position) {
    zipEntries.push({
      name: path.basename(generatedFiles.position.name),
      data: Buffer.from(positionOutput, "utf8"),
    });
  }
  const entries = collectOrderZipEntries(zipEntries, orderText);
  const zipBuffer = buildOrderZipBuffer(entries);

  const target = out !== undefined ? path.resolve(out) : path.join(root, "build", `${boardBase}-${profile.id}.zip`);
  if (dryRun) {
    for (const entry of entries) {
      streams.stdout.write(`Would include: ${entry.name}\n`);
    }
    streams.stdout.write(`Target: ${target}\n`);
    return 0;
  }
  await writeOrderZip(target, zipBuffer);
  for (const entry of entries) {
    streams.stdout.write(`Order package file: ${entry.name}\n`);
  }
  streams.stdout.write(`Order package written to ${target}\n`);
  return 0;
}

async function writeOrderZip(target: string, zipBuffer: Buffer): Promise<void> {
  const directory = path.dirname(target);
  await fs.mkdir(directory, { recursive: true });
  const tempTarget = `${target}.tmp-${process.pid}`;
  try {
    await fs.writeFile(tempTarget, zipBuffer);
    await fs.rename(tempTarget, target);
  } catch (error) {
    await fs.rm(tempTarget, { force: true }).catch(() => undefined);
    throw error;
  }
}

function countPartsOnLayer(facts: OrderBoardFacts, layer: "F.Cu" | "B.Cu"): number {
  let count = 0;
  for (const footprint of facts.footprints) {
    if (footprint.dnp || footprint.excludeFromPosFiles) {
      continue;
    }
    if (footprint.layers.includes(layer)) {
      count += 1;
    }
  }
  return count;
}

function buildOrderText(
  context: OrderPackageContext,
  profile: OrderProfile,
  generatedFiles: OrderGeneratedFiles,
  gerberJob: Array<{ path: string; fileFunction: string }>,
): string {
  const facts = context.facts;
  const lines: string[] = [];
  lines.push(`Board: ${path.basename(context.boardFile)}`);
  lines.push(
    `Size: ${facts.width ?? "not stated in the board file"} x ${facts.height ?? "not stated in the board file"}`,
  );
  lines.push(`Copper layers: ${facts.copperLayers.length}`);
  lines.push(`Thickness: ${facts.thickness ?? "not stated in the board file"}`);
  lines.push(`Parts per side: top ${countPartsOnLayer(facts, "F.Cu")}, bottom ${countPartsOnLayer(facts, "B.Cu")}`);
  lines.push(`Revision: ${facts.revision ?? "not stated in the board file"}`);
  lines.push(`Manufacturer: ${profile.name} (${profile.id})`);
  lines.push(``);
  lines.push(`Files:`);
  for (const file of generatedFiles.gerbers) {
    const job = gerberJob.find((entry) => entry.path === file.name);
    lines.push(`- ${file.name} — ${job ? gerberPurpose(job.fileFunction) : "Gerber file"}`);
  }
  for (const file of generatedFiles.drills) {
    lines.push(`- ${file.name} — ${/-PTH\./i.test(file.name) ? "plated holes" : "non-plated holes"}`);
  }
  if (generatedFiles.bom) {
    lines.push(`- ${generatedFiles.bom.name} — Bill of Materials`);
  }
  if (generatedFiles.position) {
    lines.push(`- ${generatedFiles.position.name} — Placement file`);
  }
  lines.push(``);
  lines.push(`Please choose on the website:`);
  lines.push(`- Choose surface finish and color on the vendor website.`);
  if (profile.source) {
    lines.push(`- Column headings checked against ${profile.source} (${profile.checkedAt}).`);
  } else {
    lines.push(`- The vendor page lists the needed fields but does not publish exact column headings.`);
  }
  lines.push(`Note: Check the placement preview, rotations can differ.`);
  return `${lines.join("\n")}\n`;
}
