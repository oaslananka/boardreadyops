import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import type { RuleCheck } from "../../core/context.js";
import { discoverProjects } from "../../core/discovery.js";
import { runResultIsNonPass } from "../../core/not-checked.js";
import { canonicalRoot, runPipeline } from "../../core/pipeline.js";
import { resolveLocale, t } from "../../i18n/t.js";
import { detectKicadCli } from "../../kicad/cli.js";
import { runJobset } from "../../kicad/jobset.js";
import {
  type AuditClauseMapping,
  exportPassportAuditClausesJson,
  exportPassportAuditClausesMarkdown,
} from "../../release/clause-evidence.js";
import { diffReleases, formatReleaseDiffText, type ReleaseSnapshot } from "../../release/diff.js";
import {
  formatReleaseCertificateText,
  verifyManifestCoverage,
  verifyReleaseEvidenceBundle,
  writeReleaseEvidenceBundle,
} from "../../release/evidence.js";
import { createKicadCliRunner, DEFAULT_GENERATE_RECIPE, runGenerate } from "../../release/generate.js";
import {
  buildHandoffManifest,
  type HandoffManifestFile,
  type HandoffProfileSummary,
  planHandoffPackage,
  renderHandoffReadme,
} from "../../release/handoff.js";
import type { ReleasePassport } from "../../release/passport.js";
import {
  buildReleasePrepareSummary,
  type PrepareGenerationStage,
  type PrepareValidationStage,
  releasePrepareExitCode,
} from "../../release/prepare.js";
import { assertSafeReleaseOutputCleanup } from "../../release/release-output-cleanup.js";
import {
  loadTrustStore,
  signReleaseBundle,
  verifyReleaseBundleSignature,
  verifyReleaseBundleSignatureAgainstTrustStore,
} from "../../release/signing.js";
import { pathExists, readTextFile, sha256File, writeTextFile } from "../../util/fs.js";
import { globFiles } from "../../util/glob.js";
import { normalizePathInput, normalizeRelative } from "../../util/path.js";
import { createZipBuffer } from "../../util/zip.js";
import { VENDOR_OUTPUT_KINDS, VENDOR_OUTPUT_PATTERNS } from "../../vendor/outputs.js";
import { listVendorProfiles, resolveVendorProfile } from "../../vendor/profiles.js";
import { createBoardReport } from "../board-report.js";
import { type CommonCliOptions, loadConfigOrReportErrors, pipelineInputFromCli } from "./run.js";

const execFileAsync = promisify(execFile);

export interface ReleasePackOptions extends CommonCliOptions {
  output?: string;
  includeGenerated?: string;
  provenanceSource?: string;
  provenanceAttestation?: string;
}

export interface ReleasePrepareOptions extends CommonCliOptions {
  output?: string;
  skipGenerate?: boolean;
}

export interface ReleaseVerifyOptions {
  format?: "text" | "json";
  strictCoverage?: boolean;
  publicKey?: string;
  trustStore?: string;
}

export interface ReleaseSignOptions {
  key?: string;
}

export interface ReleaseHandoffOptions {
  profile?: string;
  service?: "fabrication" | "assembly" | "fabrication+assembly";
  output?: string;
  format?: "text" | "json";
  zip?: boolean;
}

export interface ReleaseAuditClausesOptions {
  mappings: string;
  format?: "json" | "markdown";
}

/**
 * Export only reviewer-mapped passport field presence. No normative clause catalogue
 * or issuer/source-to-output attestation is invented by this command.
 */
export async function releaseAuditClausesCommand(
  passportFile: string,
  options: ReleaseAuditClausesOptions,
  streams: { stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream },
): Promise<number> {
  const maxInputBytes = 1024 * 1024;
  async function readJsonFile(file: string): Promise<unknown> {
    const source = path.resolve(normalizePathInput(file));
    const stat = await fs.stat(source);
    if (!stat.isFile() || stat.size > maxInputBytes) {
      throw new Error("Audit clause input must be a regular JSON file no larger than 1 MiB.");
    }
    return JSON.parse(await fs.readFile(source, "utf8")) as unknown;
  }
  try {
    const passport = await readJsonFile(passportFile);
    const mappings = await readJsonFile(options.mappings);
    if (
      typeof passport !== "object" ||
      passport === null ||
      Array.isArray(passport) ||
      !Array.isArray(mappings) ||
      !mappings.every((item) => typeof item === "object" && item !== null && !Array.isArray(item))
    ) {
      throw new Error("Audit clause inputs must be a passport object and an array of mapping objects.");
    }
    if (options.format !== undefined && options.format !== "json" && options.format !== "markdown") {
      throw new Error("Unsupported audit clause export format.");
    }
    const output =
      options.format === "markdown"
        ? exportPassportAuditClausesMarkdown(passport as ReleasePassport, mappings as AuditClauseMapping[])
        : exportPassportAuditClausesJson(passport as ReleasePassport, mappings as AuditClauseMapping[]);
    streams.stdout.write(output);
    return 0;
  } catch {
    streams.stderr.write(
      "Audit clause export failed: invalid or unreadable passport/mapping, invalid self-digest, or unsupported clause requirements. Supply at least one clause.\n",
    );
    return 2;
  }
}

export interface ReleaseDiffOptions extends CommonCliOptions {
  output?: string;
  format?: "text" | "json";
  html?: string;
}

export async function releasePackCommand(
  pathInput: string | undefined,
  options: ReleasePackOptions,
  streams: { stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream },
): Promise<number> {
  const root = await canonicalRoot(path.resolve(normalizePathInput(pathInput ?? ".")));
  const git = await gitState(root);
  const result = await runPipeline({
    ...pipelineInputFromCli(root, options, false),
    ruleProfileOverride: "standard",
  });
  const bundle = await writeReleaseEvidenceBundle(root, result, {
    outputDir: options.output ?? "build/boardreadyops-release",
    gitSha: git.sha,
    gitDirty: git.dirty,
    includeGenerated: options.includeGenerated,
    provenance: {
      attestation: options.provenanceAttestation,
      source: options.provenanceSource,
    },
  });
  streams.stdout.write(`Release evidence bundle written to ${normalizeRelative(root, bundle.outputDir)}\n`);
  streams.stdout.write(`Manifest: ${normalizeRelative(root, bundle.manifestPath)}\n`);
  streams.stdout.write(`Checksums: ${normalizeRelative(root, bundle.checksumsPath)}\n`);
  streams.stdout.write(`Decision: ${bundle.manifest.decision.status.toUpperCase()}\n`);
  streams.stdout.write(`Artifacts: ${bundle.manifest.artifacts.length}; gaps: ${bundle.manifest.gaps.length}\n`);
  return runResultIsNonPass(result) ? 1 : 0;
}

export async function releasePrepareCommand(
  pathInput: string | undefined,
  options: ReleasePrepareOptions,
  streams: { stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream },
): Promise<number> {
  const locale = resolveLocale();
  const root = await canonicalRoot(path.resolve(normalizePathInput(pathInput ?? ".")));
  if (!(await loadConfigOrReportErrors(root, options.config, streams, locale))) {
    return 2;
  }

  const outputDir = normalizePathInput(options.output ?? "build/boardreadyops-release");
  const generation = await runGenerationStage(root, outputDir, options, streams, locale);
  if (generation.kind === "require-kicad") {
    return 3;
  }

  const result = await runPipeline({
    ...pipelineInputFromCli(root, options, false),
    ruleProfileOverride: "standard",
  });
  const validate: PrepareValidationStage = {
    status: result.summary.failed || (result.notChecked?.length ?? 0) > 0 ? "failed" : "passed",
    summary: result.summary,
    ...(result.notChecked && result.notChecked.length > 0 ? { notChecked: result.notChecked } : {}),
  };

  const summary = buildReleasePrepareSummary({ generate: generation.stage, validate });
  await writeTextFile(path.resolve(root, outputDir, "release-prepare.json"), `${JSON.stringify(summary, null, 2)}\n`);

  if (options.format === "json") {
    streams.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  } else {
    writePrepareSummary(summary, outputDir, streams.stdout);
  }
  return releasePrepareExitCode(summary);
}

type GenerationStageResult = { kind: "stage"; stage: PrepareGenerationStage } | { kind: "require-kicad" };

async function runGenerationStage(
  root: string,
  outputDir: string,
  options: ReleasePrepareOptions,
  streams: { stderr: NodeJS.WritableStream },
  locale: ReturnType<typeof resolveLocale>,
): Promise<GenerationStageResult> {
  if (options.skipGenerate) {
    return { kind: "stage", stage: { status: "skipped", reason: "generation skipped via --skip-generate" } };
  }
  const cli = await detectKicadCli(options.kicadCli);
  if (!cli.found || !cli.path) {
    if (options.requireKicad) {
      streams.stderr.write(`${t("cli.error.environment.kicadMissing", {}, locale)}\n`);
      return { kind: "require-kicad" };
    }
    return { kind: "stage", stage: { status: "skipped", reason: "kicad-cli not available" } };
  }
  const projects = await discoverProjects(root, options.project);
  const project = projects[0];
  if (!project) {
    return { kind: "stage", stage: { status: "skipped", reason: "no KiCad project found" } };
  }
  const generateOutputDir = path.resolve(root, outputDir, "outputs");
  const generated = await runGenerate(DEFAULT_GENERATE_RECIPE, {
    outputDir: path.join(generateOutputDir, "default"),
    boardFile: project.boardFiles[0] ? path.resolve(root, project.boardFiles[0]) : undefined,
    schematicFile: project.schematicFiles[0] ? path.resolve(root, project.schematicFiles[0]) : undefined,
    variant: options.variant,
    runner: createKicadCliRunner(cli.path),
    projectName: path.basename(project.projectFile, ".kicad_pro"),
  });
  const jobsetRun = await runProjectJobsets(root, project, cli.path, generateOutputDir);
  const failures = generated.failures + jobsetRun.failures;
  return {
    kind: "stage",
    stage: {
      status: failures > 0 ? "failed" : "generated",
      artifacts: generated.artifacts.length + jobsetRun.artifacts,
      failures,
      outputDir: normalizeRelative(root, generateOutputDir),
    },
  };
}

async function runProjectJobsets(
  root: string,
  project: Awaited<ReturnType<typeof discoverProjects>>[number],
  cliPath: string,
  outputDir: string,
): Promise<{ artifacts: number; failures: number }> {
  if (project.jobsetFiles.length === 0) {
    return { artifacts: 0, failures: 0 };
  }
  const jobsetOutputDir = path.join(outputDir, "jobsets");
  await fs.mkdir(jobsetOutputDir, { recursive: true });
  const result = await runJobset(cliPath, path.resolve(root, project.projectFile), jobsetOutputDir);
  await writeTextFile(
    path.join(jobsetOutputDir, "boardreadyops-jobset-run.json"),
    `${JSON.stringify(
      {
        schemaVersion: 1,
        project: normalizeRelative(root, project.projectFile),
        jobsets: project.jobsetFiles,
        outputDir: normalizeRelative(root, jobsetOutputDir),
        status: result.code === 0 ? "generated" : "failed",
        code: result.code,
        timedOut: result.timedOut,
      },
      null,
      2,
    )}
`,
  );
  const artifacts = await globFiles(jobsetOutputDir, ["**/*"]);
  return { artifacts: artifacts.length, failures: result.code === 0 ? 0 : 1 };
}

function writePrepareSummary(
  summary: ReturnType<typeof buildReleasePrepareSummary>,
  outputDir: string,
  stdout: NodeJS.WritableStream,
): void {
  const { generate, validate } = summary.stages;
  stdout.write(`Release prepare decision: ${summary.decision.status.toUpperCase()}\n`);
  let generateDetail = "";
  if (generate.status === "generated") generateDetail = ` (${generate.artifacts ?? 0} artifacts)`;
  else if (generate.reason) generateDetail = ` (${generate.reason})`;
  stdout.write(`  generate: ${generate.status}${generateDetail}\n`);
  stdout.write(
    `  validate: ${validate.status} (${validate.summary.total} findings, max ${validate.summary.maxSeverity})\n`,
  );
  for (const reason of summary.decision.reasons) {
    stdout.write(`  - ${reason}\n`);
  }
  stdout.write(`Summary written to ${path.join(outputDir, "release-prepare.json")}\n`);
}

type ReleaseBundleSignatureResult = Awaited<ReturnType<typeof verifyReleaseBundleSignature>> & {
  matchedKeyId?: string | undefined;
};

type ReleaseVerifySignatureResolution =
  | { exitCode: 2 }
  | { signature: ReleaseBundleSignatureResult; signatureRequired: boolean };

async function resolveReleaseVerifySignature(
  bundleDir: string,
  options: ReleaseVerifyOptions,
  stderr: NodeJS.WritableStream,
): Promise<ReleaseVerifySignatureResolution> {
  if (options.publicKey && options.trustStore) {
    stderr.write("Pass either --public-key or --trust-store, not both.\n");
    return { exitCode: 2 };
  }
  const signatureRequired = Boolean(options.publicKey || options.trustStore);
  if (options.trustStore) {
    try {
      const trustStore = await loadTrustStore(path.resolve(normalizePathInput(options.trustStore)));
      const signature = await verifyReleaseBundleSignatureAgainstTrustStore(
        bundleDir,
        trustStore,
        new Date().toISOString(),
      );
      return { signature, signatureRequired };
    } catch (error) {
      stderr.write(`Trust store could not be loaded: ${error instanceof Error ? error.message : String(error)}\n`);
      return { exitCode: 2 };
    }
  }

  let trustedKey: string | undefined;
  if (options.publicKey) {
    try {
      trustedKey = await readTextFile(path.resolve(normalizePathInput(options.publicKey)));
    } catch {
      stderr.write(`Public key not found: ${options.publicKey}\n`);
      return { exitCode: 2 };
    }
  }
  const signature = await verifyReleaseBundleSignature(bundleDir, trustedKey);
  return { signature, signatureRequired };
}

function writeReleaseVerifyOutcome(
  verification: Awaited<ReturnType<typeof verifyReleaseEvidenceBundle>>,
  coverage: Awaited<ReturnType<typeof verifyManifestCoverage>>,
  signature: ReleaseBundleSignatureResult,
  signatureRequired: boolean,
  options: ReleaseVerifyOptions,
  streams: { stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream },
): number {
  const signatureErrors = [...signature.errors];
  if (signatureRequired && !signature.present) {
    signatureErrors.push("expected a signed manifest (manifest.sig) but none was found");
  }
  const signatureOk = signatureErrors.length === 0 && (signature.present || !signatureRequired);
  const coverageErrors = [...coverage.errors, ...coverage.uncovered.map((file) => `uncovered bundle file: ${file}`)];
  const coverageOk = coverage.errors.length === 0 && (!options.strictCoverage || coverage.ok);
  const ok = verification.ok && signatureOk && coverageOk;

  if (options.format === "json") {
    streams.stdout.write(
      `${JSON.stringify(
        {
          ...verification,
          ok,
          coverage,
          signature: {
            present: signature.present,
            ok: signatureOk,
            errors: signatureErrors,
            ...(signature.matchedKeyId ? { matchedKeyId: signature.matchedKeyId } : {}),
          },
        },
        null,
        2,
      )}\n`,
    );
  } else if (ok) {
    const signatureNote = signature.present ? " and Ed25519 signature" : "";
    streams.stdout.write(`Release evidence bundle verified: ${verification.checked} artifact(s)${signatureNote}\n`);
    if (!coverage.ok) streams.stderr.write(`Release bundle coverage warning: ${coverageErrors.join("; ")}\n`);
    if (verification.manifest) {
      streams.stdout.write(
        formatReleaseCertificateText(verification.manifest, { present: signature.present, ok: signatureOk }),
      );
    }
  } else {
    streams.stderr.write(
      `Release evidence bundle verification failed: ${[
        ...verification.errors,
        ...signatureErrors,
        ...(!coverageOk ? coverageErrors : []),
      ].join("; ")}\n`,
    );
  }
  return ok ? 0 : 1;
}

export async function releaseVerifyCommand(
  bundleInput: string | undefined,
  options: ReleaseVerifyOptions,
  streams: { stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream },
): Promise<number> {
  const bundleDir = path.resolve(normalizePathInput(bundleInput ?? "build/boardreadyops-release"));
  const verification = await verifyReleaseEvidenceBundle(bundleDir);
  const coverage = await verifyManifestCoverage(bundleDir);
  const signatureResolution = await resolveReleaseVerifySignature(bundleDir, options, streams.stderr);
  if ("exitCode" in signatureResolution) return signatureResolution.exitCode;
  return writeReleaseVerifyOutcome(
    verification,
    coverage,
    signatureResolution.signature,
    signatureResolution.signatureRequired,
    options,
    streams,
  );
}

export async function releaseSignCommand(
  bundleInput: string | undefined,
  options: ReleaseSignOptions,
  streams: { stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream },
): Promise<number> {
  const bundleDir = path.resolve(normalizePathInput(bundleInput ?? "build/boardreadyops-release"));
  if (!options.key) {
    streams.stderr.write("A private key is required: pass --key <path to an Ed25519 private key PEM>.\n");
    return 2;
  }
  if (!(await pathExists(path.join(bundleDir, "manifest.json")))) {
    streams.stderr.write(`No manifest.json found in ${bundleDir}. Run \`release pack\` first.\n`);
    return 2;
  }
  let privateKeyPem: string;
  try {
    privateKeyPem = await readTextFile(path.resolve(normalizePathInput(options.key)));
  } catch {
    streams.stderr.write(`Private key not found: ${options.key}\n`);
    return 2;
  }
  try {
    const result = await signReleaseBundle(bundleDir, privateKeyPem, new Date().toISOString());
    streams.stdout.write(`Signed release manifest with an Ed25519 key.\n`);
    streams.stdout.write(`Signature written to ${path.relative(process.cwd(), result.signaturePath)}\n`);
    return 0;
  } catch (error) {
    streams.stderr.write(`Signing failed: ${error instanceof Error ? error.message : String(error)}\n`);
    return 2;
  }
}

export async function releaseHandoffCommand(
  pathInput: string | undefined,
  options: ReleaseHandoffOptions,
  streams: { stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream },
): Promise<number> {
  const root = await canonicalRoot(path.resolve(normalizePathInput(pathInput ?? ".")));
  const profileId = options.profile ?? "jlcpcb";
  const resolved = resolveVendorProfile({
    profile: profileId,
    ...(options.service ? { service: options.service } : {}),
  });
  if (!resolved) {
    const known = listVendorProfiles()
      .map((profile) => profile.id)
      .join(", ");
    streams.stderr.write(`Unknown vendor profile: ${profileId}. Known profiles: ${known}\n`);
    return 2;
  }

  const summary: HandoffProfileSummary = {
    id: resolved.profile.id,
    name: resolved.profile.name,
    service: options.service ?? resolved.profile.service,
    requiredOutputs: resolved.requiredOutputs,
    assumptions: resolved.assumptions,
    caveats: resolved.profile.caveats,
  };

  const outputDir = path.resolve(root, normalizePathInput(options.output ?? "build/boardreadyops-handoff"));
  const outputDirPrefix = `${normalizeRelative(root, outputDir)}/`;
  const outputs: Record<string, string[]> = {};
  for (const kind of VENDOR_OUTPUT_KINDS) {
    const files = await globFiles(root, VENDOR_OUTPUT_PATTERNS[kind]);
    // Exclude anything inside the package output directory so re-runs stay idempotent.
    outputs[kind] = files
      .map((file) => normalizeRelative(root, file))
      .filter((file) => !file.startsWith(outputDirPrefix));
  }

  const plan = planHandoffPackage(outputs, summary);
  await assertSafeReleaseOutputCleanup(root, outputDir, "handoff");
  await fs.rm(outputDir, { recursive: true, force: true });
  await fs.mkdir(outputDir, { recursive: true });

  const manifestFiles: HandoffManifestFile[] = [];
  for (const file of plan.files) {
    const target = path.join(outputDir, file.target);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.copyFile(path.resolve(root, file.source), target);
    const digest = await sha256File(target);
    manifestFiles.push({ ...file, ...digest });
  }

  const generatedAt = new Date().toISOString();
  const manifest = buildHandoffManifest(summary, plan, manifestFiles, generatedAt);
  await writeTextFile(path.join(outputDir, "handoff-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  await writeTextFile(path.join(outputDir, "README.md"), renderHandoffReadme(summary, plan, generatedAt));

  let zipPath: string | undefined;
  if (options.zip !== false) {
    zipPath = `${outputDir}.zip`;
    const allFiles = await collectDirEntries(outputDir, outputDir);
    const zipBuffer = createZipBuffer(allFiles, new Date(generatedAt));
    await fs.writeFile(zipPath, zipBuffer);
  }

  if (options.format === "json") {
    streams.stdout.write(`${JSON.stringify(manifest, null, 2)}\n`);
  } else {
    streams.stdout.write(`Manufacturer handoff package written to ${normalizeRelative(root, outputDir)}\n`);
    if (zipPath) {
      streams.stdout.write(`Zip archive: ${normalizeRelative(root, zipPath)}\n`);
    }
    streams.stdout.write(`Vendor: ${summary.name} (${summary.id}); status: ${manifest.decision.status}\n`);
    streams.stdout.write(`Files: ${manifest.files.length}; included: ${plan.includedOutputs.join(", ") || "none"}\n`);
    if (plan.missingOutputs.length > 0) {
      streams.stdout.write(`Missing required outputs: ${plan.missingOutputs.join(", ")}\n`);
    }
  }
  return plan.missingOutputs.length > 0 ? 1 : 0;
}

export async function releaseDiffCommand(
  previousInput: string | undefined,
  pathInput: string | undefined,
  options: ReleaseDiffOptions,
  streams: { stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream },
): Promise<number> {
  if (!previousInput) {
    streams.stderr.write("A previous release report or evidence bundle is required.\n");
    return 2;
  }
  const root = await canonicalRoot(path.resolve(normalizePathInput(pathInput ?? ".")));
  const previous = await loadReleaseSnapshot(path.resolve(normalizePathInput(previousInput)));
  if (!previous) {
    streams.stderr.write(`Could not read a previous release report from ${previousInput}.\n`);
    return 2;
  }

  const checks: RuleCheck[] = [];
  const result = await runPipeline({
    ...pipelineInputFromCli(root, options, false),
    ruleProfileOverride: "standard",
    onCheck: (check) => checks.push(check),
  });
  const current: ReleaseSnapshot = {
    fabrication: result.fabrication,
    findings: result.findings,
    ...(result.readiness ? { readiness: result.readiness } : {}),
  };
  const diff = diffReleases(previous, current);

  if (options.output) {
    await writeTextFile(path.resolve(root, normalizePathInput(options.output)), `${JSON.stringify(diff, null, 2)}\n`);
  }
  if (options.html) {
    const report = await createBoardReport(result, {
      root,
      checks,
      kicadCli: options.kicadCli,
      changes: diff.fabrication,
    });
    await writeHtmlFile(root, options.html, report);
  }
  if (options.format === "json") {
    streams.stdout.write(`${JSON.stringify(diff, null, 2)}\n`);
  } else {
    streams.stdout.write(formatReleaseDiffText(diff));
  }
  return 0;
}

async function loadReleaseSnapshot(input: string): Promise<ReleaseSnapshot | undefined> {
  const candidates = [
    input,
    path.join(input, "reports", "boardreadyops-report.json"),
    path.join(input, "manifest.json"),
  ];
  for (const candidate of candidates) {
    if (!(await pathExists(candidate))) {
      continue;
    }
    try {
      const parsed = JSON.parse(await readTextFile(candidate)) as Partial<ReleaseSnapshot>;
      if (parsed.fabrication && Array.isArray(parsed.findings)) {
        return {
          fabrication: parsed.fabrication,
          findings: parsed.findings,
          ...(parsed.readiness ? { readiness: parsed.readiness } : {}),
        };
      }
    } catch {
      // try the next candidate
    }
  }
  return undefined;
}

async function collectDirEntries(dir: string, baseDir: string): Promise<Array<{ name: string; data: Buffer }>> {
  const entries: Array<{ name: string; data: Buffer }> = [];
  const items = await fs.readdir(dir, { withFileTypes: true });
  for (const item of items) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) {
      entries.push(...(await collectDirEntries(full, baseDir)));
    } else if (item.isFile()) {
      const rel = path.relative(baseDir, full).replaceAll("\\", "/");
      entries.push({ name: rel, data: await fs.readFile(full) });
    }
  }
  return entries;
}

async function gitState(root: string): Promise<{ sha?: string; dirty?: boolean }> {
  try {
    const [{ stdout: sha }, { stdout: status }] = await Promise.all([
      execFileAsync("git", ["rev-parse", "HEAD"], { cwd: root }),
      execFileAsync("git", ["status", "--porcelain"], { cwd: root }),
    ]);
    const trimmedSha = sha.trim();
    return trimmedSha ? { sha: trimmedSha, dirty: status.trim().length > 0 } : { dirty: status.trim().length > 0 };
  } catch {
    return {};
  }
}

/** Writes a finished page; every text in it is escaped when the page is made. */
async function writeHtmlFile(root: string, target: string, page: string): Promise<void> {
  await writeTextFile(path.resolve(root, normalizePathInput(target)), page);
}
