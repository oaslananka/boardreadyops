import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { withCleanup } from "../util/cleanup.js";
import { pathExists } from "../util/fs.js";
import { type ProcessResult, runProcess } from "../util/process.js";
import { oncePerRun, timed } from "../util/run-scope.js";
import { redactControlCharacters } from "../util/strings.js";
import { runOnDesign } from "./design-process.js";
import { type KicadDiagnostic, parseKicadDiagnostics } from "./parsers/drc-report.js";
import { defaultKicadCliCandidates } from "./paths.js";
import { withoutProjectFolder } from "./project-folder.js";
import { createUsedLibrariesConfig } from "./used-libraries.js";
import { parseKicadMajor } from "./version.js";

const NEWER_FILE_PATTERN = /created with a more recent version/iu;
const REQUIRED_KICAD_PATTERN = /upgrade KiCad to version ([0-9.]+) or later/iu;

interface NewerFileFailure {
  error: string;
  requiredVersion?: string | undefined;
}

function newerFileError(
  stderr: string,
  inputFile: string,
  installedVersion: string | undefined,
): NewerFileFailure | undefined {
  if (!NEWER_FILE_PATTERN.test(stderr)) return undefined;
  const installed = installedVersion?.trim() || "an unknown version";
  const file = path.basename(inputFile);
  const match = REQUIRED_KICAD_PATTERN.exec(stderr);
  if (!match?.[1]) return { error: `${file} requires a newer KiCad version than the installed ${installed}.` };
  return {
    error: `${file} requires KiCad ${match[1]} or later; installed KiCad is ${installed}.`,
    requiredVersion: match[1],
  };
}

export interface KicadCli {
  found: boolean;
  path?: string;
  version?: string;
}

export type KicadReportKind = "drc" | "erc";

export interface KicadReportOptions {
  variant?: string;
  version?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  /** False when the board has no schematic to compare with. */
  schematicParity?: boolean;
}

export interface KicadCliReportCapabilities {
  defineVariables: boolean;
  drcSchematicParity: boolean;
  drcRefillZones: boolean;
  severityAll: boolean;
  severityExclusions: boolean;
  exitCodeViolations: boolean;
}

export function detectKicadCli(explicit?: string, signal?: AbortSignal): Promise<KicadCli> {
  return oncePerRun(`find kicad-cli ${explicit ?? ""}`.trim(), () => findKicadCli(explicit, signal));
}

async function findKicadCli(explicit?: string, signal?: AbortSignal): Promise<KicadCli> {
  const candidates = explicit && explicit.trim() !== "" ? [explicit] : defaultKicadCliCandidates();
  for (const candidate of candidates) {
    if (candidate.includes(path.sep) && !(await pathExists(candidate))) {
      continue;
    }
    const version = await runProcess(candidate, ["version"], {
      timeoutMs: 10_000,
      maxStderrBytes: 64 * 1024,
      ...(signal ? { signal } : {}),
    });
    if (version.code === 0) {
      return {
        found: true,
        path: candidate,
        version: redactControlCharacters(version.stdout || version.stderr).trim(),
      };
    }
    const dashed = await runProcess(candidate, ["--version"], {
      timeoutMs: 10_000,
      maxStderrBytes: 64 * 1024,
      ...(signal ? { signal } : {}),
    });
    if (dashed.code === 0) {
      return { found: true, path: candidate, version: redactControlCharacters(dashed.stdout || dashed.stderr).trim() };
    }
  }
  return { found: false };
}

export async function runKicadReport(
  cliPath: string,
  kind: KicadReportKind,
  inputFile: string,
  options: KicadReportOptions = {},
): Promise<{
  status: "passed" | "failed";
  diagnostics: KicadDiagnostic[];
  error?: string;
  requiredVersion?: string;
}> {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "boardreadyops-"));
  const output = path.join(tempDir, `${kind}.json`);
  const args = kicadReportArgs(kind, output, inputFile, options);
  const result = await timed(`${kind} ${path.basename(inputFile)}`, () =>
    runWithUsedLibraries(cliPath, args, inputFile, options),
  );
  let reportText = "";
  try {
    reportText = await fs.readFile(output, "utf8");
  } catch {
    reportText = "";
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
  let parseError: string | undefined;
  try {
    const diagnostics = parseKicadDiagnostics(reportText, kind).map((diagnostic) =>
      withoutProjectFolder(diagnostic, inputFile),
    );
    if (result.code === 0) {
      return { status: diagnostics.length > 0 ? "failed" : "passed", diagnostics };
    }
    if (diagnostics.length > 0) {
      return { status: "failed", diagnostics };
    }
  } catch (cause) {
    parseError = cause instanceof Error ? cause.message : String(cause);
  }
  if (result.timedOut) {
    return { status: "failed", diagnostics: [], error: `${kind.toUpperCase()} timed out` };
  }
  const newerFile = newerFileError(result.stderr, inputFile, options.version);
  if (newerFile) {
    return {
      status: "failed",
      diagnostics: [],
      error: newerFile.error,
      ...(newerFile.requiredVersion ? { requiredVersion: newerFile.requiredVersion } : {}),
    };
  }
  if (parseError !== undefined) {
    // The report could not be understood: the finding message is the parse
    // error plus (a truncated) stderr. The report text is never included.
    const stderr = redactControlCharacters(result.stderr).slice(0, 2000);
    const error = [parseError, stderr].filter(Boolean).join("\n");
    return { status: "failed", diagnostics: [], error };
  }
  const outputText = redactControlCharacters(`${result.stdout}\n${result.stderr}`).trim();
  return {
    status: "failed",
    diagnostics: [],
    error: outputText || `${kind.toUpperCase()} report could not be parsed.`,
  };
}

async function runWithUsedLibraries(
  cliPath: string,
  args: string[],
  inputFile: string,
  options: KicadReportOptions,
): Promise<ProcessResult> {
  const config = await createUsedLibrariesConfig(inputFile, options.version);
  const run = () =>
    runOnDesign(inputFile, cliPath, args, {
      timeoutMs: options.timeoutMs ?? 120_000,
      maxStdoutBytes: 256 * 1024,
      maxStderrBytes: 256 * 1024,
      ...(options.signal ? { signal: options.signal } : {}),
      ...(config ? { env: { ...process.env, KICAD_CONFIG_HOME: config.home } } : {}),
    });
  return config ? await withCleanup(run, () => config.remove()) : await run();
}

export function kicadReportArgs(
  kind: KicadReportKind,
  output: string,
  inputFile: string,
  options: KicadReportOptions = {},
): string[] {
  const capabilities = kicadCliReportCapabilities(options.version);
  const args = kind === "drc" ? ["pcb", "drc"] : ["sch", "erc"];
  args.push("--format", "json", "--output", output);
  if (capabilities.defineVariables && options.variant?.trim()) {
    args.push("--define-var", `BOARDREADYOPS_VARIANT=${options.variant.trim()}`);
  }
  if (capabilities.severityAll) {
    args.push("--severity-all");
  }
  if (capabilities.severityExclusions) {
    args.push("--severity-exclusions");
  }
  if (capabilities.exitCodeViolations) {
    args.push("--exit-code-violations");
  }
  if (kind === "drc" && capabilities.drcSchematicParity && options.schematicParity !== false) {
    args.push("--schematic-parity");
  }
  if (kind === "drc" && capabilities.drcRefillZones) {
    args.push("--refill-zones");
  }
  args.push(inputFile);
  return args;
}

export function kicadCliReportCapabilities(version?: string): KicadCliReportCapabilities {
  const major = version ? parseKicadMajor(version) : undefined;
  return {
    defineVariables: major === undefined || major >= 9,
    drcSchematicParity: major === undefined || major >= 9,
    drcRefillZones: major !== undefined && major >= 10,
    severityAll: major === undefined || major >= 9,
    severityExclusions: major === undefined || major >= 9,
    exitCodeViolations: major === undefined || major >= 9,
  };
}
