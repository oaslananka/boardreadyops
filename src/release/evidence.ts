import { createHash } from "node:crypto";
import { constants } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import {
  calculateEvidenceDigest,
  type EvidenceItem,
  type EvidenceLedgerDocument,
  evidenceLedgerDocumentSchema,
  type LedgerApprovalRecord,
  type LedgerChecklistRecord,
  type LedgerDecisionRecord,
  type LedgerVerificationResult,
} from "@boardreadyops/contracts";
import { notCheckedList, notCheckedWarningList, runResultIsNonPass } from "../core/not-checked.js";
import type { RunResult } from "../core/result.js";
import { boardReadyVersion } from "../generated/version.js";
import { formatJson } from "../report/json.js";
import { formatMarkdown } from "../report/markdown.js";
import { mapLimit } from "../util/async.js";
import { normalizeRelative } from "../util/path.js";
import { assertSafeReleaseOutputCleanup } from "./release-output-cleanup.js";

interface ReleaseEvidenceArtifact {
  path: string;
  sourcePath?: string | undefined;
  kind: "report" | "fabrication" | "bom" | "cpl" | "drill" | "gerber" | "generated" | "other";
  sha256: string;
  bytes: number;
}

interface ReleaseEvidenceGap {
  kind: "missing-artifact" | "missing-project-file";
  path: string;
  message: string;
}

interface ReleaseEvidenceDecision {
  status: "pass" | "fail";
  reasons: string[];
}

interface ReleaseEvidenceVerificationMetadata {
  algorithm: "sha256";
  artifactCount: number;
}

export interface ReleaseEvidenceManifest {
  schemaVersion: 2;
  tool: { name: "boardreadyops"; version: string };
  generatedAt: string;
  git: { sha?: string | undefined; dirty?: boolean | undefined };
  decision: ReleaseEvidenceDecision;
  summary: RunResult["summary"];
  projects: RunResult["projects"];
  layout: { reports: string; artifacts: string; generated: string };
  artifacts: ReleaseEvidenceArtifact[];
  gaps: ReleaseEvidenceGap[];
  provenance: { attestation?: string | undefined; source?: string | undefined };
  verification: ReleaseEvidenceVerificationMetadata;
}

export interface ReleaseEvidenceWriteOptions {
  outputDir: string;
  generatedAt?: string | undefined;
  gitSha?: string | undefined;
  gitDirty?: boolean | undefined;
  includeGenerated?: string | undefined;
  provenance?: { attestation?: string | undefined; source?: string | undefined } | undefined;
}

export interface ReleaseEvidenceWriteResult {
  outputDir: string;
  manifestPath: string;
  checksumsPath: string;
  manifest: ReleaseEvidenceManifest;
}

export interface ReleaseEvidenceVerification {
  ok: boolean;
  manifestPath: string;
  checked: number;
  errors: string[];
  manifest?: ReleaseEvidenceManifest | undefined;
}

const FABRICATION_DIRS = ["fab", "fabrication", "manufacturing", "gerbers", "gerber", "production"];
const MANUFACTURING_EXTENSIONS = new Set([
  ".gbr",
  ".gbl",
  ".gtl",
  ".gbs",
  ".gts",
  ".gbo",
  ".gto",
  ".gm1",
  ".gko",
  ".drl",
  ".xln",
  ".pos",
  ".csv",
  ".tsv",
  ".xlsx",
  ".pdf",
  ".step",
  ".stp",
  ".zip",
]);

const BUNDLE_LAYOUT = { reports: "reports", artifacts: "artifacts", generated: "generated" } as const;

export async function writeReleaseEvidenceBundle(
  root: string,
  result: RunResult,
  options: ReleaseEvidenceWriteOptions,
): Promise<ReleaseEvidenceWriteResult> {
  const outputDir = path.resolve(root, options.outputDir);
  await assertSafeReleaseOutputCleanup(root, outputDir, "evidence");
  await fs.rm(outputDir, { recursive: true, force: true });
  await fs.mkdir(path.join(outputDir, BUNDLE_LAYOUT.reports), { recursive: true });
  await fs.mkdir(path.join(outputDir, BUNDLE_LAYOUT.artifacts), { recursive: true });

  const artifacts: ReleaseEvidenceArtifact[] = [];
  artifacts.push(
    await writeReport(outputDir, "reports/boardreadyops-report.json", formatJson(result)),
    await writeReport(outputDir, "reports/boardreadyops-report.md", formatMarkdown(result)),
    ...(await copyManufacturingArtifacts(root, outputDir)),
  );
  if (options.includeGenerated) {
    artifacts.push(...(await copyGeneratedOutputs(root, outputDir, options.includeGenerated)));
  }
  artifacts.sort((left, right) => left.path.localeCompare(right.path));

  const gaps = evidenceGaps(root, result, artifacts).sort((left, right) =>
    `${left.kind}:${left.path}`.localeCompare(`${right.kind}:${right.path}`),
  );
  const manifest: ReleaseEvidenceManifest = {
    schemaVersion: 2,
    tool: { name: "boardreadyops", version: boardReadyVersion },
    generatedAt: options.generatedAt ?? new Date().toISOString(),
    git: cleanObject({ sha: options.gitSha, dirty: options.gitDirty }),
    decision: evidenceDecision(result, gaps),
    summary: result.summary,
    projects: result.projects,
    layout: { ...BUNDLE_LAYOUT },
    artifacts,
    gaps,
    provenance: cleanObject(options.provenance ?? {}),
    verification: { algorithm: "sha256", artifactCount: artifacts.length },
  };
  const manifestPath = path.join(outputDir, "manifest.json");
  await fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  const checksumsPath = path.join(outputDir, "checksums.txt");
  await fs.writeFile(checksumsPath, formatChecksumsTxt(artifacts), "utf8");
  return { outputDir, manifestPath, checksumsPath, manifest };
}

function evidenceDecision(result: RunResult, gaps: ReleaseEvidenceGap[]): ReleaseEvidenceDecision {
  const reasons: string[] = [];
  if (result.summary.failed) {
    reasons.push(`validation reported ${result.summary.total} finding(s) (max severity ${result.summary.maxSeverity})`);
  }
  const notChecked = notCheckedList(result);
  if (notChecked.length > 0) {
    reasons.push(...notCheckedWarningList(notChecked));
  }
  if (gaps.length > 0) {
    reasons.push(`bundle has ${gaps.length} evidence gap(s) requiring review`);
  }
  return { status: runResultIsNonPass(result) ? "fail" : "pass", reasons };
}

function formatChecksumsTxt(artifacts: ReleaseEvidenceArtifact[]): string {
  const lines = artifacts.map((artifact) => `${artifact.sha256}  ${artifact.path}`);
  return `${lines.join("\n")}\n`;
}

export interface ReleaseManifestCoverage {
  ok: boolean;
  manifestPath: string;
  uncovered: string[];
  errors: string[];
}

/** Verify that every file inside the bundle directory (excluding manifest.json and checksums.txt) appears in the manifest. */
export async function verifyManifestCoverage(bundleDir: string): Promise<ReleaseManifestCoverage> {
  const outputDir = path.resolve(bundleDir);
  const manifestPath = path.join(outputDir, "manifest.json");
  const readResult = await readBundleManifest(manifestPath);
  if (!readResult.ok) {
    return { ok: false, manifestPath, uncovered: [], errors: readResult.errors };
  }
  const manifest = readResult.manifest;
  const covered = new Set((manifest.artifacts ?? []).map((artifact) => path.resolve(outputDir, artifact.path)));
  // Only root sidecars are exempt: a nested manifest.json or manifest.sig
  // is unlisted bundle content, not release metadata.
  const rootSidecars = new Set(["manifest.json", "checksums.txt", "manifest.sig"]);
  const allFiles: string[] = [];
  const symlinks = new Set<string>();
  try {
    await collectFiles(outputDir, allFiles, symlinks, true);
  } catch (error) {
    return {
      ok: false,
      manifestPath,
      uncovered: [],
      errors: [`bundle coverage could not be scanned: ${error instanceof Error ? error.message : String(error)}`],
    };
  }
  const uncovered = allFiles
    .filter((file) => {
      const relative = path.relative(outputDir, file).split(path.sep).join("/");
      return symlinks.has(file) || (!rootSidecars.has(relative) && !covered.has(file));
    })
    .map((file) => path.relative(outputDir, file).split(path.sep).join("/"))
    .sort((left, right) => left.localeCompare(right));
  return { ok: uncovered.length === 0, manifestPath, uncovered, errors: [] };
}

export async function verifyReleaseEvidenceBundle(bundleDir: string): Promise<ReleaseEvidenceVerification> {
  const outputDir = path.resolve(bundleDir);
  const manifestPath = path.join(outputDir, "manifest.json");
  const readResult = await readBundleManifest(manifestPath);
  if (!readResult.ok) {
    return { ok: false, manifestPath, checked: 0, errors: readResult.errors };
  }
  const manifest = readResult.manifest;
  const errors: string[] = [];
  for (const artifact of manifest.artifacts ?? []) {
    const artifactPath = path.resolve(outputDir, artifact.path);
    if (!isInside(outputDir, artifactPath)) {
      errors.push(`${artifact.path}: path escapes bundle directory`);
      continue;
    }
    try {
      const actual = await fileDigest(artifactPath);
      if (actual.sha256 !== artifact.sha256 || actual.bytes !== artifact.bytes) {
        errors.push(`${artifact.path}: checksum or size mismatch`);
      }
    } catch (error) {
      errors.push(`${artifact.path}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return { ok: errors.length === 0, manifestPath, checked: manifest.artifacts?.length ?? 0, errors, manifest };
}

/**
 * Renders a human-readable certificate summary of a verified evidence bundle: tool version,
 * source commit, decision, artifact count, and signature status. Manifest fields are read
 * defensively (no runtime schema validation gates verifyReleaseEvidenceBundle's manifest.json
 * read) so a minimal or partially-malformed manifest still produces a readable, honest output
 * instead of throwing.
 */
function signatureStatusText(signature: { present: boolean; ok: boolean }): string {
  if (!signature.present) return "none";
  return signature.ok ? "valid Ed25519" : "present but INVALID";
}

export function formatReleaseCertificateText(
  manifest: ReleaseEvidenceManifest,
  signature: { present: boolean; ok: boolean },
): string {
  const toolVersion = manifest.tool?.version ?? "unknown";
  const generatedAt = manifest.generatedAt ?? "unknown";
  const gitSha = manifest.git?.sha ?? "unknown";
  const gitDirty = manifest.git?.dirty ? " (dirty working tree)" : "";
  const decisionStatus = manifest.decision?.status?.toUpperCase() ?? "UNKNOWN";
  const decisionReasons = manifest.decision?.reasons?.length ? ` (${manifest.decision.reasons.join("; ")})` : "";
  const artifactCount = manifest.artifacts?.length ?? 0;
  const algorithm = manifest.verification?.algorithm ?? "sha256";
  const signatureText = signatureStatusText(signature);

  const lines = [
    "",
    "Release Certificate",
    `  Tool:          boardreadyops v${toolVersion}`,
    `  Generated at:  ${generatedAt}`,
    `  Source commit: ${gitSha}${gitDirty}`,
    `  Decision:      ${decisionStatus}${decisionReasons}`,
    `  Artifacts:     ${artifactCount} (${algorithm})`,
    `  Signature:     ${signatureText}`,
  ];
  return `${lines.join("\n")}\n`;
}

function isManifestArtifact(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const artifact = value as Record<string, unknown>;
  return (
    typeof artifact.path === "string" &&
    artifact.path.trim().length > 0 &&
    typeof artifact.sha256 === "string" &&
    /^[a-f0-9]{64}$/.test(artifact.sha256) &&
    typeof artifact.bytes === "number" &&
    Number.isSafeInteger(artifact.bytes) &&
    artifact.bytes >= 0
  );
}

async function readBundleManifest(
  manifestPath: string,
): Promise<{ ok: true; manifest: ReleaseEvidenceManifest } | { ok: false; errors: string[] }> {
  try {
    const value: unknown = JSON.parse(await fs.readFile(manifestPath, "utf8"));
    // An untrusted JSON file is not made valid by a TypeScript assertion. Both
    // release verification paths must fail with evidence errors, not throw or
    // interpret a missing/malformed artifact inventory as an empty release.
    if (
      !value ||
      typeof value !== "object" ||
      !Array.isArray((value as { artifacts?: unknown }).artifacts) ||
      !(value as { artifacts: unknown[] }).artifacts.every(isManifestArtifact)
    ) {
      return { ok: false, errors: ["manifest has invalid artifact inventory"] };
    }
    return { ok: true, manifest: value as ReleaseEvidenceManifest };
  } catch (error) {
    return {
      ok: false,
      errors: [`manifest could not be read: ${error instanceof Error ? error.message : String(error)}`],
    };
  }
}

async function writeReport(outputDir: string, relativePath: string, content: string): Promise<ReleaseEvidenceArtifact> {
  const target = path.join(outputDir, relativePath);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, content, "utf8");
  const digest = await fileDigest(target);
  return { path: relativePath, kind: "report", ...digest };
}

async function copyManufacturingArtifacts(root: string, outputDir: string): Promise<ReleaseEvidenceArtifact[]> {
  const files = await discoverManufacturingArtifacts(root);
  const artifacts: ReleaseEvidenceArtifact[] = [];
  for (const source of files) {
    const relativeSource = normalizeRelative(root, source);
    const targetRelative = path.join("artifacts", relativeSource).split(path.sep).join("/");
    const target = path.join(outputDir, targetRelative);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.copyFile(source, target);
    const digest = await fileDigest(target);
    artifacts.push({ path: targetRelative, sourcePath: relativeSource, kind: artifactKind(source), ...digest });
  }
  return artifacts;
}

async function copyGeneratedOutputs(
  root: string,
  outputDir: string,
  includeGenerated: string,
): Promise<ReleaseEvidenceArtifact[]> {
  const sourceDir = path.resolve(root, includeGenerated);
  if (sourceDir === outputDir || isInside(outputDir, sourceDir) || isInside(sourceDir, outputDir)) {
    return [];
  }
  const files: string[] = [];
  await collectFiles(sourceDir, files);
  files.sort((left, right) => left.localeCompare(right));
  const artifacts: ReleaseEvidenceArtifact[] = [];
  for (const source of files) {
    const relativeSource = normalizeRelative(sourceDir, source);
    const targetRelative = path.join(BUNDLE_LAYOUT.generated, relativeSource).split(path.sep).join("/");
    const target = path.join(outputDir, targetRelative);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.copyFile(source, target);
    const digest = await fileDigest(target);
    artifacts.push({
      path: targetRelative,
      sourcePath: normalizeRelative(root, source),
      kind: "generated",
      ...digest,
    });
  }
  return artifacts;
}

async function discoverManufacturingArtifacts(root: string): Promise<string[]> {
  const discovered: string[] = [];
  for (const directory of FABRICATION_DIRS) {
    await collectFiles(path.join(root, directory), discovered);
  }
  return [...new Set(discovered)]
    .filter(
      (file) =>
        MANUFACTURING_EXTENSIONS.has(path.extname(file).toLowerCase()) ||
        path.basename(file).toLowerCase().includes("readme"),
    )
    .sort((left, right) => left.localeCompare(right));
}

async function collectFiles(
  directory: string,
  output: string[],
  symlinks: Set<string> = new Set(),
  strict = false,
): Promise<void> {
  let entries: import("node:fs").Dirent[];
  try {
    entries = await fs.readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (strict) throw error;
    return;
  }
  for (const entry of entries) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await collectFiles(target, output, symlinks, strict);
    } else if (entry.isFile() || entry.isSymbolicLink()) {
      output.push(target);
      if (entry.isSymbolicLink()) symlinks.add(target);
    }
  }
}

function evidenceGaps(root: string, result: RunResult, artifacts: ReleaseEvidenceArtifact[]): ReleaseEvidenceGap[] {
  const gaps: ReleaseEvidenceGap[] = [];
  for (const project of result.projects) {
    if (project.boardFiles.length === 0) {
      gaps.push({
        kind: "missing-project-file",
        path: project.root,
        message: "Project has no discovered KiCad PCB file.",
      });
    }
    if (project.schematicFiles.length === 0) {
      gaps.push({
        kind: "missing-project-file",
        path: project.root,
        message: "Project has no discovered KiCad schematic file.",
      });
    }
  }
  const kinds = new Set(artifacts.map((artifact) => artifact.kind));
  for (const [kind, message] of [
    ["gerber", "No Gerber fabrication output was included in the evidence bundle."],
    ["drill", "No drill output was included in the evidence bundle."],
    ["bom", "No BOM output was included in the evidence bundle."],
    ["cpl", "No component placement output was included in the evidence bundle."],
  ] as const) {
    if (!kinds.has(kind)) {
      gaps.push({ kind: "missing-artifact", path: root, message });
    }
  }
  return gaps;
}

function artifactKind(file: string): ReleaseEvidenceArtifact["kind"] {
  const lower = path.basename(file).toLowerCase();
  const extension = path.extname(lower);
  if (extension === ".drl" || extension === ".xln") {
    return "drill";
  }
  if (extension.startsWith(".g") || lower.includes("gerber")) {
    return "gerber";
  }
  if (lower.includes("bom") || lower.includes("bill-of-materials")) {
    return "bom";
  }
  if (lower.includes("cpl") || lower.includes("pos") || lower.includes("centroid")) {
    return "cpl";
  }
  if (FABRICATION_DIRS.some((name) => file.split(path.sep).includes(name))) {
    return "fabrication";
  }
  return "other";
}

async function fileDigest(file: string): Promise<{ sha256: string; bytes: number }> {
  const content = await fs.readFile(file);
  return { sha256: createHash("sha256").update(content).digest("hex"), bytes: content.byteLength };
}

function cleanObject<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as T;
}

function isInside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return Boolean(relative) && !relative.startsWith("..") && !path.isAbsolute(relative);
}

export async function writeReviewEvidenceLedger(options: {
  outputDir: string;
  repository: string;
  baseSha: string;
  headSha: string;
  manifest: EvidenceItem[];
  decisions: LedgerDecisionRecord[];
  approvals: LedgerApprovalRecord[];
  checklist: LedgerChecklistRecord[];
  evidenceState?: "current" | "stale" | "invalid";
}): Promise<{ ledgerPath: string; manifestPath: string; evidenceDigest: string }> {
  await fs.mkdir(options.outputDir, { recursive: true });

  const evidenceDigest = calculateEvidenceDigest({
    manifest: options.manifest,
    decisions: options.decisions,
    approvals: options.approvals,
    checklist: options.checklist,
  });

  const ledgerDoc: EvidenceLedgerDocument = {
    version: 1,
    repository: options.repository,
    baseSha: options.baseSha,
    headSha: options.headSha,
    evidenceState: options.evidenceState ?? "current",
    evidenceDigest,
    manifest: options.manifest,
    decisions: options.decisions,
    approvals: options.approvals,
    checklist: options.checklist,
    createdAt: new Date().toISOString(),
  };

  const ledgerPath = path.join(options.outputDir, "evidence-ledger.json");
  const manifestPath = path.join(options.outputDir, "manifest.json");

  await fs.writeFile(ledgerPath, JSON.stringify(ledgerDoc, null, 2), "utf8");
  await fs.writeFile(manifestPath, JSON.stringify(options.manifest, null, 2), "utf8");

  return { ledgerPath, manifestPath, evidenceDigest };
}

// Manifest paths are portable, exact paths relative to the caller-selected
// artifact root. Names are display metadata, never alternate lookup keys.
function canonicalReviewArtifactPath(value: string): boolean {
  return (
    !value.includes("\\") &&
    !value.includes(":") &&
    !Array.from(value).some((char) => {
      const point = char.codePointAt(0) ?? 0;
      return point < 32 || point === 127;
    }) &&
    value.split("/").every((part) => part !== "" && part !== "." && part !== ".." && !/[. ]$/u.test(part))
  );
}

async function checkReviewArtifactPath(root: string, relative: string): Promise<string> {
  let current = root;
  // Check each ancestor before its children; do not fan out filesystem reads.
  await mapLimit(relative.split("/"), 1, async (segment) => {
    current = path.join(current, segment);
    const stat = await fs.lstat(current);
    if (stat.isSymbolicLink()) throw new Error("Symbolic link in artifact path");
  });
  if (path.resolve(await fs.realpath(current)) !== path.resolve(current)) {
    throw new Error("Noncanonical artifact path");
  }
  return current;
}

async function verifyReviewArtifact(root: string, item: EvidenceItem): Promise<boolean> {
  const absolute = await checkReviewArtifactPath(root, item.path);
  const before = await fs.lstat(absolute);
  if (!before.isFile()) throw new Error("Artifact is not a regular file");
  if (before.size !== item.sizeBytes) return false;

  const handle = await fs.open(
    absolute,
    constants.O_RDONLY | (process.platform === "win32" ? 0 : (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0)),
  );
  try {
    const opened = await handle.stat();
    if (!opened.isFile() || opened.dev !== before.dev || opened.ino !== before.ino) {
      throw new Error("Artifact changed identity");
    }
    await checkReviewArtifactPath(root, item.path);
    if (opened.size !== item.sizeBytes) return false;
    const hash = createHash("sha256");
    let bytes = 0;
    for await (const chunk of handle.createReadStream({ autoClose: false })) {
      bytes += chunk.length;
      if (bytes > item.sizeBytes) return false;
      hash.update(chunk);
    }
    await checkReviewArtifactPath(root, item.path);
    const after = await fs.lstat(absolute);
    if (
      !after.isFile() ||
      after.dev !== opened.dev ||
      after.ino !== opened.ino ||
      after.size !== opened.size ||
      after.mtimeMs !== opened.mtimeMs ||
      after.ctimeMs !== opened.ctimeMs
    ) {
      throw new Error("Artifact changed while verifying");
    }
    return bytes === item.sizeBytes && hash.digest("hex") === item.sha256.toLowerCase();
  } finally {
    await handle.close();
  }
}

function reviewInventoryErrors(manifest: EvidenceItem[]): string[] {
  const errors: string[] = [];
  const paths = new Set<string>();
  // Validate the entire inventory before reading any referenced files.
  for (const item of manifest) {
    const key = item.path.toLowerCase();
    if (!canonicalReviewArtifactPath(item.path)) {
      errors.push("Unsafe artifact path in review evidence ledger");
    } else if (paths.has(key)) {
      errors.push(`Duplicate artifact path: ${item.path}`);
    }
    paths.add(key);
    if (!/^[a-fA-F0-9]{64}$/u.test(item.sha256) || !Number.isSafeInteger(item.sizeBytes)) {
      errors.push("Invalid artifact checksum or size");
    }
  }
  return errors;
}

async function verifyReviewInventory(manifest: EvidenceItem[], artifactRoot: string) {
  const tamperedItems: string[] = [];
  const missingItems: string[] = [];
  const errors = reviewInventoryErrors(manifest);
  if (errors.length === 0) {
    const root = await fs.realpath(artifactRoot);
    // Limit to one descriptor at a time even for a large ledger.
    await mapLimit(manifest, 1, async (item) => {
      try {
        if (!(await verifyReviewArtifact(root, item))) {
          tamperedItems.push(`${item.path} (checksum or size mismatch)`);
        }
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === "ENOENT" || code === "ENOTDIR") {
          missingItems.push(item.path);
        } else {
          errors.push(`Cannot safely verify artifact: ${item.path}`);
        }
      }
    });
  }
  return {
    tamperedItems,
    missingItems,
    errors,
    manifestCheckPassed: errors.length === 0 && tamperedItems.length === 0 && missingItems.length === 0,
  };
}

export async function verifyReviewEvidenceOffline(
  ledgerFilePath: string,
  artifactsRootDir?: string,
): Promise<LedgerVerificationResult> {
  const content = await fs.readFile(ledgerFilePath, "utf8");
  const parsed = evidenceLedgerDocumentSchema.safeParse(JSON.parse(content));
  if (!parsed.success || !/^[a-fA-F0-9]{64}$/u.test(parsed.data.evidenceDigest)) {
    throw new Error("Invalid review evidence ledger");
  }
  const ledgerDoc = parsed.data;
  const { tamperedItems, missingItems, errors, manifestCheckPassed } = await verifyReviewInventory(
    ledgerDoc.manifest,
    artifactsRootDir ?? path.dirname(ledgerFilePath),
  );

  const calculatedDigest = calculateEvidenceDigest({
    manifest: ledgerDoc.manifest,
    decisions: ledgerDoc.decisions,
    approvals: ledgerDoc.approvals,
    checklist: ledgerDoc.checklist,
  });

  if (calculatedDigest !== ledgerDoc.evidenceDigest) {
    errors.push(
      `Evidence digest mismatch: calculated ${calculatedDigest.slice(0, 12)}... but document specifies ${ledgerDoc.evidenceDigest.slice(0, 12)}...`,
    );
  }

  for (const d of ledgerDoc.decisions) {
    if (d.disposition === "accepted_risk" && d.reason.trim().length < 20) {
      errors.push(`Invalid decision on ${d.fingerprint.slice(0, 8)}: accepted_risk requires min 20 char reason.`);
    }
  }

  const verified = manifestCheckPassed && calculatedDigest === ledgerDoc.evidenceDigest && errors.length === 0;

  return {
    verified,
    calculatedDigest,
    expectedDigest: ledgerDoc.evidenceDigest,
    manifestCheckPassed,
    tamperedItems,
    missingItems,
    errors,
  };
}
