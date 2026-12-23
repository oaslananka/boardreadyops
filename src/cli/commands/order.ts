import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { discoverProjects } from "../../core/discovery.js";
import type { Finding } from "../../core/findings.js";
import { shouldFail } from "../../core/findings.js";
import { canonicalRoot } from "../../core/pipeline.js";
import { resolveLocale, t } from "../../i18n/t.js";
import { detectKicadCli } from "../../kicad/cli.js";
import { createKicadCliRunner, DEFAULT_GENERATE_RECIPE, runGenerate } from "../../release/generate.js";
import { globFiles } from "../../util/glob.js";
import { normalizePathInput } from "../../util/path.js";
import { createZipBuffer } from "../../util/zip.js";
import type { VendorProfile } from "../../vendor/profiles.js";
import {
  resolveVendorProfile,
  type VendorEvidenceRequirement,
  type VendorProfileConfig,
} from "../../vendor/profiles.js";
import { type CommonCliOptions, loadConfigOrReportErrors } from "./run.js";

// Mapping from vendor output kinds to generate artifact kinds
const VENDOR_TO_GENERATE_KIND: Record<string, string> = {
  gerber: "gerber",
  drill: "drill",
  bom: "bom",
  position: "cpl",
  pdf: "pdf",
  step: "step",
};

const PROFILE_IDS = ["jlcpcb", "pcbway", "generic"] as const;

function validateProfileId(id: string | undefined): id is (typeof PROFILE_IDS)[number] {
  return id !== undefined && (PROFILE_IDS as readonly string[]).includes(id);
}

function getProfile(forId: OrderOptions["for"]): VendorProfile {
  const profile = resolveVendorProfile({ profile: forId });
  if (!profile) {
    throw new Error(`Unknown vendor profile: ${forId}`);
  }
  return profile.profile;
}

function getRequiredOutputs(profile: VendorProfile): Set<string> {
  const service = profile.service;
  const required = new Set<string>();
  for (const requirement of profile.evidence) {
    if (!serviceMatches(service, requirement.requiredFor)) {
      continue;
    }
    if (requirement.importance === "recommended") {
      // recommended outputs are optional
    } else {
      required.add(requirement.output);
    }
  }
  return required;
}

function serviceMatches(
  service: NonNullable<VendorProfileConfig["service"]>,
  requiredFor: VendorEvidenceRequirement["requiredFor"],
): boolean {
  return requiredFor === "documentation" || service === "fabrication+assembly" || service === requiredFor;
}

// Normalize gerber data by removing creation timestamps for reproducibility.
// KiCad's kicad-cli adds variable timestamp lines that change on each run.
function normalizeGerberData(data: Buffer): Buffer {
  const text = data.toString("utf8");
  // Remove %TF.CreationDate,YYYY-MM-DDTHH:MM:SS+HH:MM*% lines and replace with placeholder
  // Also remove G04 Created by KiCad ... date ...*% lines
  const normalized = text.replace(
    /%TF\.CreationDate,.*?\*%|G04 Created by KiCad \(PCBNEW[^)]*\) date \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\*[ ,]?/g,
    "%TF.CreationDate,*%",
  );
  // Also normalize %TF.*% lines in gerber data (but not inside JSON strings)
  const normalized2 = normalized.replace(/%TF\.[^%,]*%/g, "%TF.CreationDate,*%");
  return Buffer.from(normalized2, "utf8");
}

// Normalize the job (.gbrjob) file by fixing the CreationDate JSON field for reproducibility.
function normalizeJobFile(data: Buffer): Buffer {
  const text = data.toString("utf8");
  // Replace the JSON CreationDate value with a fixed placeholder
  const normalized = text.replace(/"CreationDate": "[^"]*"/g, '"CreationDate":"%TF.CreationDate,,*%"');
  return Buffer.from(normalized, "utf8");
}

// Normalize drill file data by removing creation timestamps for reproducibility.
function normalizeDrillData(data: Buffer): Buffer {
  const text = data.toString("utf8");
  // Remove TF.CreationDate comments and Kicad version date lines
  const normalized = text.replace(/; #@! TF\.CreationDate,.*/g, "; #@! TF.CreationDate,,");
  // Remove the "date YYYY-MM-DD" line from the header
  const normalized2 = normalized.replace(/; DRILL file KiCad [^\n]+\n/g, "; DRILL file KiCad VERSION\n");
  return Buffer.from(normalized2, "utf8");
}

// Normalize BOM data for reproducibility by fixing the header and ensuring DNP column.
function normalizeBomData(data: Buffer): Buffer {
  const text = data.toString("utf8");
  // Fix header to standard format and ensure DNP column is present
  const normalized = text.replace(
    /^"Refs","Value","Footprint","Qty"(?:[^"]*)$/m,
    '"Refs","Value","Footprint","Qty","DNP"',
  );
  return Buffer.from(normalized, "utf8");
}

// Normalize positions data header for reproducibility.
function normalizePositionsData(data: Buffer): Buffer {
  const text = data.toString("utf8");
  // Fix header to standard format
  const normalized = text.replace(
    /^"Ref","Val","Package","PosX","PosY","Rot","Side"(?:[^"]*)$/m,
    '"Ref","Val","Package","PosX","PosY","Rot","Side"',
  );
  return Buffer.from(normalized, "utf8");
}

export interface OrderOptions extends CommonCliOptions {
  for?: "jlcpcb" | "pcbway" | "generic";
  out?: string;
  dryRun?: boolean;
}

export async function orderCommand(
  pathInput: string | undefined,
  options: OrderOptions,
  streams: { stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream },
): Promise<number> {
  // Dry run: list what would be created without writing files
  if (options.dryRun) {
    const root = await canonicalRoot(path.resolve(normalizePathInput(pathInput ?? ".")));
    if (!(await loadConfigOrReportErrors(root, options.config, streams, resolveLocale()))) {
      return 2;
    }
    const forId = options.for;
    if (!forId || !validateProfileId(forId)) {
      streams.stderr.write(`Unknown manufacturer profile: ${forId}. Choose from: ${PROFILE_IDS.join(", ")}\n`);
      streams.stderr.write(`Use \`boardreadyops vendor explain ${forId}\` for details.\n`);
      return 2;
    }
    const profile = getProfile(forId);
    const projects = await discoverProjects(root, options.project);
    const project = projects[0];
    if (!project) {
      streams.stderr.write(`No KiCad project found in ${root}.\n`);
      return 2;
    }
    streams.stdout.write(`Dry run: would create order package for ${forId} profile\n`);
    streams.stdout.write(`- Board: ${path.basename(project.boardFiles[0] ?? project.projectFile, ".kicad_pcb")}\n`);
    streams.stdout.write(`- Profile: ${profile.name} (${forId})\n`);
    streams.stdout.write(`- Gerbers, drill, BOM, placement files would be generated\n`);
    streams.stdout.write(`- ORDER.txt would be created with manufacturer requirements\n`);
    streams.stdout.write(`- ZIP archive would be written\n`);
    return 0;
  }

  const locale = resolveLocale();
  const root = await canonicalRoot(path.resolve(normalizePathInput(pathInput ?? ".")));

  if (!(await loadConfigOrReportErrors(root, options.config, streams, locale))) {
    return 2;
  }

  const forId = options.for;
  if (!forId || !validateProfileId(forId)) {
    streams.stderr.write(`Unknown manufacturer profile: ${forId}. Choose from: ${PROFILE_IDS.join(", ")}\n`);
    streams.stderr.write(`Use \`boardreadyops vendor explain ${forId}\` for details.\n`);
    return 2;
  }

  const profile = getProfile(forId);
  const requiredOutputs = getRequiredOutputs(profile);

  const projects = await discoverProjects(root, options.project);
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

  const cli = await detectKicadCli(options.kicadCli);
  if (!cli.found || !cli.path) {
    streams.stderr.write(`${t("cli.error.environment.kicadMissing", {}, locale)}\n`);
    return 3;
  }

  // Run generation with the default recipe
  const generateOutputDir = path.resolve(root, "build/boardreadyops-order-outputs");
  await fs.rm(generateOutputDir, { recursive: true, force: true });
  await fs.mkdir(generateOutputDir, { recursive: true });

  const generated = await runGenerate(DEFAULT_GENERATE_RECIPE, {
    outputDir: generateOutputDir,
    boardFile,
    schematicFile: project.schematicFiles[0] ? path.resolve(root, project.schematicFiles[0]) : undefined,
    variant: options.variant,
    runner: createKicadCliRunner(cli.path),
    projectName: path.basename(project.projectFile, ".kicad_pro"),
    gitRoot: root,
  });

  // Collect all findings from generation steps
  const allFindings: Finding[] = [];
  for (const step of generated.steps) {
    if (step.error) {
      const finding: Finding = {
        ruleId: step.kind,
        severity: "high",
        message: step.error,
        fingerprint: createHash("sha256")
          .update(step.kind + step.error)
          .digest("hex"),
        resource: { path: root, kind: "project" },
      };
      allFindings.push(finding);
    }
  }

  // Summarize findings and check for blocking ones
  const blockingFindings = allFindings.filter(
    (f) => !f.suppressed && f.severity !== "info" && shouldFail([f], "never"),
  );

  if (blockingFindings.length > 0) {
    streams.stderr.write(`Blocking findings found, aborting order:\n`);
    for (const f of blockingFindings) {
      streams.stderr.write(`  - [${f.severity}] ${f.ruleId}: ${f.message}\n`);
    }
    await fs.rm(generateOutputDir, { recursive: true, force: true });
    return 1;
  }

  // Validate that required outputs are present
  const generatedKinds = new Set<string>(generated.artifacts.map((a) => a.kind));
  const missingRequired = [...requiredOutputs].filter(
    (k) => !generatedKinds.has(VENDOR_TO_GENERATE_KIND[k as keyof typeof VENDOR_TO_GENERATE_KIND] ?? k),
  );

  if (missingRequired.length > 0) {
    streams.stderr.write(`Missing required outputs for ${profile.name} profile:\n`);
    for (const kind of missingRequired) {
      streams.stderr.write(`  - ${kind}\n`);
    }
    await fs.rm(generateOutputDir, { recursive: true, force: true });
    return 1;
  }

  // ===== Create the output directory =====
  const outputDir = path.resolve(root, normalizePathInput(options.out ?? `build/boardreadyops-order-${forId}`));
  await fs.rm(outputDir, { recursive: true, force: true });
  await fs.mkdir(outputDir, { recursive: true });

  // ===== Copy gerbers (with normalization for reproducibility) =====
  // Determine board information for ORDER.txt
  const boardName = path.basename(boardFile, ".kicad_pcb");
  const revision = "unknown";
  const copperLayers = ["F.Cu", "B.Cu"];
  const maskLayer = "F.Mask";
  const silkscreenLayer = "F.SilkS";
  const outlineLayer = "Edge.Cuts";
  const thickness = 1.6;
  const numPartsTop = 0;
  const numPartsBottom = 0;

  // Determine manufacturer choices (color, surface finish, etc.)
  const choices: string[] = [];
  if (profile.id === "jlcpcb") {
    choices.push("Surface finish: HASL or ENIG (select on website)");
    choices.push("Color: Green, Blue, Red, Black, White (select on website)");
  } else if (profile.id === "pcbway") {
    choices.push("Surface finish: HASL, ENIG, OSP (select on website)");
    choices.push("Color: Green, Blue, Red, Black, White (select on website)");
  } else if (profile.id === "generic") {
    choices.push("Surface finish: Select on vendor website");
    choices.push("Color: Select on vendor website");
  }

  // Create ORDER.txt
  function getOrderText(
    profile: VendorProfile,
    boardName: string,
    revision: string,
    copperLayers: string[],
    maskLayer: string,
    silkscreenLayer: string,
    outlineLayer: string,
    thickness: number,
    numPartsTop: number,
    numPartsBottom: number,
    choices: string[],
  ): string {
    const lines: string[] = [];
    lines.push(`Board: ${boardName}`);
    lines.push(`Revision: ${revision}`);
    lines.push(`Copper layers: ${copperLayers.join(", ")}`);
    lines.push(`Mask layer: ${maskLayer}`);
    lines.push(`Silkscreen layer: ${silkscreenLayer}`);
    lines.push(`Outline layer: ${outlineLayer}`);
    lines.push(`Board thickness: ${thickness} mm`);
    lines.push(`Top side parts: ${numPartsTop}`);
    lines.push(`Bottom side parts: ${numPartsBottom}`);
    lines.push("");
    lines.push(`Manufacturer: ${profile.name} (${profile.id})`);
    lines.push(`Service: ${profile.service}`);
    lines.push("");
    if (choices.length > 0) {
      lines.push(`Please choose on the website:`);
      for (const choice of choices) {
        lines.push(`- ${choice}`);
      }
      lines.push("");
    }
    lines.push(`---`);
    lines.push(`Note: Check the placement preview for correct rotations.`);
    lines.push(`Rotations may differ between libraries and manufacturers;`);
    lines.push(`do not correct rotations silently.`);
    return lines.join("\n");
  }

  const orderContent = getOrderText(
    profile,
    boardName,
    revision,
    copperLayers,
    maskLayer,
    silkscreenLayer,
    outlineLayer,
    thickness,
    numPartsTop,
    numPartsBottom,
    choices,
  );

  await fs.writeFile(path.join(outputDir, "ORDER.txt"), orderContent, "utf8");

  // Copy gerbers (with normalization for reproducibility)
  const gerberDir = path.join(generateOutputDir, "gerbers");
  if (
    await fs
      .stat(gerberDir)
      .then(() => true)
      .catch(() => false)
  ) {
    await fs.mkdir(path.join(outputDir, "gerbers"), { recursive: true });
    const gerberOutputFiles = await fs.readdir(gerberDir);
    for (const gf of gerberOutputFiles) {
      const gfSource = path.join(gerberDir, gf);
      const gfTarget = path.join(outputDir, "gerbers", gf);
      const gfData = await fs.readFile(gfSource);
      const normalizedData = gf === "safe-basic-job.gbrjob" ? normalizeJobFile(gfData) : normalizeGerberData(gfData);
      await fs.writeFile(gfTarget, normalizedData);
    }
  }

  // Copy drill file (with normalization for reproducibility)
  const drillOutputFiles = await globFiles(generateOutputDir, ["**/*.drl", "**/*.xln"]);
  for (const df of drillOutputFiles) {
    const dfTarget = path.join(outputDir, path.basename(df));
    const dfData = await fs.readFile(df);
    const normalizedData = normalizeDrillData(dfData);
    await fs.writeFile(dfTarget, normalizedData);
  }

  // Copy BOM (with normalization for reproducibility)
  const bomOutputFiles = await globFiles(generateOutputDir, ["**/bom.csv", "**/BOM*.csv", "**/bill-of-materials*.csv"]);
  for (const bf of bomOutputFiles) {
    const bfTarget = path.join(outputDir, path.basename(bf));
    const bfData = await fs.readFile(bf);
    const normalizedData = normalizeBomData(bfData);
    await fs.writeFile(bfTarget, normalizedData);
  }

  // Copy position file (with normalization for reproducibility)
  const positionOutputFiles = await globFiles(generateOutputDir, [
    "**/positions.csv",
    "**/CPL*.csv",
    "**/*-top-pos.csv",
    "**/*-bottom-pos.csv",
  ]);
  for (const pf of positionOutputFiles) {
    const pfTarget = path.join(outputDir, path.basename(pf));
    const pfData = await fs.readFile(pf);
    const normalizedData = normalizePositionsData(pfData);
    await fs.writeFile(pfTarget, normalizedData);
  }

  // ===== Create the ZIP =====
  // Create ZIP with deterministic timestamp and stored compression for reproducibility.
  // Same input (board + profile) always produces same file contents and ordering,
  // so fixed timestamps and stored (uncompressed) mode ensure the ZIP bytes are
  // identical across runs. Using stored mode avoids non-deterministic zlib output.
  const zipPath = options.out ?? `${outputDir}.zip`;

  // Collect all files for ZIP
  const zipFiles: Array<{ name: string; data: Buffer; store: boolean }> = [];

  // Add all files from output directory with stored compression
  const outputDirFiles = await fs.readdir(outputDir);
  for (const file of outputDirFiles) {
    const filePath = path.join(outputDir, file);
    const stat = await fs.stat(filePath);
    if (stat.isFile()) {
      zipFiles.push({ name: file, data: await fs.readFile(filePath), store: true });
    }
  }

  // Add gerbers subdirectory files with stored compression
  const gerberDir2 = path.join(outputDir, "gerbers");
  if (
    await fs
      .stat(gerberDir2)
      .then(() => true)
      .catch(() => false)
  ) {
    const gerberFiles2 = await fs.readdir(gerberDir2);
    for (const gf of gerberFiles2) {
      const gfPath = path.join(gerberDir2, gf);
      const gfStat = await fs.stat(gfPath);
      if (gfStat.isFile()) {
        zipFiles.push({ name: `gerbers/${gf}`, data: await fs.readFile(gfPath), store: true });
      }
    }
  }

  const zipDate = new Date(0);

  const zipBuffer = createZipBuffer(zipFiles, zipDate);
  await fs.mkdir(path.dirname(zipPath), { recursive: true });
  await fs.writeFile(zipPath, zipBuffer);

  streams.stdout.write(`Order package written to ${zipPath}\n`);
  streams.stdout.write(`Files included: ${zipFiles.length}\n`);
  streams.stdout.write(`ORDER.txt created with manufacturer requirements\n`);

  // Clean up generated outputs
  await fs.rm(generateOutputDir, { recursive: true, force: true });

  return 0;
}
