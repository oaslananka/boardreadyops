import type { Dirent } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createKicadCliRunner, type GenerateRecipe, type GenerateResult, runGenerate } from "./generate.js";
import type { OrderBoardFacts } from "./order-package-board.js";
import {
  checkBomReferences,
  checkDrillHoleCounts,
  checkMissingGerberFiles,
  checkPositionReferences,
  collectBomReferences,
  collectPositionReferences,
  type OrderPackageCheckFailure,
  parseCsv,
} from "./order-package-compare.js";
import { rewriteBomCsv, rewritePositionCsv } from "./order-package-files.js";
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

function buildOrderRecipe(facts: OrderBoardFacts): GenerateRecipe {
  return {
    schemaVersion: 1,
    steps: [
      {
        kind: "gerbers",
        output: "gerbers",
        options: ["--layers", facts.requiredGerberLayers.join(",")],
      },
      {
        kind: "drill",
        output: "drill",
        options: ["--excellon-separate-th"],
      },
      {
        kind: "bom",
        output: "assembly/bom.csv",
        options: [
          "--fields",
          "Refs,Value,Footprint,Qty",
          "--labels",
          "Refs,Value,Footprint,Qty",
          "--group-by",
          "Value,Footprint",
          "--exclude-dnp",
        ],
      },
      {
        kind: "positions",
        output: "assembly/positions.csv",
        options: ["--exclude-dnp"],
      },
    ],
  };
}

async function walkFiles(directory: string): Promise<string[]> {
  const output: string[] = [];
  let entries: Dirent<string>[] | undefined;
  try {
    const dirEntries = await fs.readdir(directory, { withFileTypes: true });
    entries = dirEntries;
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

async function readGeneratedFiles(result: GenerateResult, outputDir: string): Promise<OrderGeneratedFiles> {
  const files: OrderGeneratedFiles = { gerbers: [], drills: [] };
  for (const step of result.steps) {
    if (step.status !== "generated") {
      continue;
    }
    if (step.kind === "gerbers" || step.kind === "drill") {
      const directory = path.join(outputDir, step.output ?? "");
      for (const file of await walkFiles(directory)) {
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

function boardBaseName(boardFile: string): string {
  return path.basename(boardFile).replace(/\.[^.]+$/, "");
}

function formatCheckFailures(failures: OrderPackageCheckFailure[]): OrderPackageCheckFailure[] {
  const unique = new Map<string, OrderPackageCheckFailure>();
  for (const failure of failures) {
    const message = `${failure.name}: ${failure.message}`;
    unique.set(message, failure);
  }
  return [...unique.values()];
}

function bomTextOf(file: OrderGeneratedFile | undefined): string {
  return file ? file.data.toString("utf8") : "";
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
  const { facts, profile } = context;
  const recipe = buildOrderRecipe(facts);
  const generateOutputDir = path.join(workDir, "generate");
  const generated = await runGenerate(recipe, {
    outputDir: generateOutputDir,
    boardFile: context.boardFile,
    schematicFile: context.schematicFile,
    variant: context.variant,
    runner: createKicadCliRunner(context.cliPath),
    projectName: boardBaseName(context.boardFile),
    gitRoot: context.root,
  });
  if (generated.failures > 0) {
    context.streams.stderr.write(`Order package generation failed for ${generated.failures} step(s)\n`);
    return 1;
  }
  const generatedFiles = await readGeneratedFiles(generated, generateOutputDir);

  const failures: OrderPackageCheckFailure[] = [];
  failures.push(
    ...checkMissingGerberFiles(
      facts,
      generatedFiles.gerbers.map((file) => file.name),
      boardBaseName(context.boardFile),
    ),
  );
  const drillFileMap = new Map(generatedFiles.drills.map((file) => [file.name, file.data.toString("utf8")]));
  failures.push(...checkDrillHoleCounts(facts, drillFileMap));
  const bomText = bomTextOf(generatedFiles.bom);
  const positionText = bomTextOf(generatedFiles.position);
  const bomReferences = collectBomReferences(parseCsv(bomText));
  const positionReferences = collectPositionReferences(parseCsv(positionText));
  failures.push(...checkPositionReferences(facts, positionReferences));
  failures.push(...checkBomReferences(facts, bomReferences));
  const uniqueFailures = formatCheckFailures(failures);
  if (uniqueFailures.length > 0) {
    for (const failure of uniqueFailures) {
      context.streams.stderr.write(`Order package check failed: ${failure.message}\n`);
    }
    return 1;
  }

  const bomOutput = bomText ? rewriteBomCsv(profile, bomText, context.partNumbers) : undefined;
  const positionOutput = positionText ? rewritePositionCsv(profile, positionText) : undefined;
  const orderText = buildOrderText(context, profile, generatedFiles);

  const zipEntries: Array<{ name: string; data: Buffer }> = [];
  for (const file of generatedFiles.gerbers) {
    zipEntries.push({ name: file.name, data: normalizeOrderFileData(file.data) });
  }
  for (const file of generatedFiles.drills) {
    zipEntries.push({ name: file.name, data: normalizeOrderFileData(file.data) });
  }
  if (bomOutput) {
    zipEntries.push({
      name: path.basename(generatedFiles.bom?.name ?? "bom.csv"),
      data: Buffer.from(bomOutput, "utf8"),
    });
  }
  if (positionOutput) {
    zipEntries.push({
      name: path.basename(generatedFiles.position?.name ?? "positions.csv"),
      data: Buffer.from(positionOutput, "utf8"),
    });
  }
  const entries = collectOrderZipEntries(zipEntries, orderText);
  const zipBuffer = buildOrderZipBuffer(entries);

  const target = resolveOrderTarget(context);
  if (context.dryRun) {
    for (const entry of entries) {
      context.streams.stdout.write(`Would include: ${entry.name}\n`);
    }
    context.streams.stdout.write(`Target: ${target}\n`);
    return 0;
  }
  await writeOrderZip(target, zipBuffer);
  for (const entry of entries) {
    context.streams.stdout.write(`Order package file: ${entry.name}\n`);
  }
  context.streams.stdout.write(`Order package written to ${target}\n`);
  return 0;
}

function resolveOrderTarget(context: OrderPackageContext): string {
  if (context.out !== undefined) {
    return path.resolve(context.out);
  }
  return path.join(context.root, "build", `${boardBaseName(context.boardFile)}-${context.profile.id}.zip`);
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

function isFittedFootprint(footprint: OrderBoardFacts["footprints"][number]): boolean {
  return !footprint.dnp && !footprint.boardOnly && !footprint.excludeFromPosFiles && !footprint.excludeFromBom;
}

function buildOrderText(
  context: OrderPackageContext,
  profile: OrderProfile,
  generatedFiles: OrderGeneratedFiles,
): string {
  const facts = context.facts;
  const lines: string[] = [];
  lines.push(`Board: ${path.basename(context.boardFile)}`);
  lines.push(
    `Size: ${facts.width ?? "not stated in the board file"} x ${facts.height ?? "not stated in the board file"}`,
  );
  lines.push(`Copper layers: ${facts.copperLayers.join(", ")}`);
  lines.push(`Thickness: ${facts.thickness ?? "not stated in the board file"}`);
  lines.push(`Parts per side: top ${countParts(facts, "top")}, bottom ${countParts(facts, "bottom")}`);
  lines.push(`Revision: ${facts.revision ?? "not stated in the board file"}`);
  lines.push(`Manufacturer: ${profile.name} (${profile.id})`);
  lines.push(``);
  lines.push(`Files:`);
  for (const file of generatedFiles.gerbers) {
    lines.push(`- ${file.name} — Gerber file`);
  }
  for (const file of generatedFiles.drills) {
    lines.push(`- ${file.name} — Drill file`);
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
  lines.push(`Note: Check the placement preview, rotations can differ.`);
  return `${lines.join("\n")}\n`;
}

function countParts(facts: OrderBoardFacts, side: "top" | "bottom"): number {
  let count = 0;
  for (const footprint of facts.footprints) {
    if (!isFittedFootprint(footprint)) {
      continue;
    }
    if (side === "top" && footprint.layers.includes("F.Cu")) count += 1;
    if (side === "bottom" && footprint.layers.includes("B.Cu")) count += 1;
  }
  return count;
}
