import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { createTempDirectory, readBinaryFileLimited, removeFile, removePath } from "../util/fs.js";
import {
  createKicadCliRunner,
  type GenerateRecipe,
  type GenerateResult,
  type GenerateStepOptions,
  runGenerate,
} from "./generate.js";
import type { OrderBoardFacts } from "./order-package-board.js";
import {
  checkBomReferences,
  checkDrillHoles,
  checkGerberFiles,
  checkPlacementReferences,
  isPlatedDrillFile,
} from "./order-package-compare.js";
import {
  bomExportOptions,
  type OrderBomPart,
  readBomParts,
  readPlacementRows,
  writeVendorBom,
  writeVendorPlacement,
} from "./order-package-files.js";
import { type GerberJobFile, gerberPurpose } from "./order-package-layers.js";
import type { OrderProfile } from "./order-package-profiles.js";
import { buildOrderZip, type OrderFile, withFixedDates } from "./order-package-zip.js";

export interface OrderPackageContext {
  profile: OrderProfile;
  boardFile: string;
  schematicFile: string;
  facts: OrderBoardFacts;
  cliPath: string;
  variant?: string | undefined;
  /** ZIP file to write. */
  target: string;
  dryRun?: boolean | undefined;
  streams: { stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream };
}

interface OrderExports {
  gerbers: OrderFile[];
  job: GerberJobFile[];
  drills: OrderFile[];
  parts: OrderBomPart[];
  placement: Record<string, string>[];
}

const RECIPE: GenerateRecipe = {
  schemaVersion: 1,
  steps: [{ kind: "gerbers" }, { kind: "drill" }, { kind: "bom" }, { kind: "positions" }],
};

const MAX_EXPORT_BYTES = 256 * 1024 * 1024;

function stepOptions({ facts, profile }: OrderPackageContext): GenerateStepOptions {
  return {
    gerbers: ["--layers", facts.requiredGerberLayers.join(",")],
    drill: ["--excellon-separate-th"],
    bom: bomExportOptions(profile.partNumberFields),
    positions: ["--exclude-dnp"],
  };
}

async function readExport(outputDir: string, name: string): Promise<OrderFile> {
  const read = await readBinaryFileLimited(path.join(outputDir, name), MAX_EXPORT_BYTES);
  if (read.status !== "ok") {
    throw new Error(`The exported file ${name} is missing or too large.`);
  }
  return { name: path.posix.basename(name), data: read.value };
}

function readJob(file: OrderFile | undefined): GerberJobFile[] {
  if (!file) {
    return [];
  }
  const job = JSON.parse(file.data.toString("utf8")) as {
    FilesAttributes?: Array<{ Path?: string; FileFunction?: string }>;
  };
  return (job.FilesAttributes ?? []).map((entry) => ({
    path: entry.Path ?? "",
    fileFunction: entry.FileFunction ?? "",
  }));
}

async function readExports(generated: GenerateResult): Promise<OrderExports> {
  const readKind = (kind: GenerateResult["artifacts"][number]["kind"]) =>
    Promise.all(
      generated.artifacts
        .filter((artifact) => artifact.kind === kind)
        .map((artifact) => readExport(generated.outputDir, artifact.path)),
    );
  const [gerbers, drills, bom, placement] = await Promise.all([
    readKind("gerber"),
    readKind("drill"),
    readKind("bom"),
    readKind("cpl"),
  ]);
  const isJob = (file: OrderFile) => file.name.endsWith(".gbrjob");
  const text = (files: OrderFile[]) => files.map((file) => file.data.toString("utf8")).join("");
  return {
    gerbers: gerbers.filter((file) => !isJob(file)),
    job: readJob(gerbers.find(isJob)),
    drills,
    parts: readBomParts(text(bom)),
    placement: readPlacementRows(text(placement)),
  };
}

function compareWithBoard(facts: OrderBoardFacts, { gerbers, job, drills, parts, placement }: OrderExports): string[] {
  return [
    ...checkGerberFiles(
      facts,
      gerbers.map((file) => file.name),
      job,
    ),
    ...checkDrillHoles(facts, new Map(drills.map((file) => [file.name, file.data.toString("latin1")]))),
    ...checkPlacementReferences(
      facts,
      placement.map((row) => row.Ref ?? ""),
    ),
    ...checkBomReferences(
      facts,
      parts.filter((part) => part.onBoard).map((part) => part.reference),
    ),
  ];
}

function lines(entries: readonly string[]): string {
  return entries.map((entry) => `${entry}\n`).join("");
}

/** "160.0200 mm" becomes "160.02 mm". */
function shortLength(value: string | undefined): string {
  const [number = "", unit = ""] = (value ?? "").split(" ");
  return number === "" || Number.isNaN(Number(number))
    ? "not stated in the board file"
    : `${Number(number)} ${unit}`.trim();
}

function partNumberLine(profile: OrderProfile, parts: readonly OrderBomPart[]): string[] {
  if (profile.partNumberFields.length === 0) {
    return [];
  }
  const missing = parts.filter((part) => part.partNumber === "").length;
  return [`Parts without a part number: ${missing} of ${parts.length}`];
}

function headingLine({ headings, name }: OrderProfile): string[] {
  if (headings) {
    return [`Column headings read on ${headings.source} (${headings.checkedAt}).`];
  }
  return name === "PCBWay" ? ["PCBWay lists the data it needs but names no exact column headings."] : [];
}

function orderText(context: OrderPackageContext, exports: OrderExports): string {
  const { facts, profile } = context;
  const purposes = new Map(exports.job.map((entry) => [entry.path, gerberPurpose(entry.fileFunction)]));
  const onSide = (side: string) => exports.placement.filter((row) => row.Side === side).length;
  const lines = [
    `Board: ${path.basename(context.boardFile)}`,
    `Revision: ${facts.revision ?? "not stated in the board file"}`,
    `Size: ${shortLength(facts.width)} x ${shortLength(facts.height)}`,
    `Thickness: ${shortLength(facts.thickness)}`,
    `Copper layers: ${facts.requiredGerberLayers.filter((layer) => layer.endsWith(".Cu")).length}`,
    `Placed parts: ${onSide("top")} top, ${onSide("bottom")} bottom`,
    ...partNumberLine(profile, exports.parts),
    `Manufacturer: ${profile.name}`,
    "",
    "Files:",
    ...exports.gerbers.map((file) => `- ${file.name}: ${purposes.get(file.name) ?? "Gerber file"}`),
    ...exports.drills.map((file) => `- ${file.name}: ${isPlatedDrillFile(file.name) ? "plated" : "non-plated"} holes`),
    "- bom.csv: parts list",
    "- positions.csv: placement of the parts, in mm",
    "",
    "Before you order:",
    "- Choose surface finish, colour and quantity on the website of the manufacturer.",
    "- Check the placement preview there; the rotation of a part can differ.",
    ...headingLine(profile).map((line) => `- ${line}`),
  ];
  return `${lines.join("\n")}\n`;
}

function packageFiles(context: OrderPackageContext, exports: OrderExports): OrderFile[] {
  const text = (name: string, content: string): OrderFile => ({ name, data: Buffer.from(content, "utf8") });
  return [
    text("ORDER.txt", orderText(context, exports)),
    ...[...exports.gerbers, ...exports.drills].map(withFixedDates),
    text("bom.csv", writeVendorBom(context.profile, exports.parts)),
    text("positions.csv", writeVendorPlacement(context.profile, exports.placement)),
  ];
}

/** Writes next to the target first, so a failure never damages an earlier package. */
async function writePackage(target: string, content: Buffer): Promise<void> {
  const temporary = `${target}.${randomUUID()}.tmp`;
  try {
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(temporary, content);
    await fs.rename(temporary, target);
  } catch (error) {
    await removeFile(temporary);
    throw error;
  }
}

async function exportAndPack(context: OrderPackageContext, workDir: string): Promise<number> {
  const { stdout, stderr } = context.streams;
  const generated = await runGenerate(RECIPE, {
    outputDir: workDir,
    boardFile: context.boardFile,
    schematicFile: context.schematicFile,
    variant: context.variant,
    runner: createKicadCliRunner(context.cliPath),
    stepOptions: stepOptions(context),
  });
  const failed = generated.steps.filter((step) => step.status !== "generated");
  if (failed.length > 0) {
    stderr.write(failed.map((step) => `Export failed: ${step.kind}: ${step.error ?? step.reason ?? ""}\n`).join(""));
    return 1;
  }
  const exports = await readExports(generated);
  const differences = compareWithBoard(context.facts, exports);
  if (differences.length > 0) {
    stderr.write(differences.map((difference) => `Order package check failed: ${difference}\n`).join(""));
    return 1;
  }
  const files = packageFiles(context, exports);
  if (context.dryRun) {
    stdout.write(lines([...files.map((file) => `Would include: ${file.name}`), `Would write: ${context.target}`]));
    return 0;
  }
  await writePackage(context.target, buildOrderZip(files));
  stdout.write(lines([...files.map((file) => `Included: ${file.name}`), `Order package: ${context.target}`]));
  return 0;
}

/** Exports the board with KiCad, compares the result with the board and writes the ZIP only when both agree. */
export async function runOrderPackage(context: OrderPackageContext): Promise<number> {
  const workDir = await createTempDirectory("boardreadyops-order-");
  try {
    return await exportAndPack(context, workDir);
  } finally {
    await removePath(workDir);
  }
}
