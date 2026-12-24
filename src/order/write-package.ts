import path from "node:path";
import { discoverProjects } from "../core/discovery.js";
import { type FailOn, type Finding, shouldFail } from "../core/findings.js";
import { hasNotChecked } from "../core/not-checked.js";
import type { RunResult } from "../core/result.js";
import { resolveLocale, t } from "../i18n/t.js";
import { detectKicadCli } from "../kicad/cli.js";
import { parseKicadMajor } from "../kicad/version.js";
import { runOrderPackage } from "../release/order-package.js";
import type { OrderBoardFacts } from "../release/order-package-board.js";
import { ORDER_PROFILE_IDS, type OrderProfile, orderProfile } from "../release/order-package-profiles.js";
import { withCleanup } from "../util/cleanup.js";
import { pathExists, removeFile } from "../util/fs.js";
import { runProcess } from "../util/process.js";
import { collectOrderBoardFacts } from "./board-facts.js";

export { ORDER_PROFILE_IDS, orderProfile };

interface Streams {
  stdout: NodeJS.WritableStream;
  stderr: NodeJS.WritableStream;
}

export interface OrderPackageOptions {
  for?: string | undefined;
  out?: string | undefined;
  dryRun?: boolean | undefined;
  project?: string | undefined;
  kicadCli?: string | undefined;
  variant?: string | undefined;
}

/** The check that has to pass before anything is packed. */
export type OrderCheck = () => Promise<{ result: RunResult; failOn: FailOn }>;

interface OrderRequest {
  root: string;
  profile: OrderProfile;
  boardFile: string;
  schematicFile: string;
  target: string;
}

const PLACES_PER_RULE = 5;

/** Stops the command with a message for the user and an exit code. */
class OrderStop extends Error {
  constructor(
    message: string,
    readonly exitCode: number,
  ) {
    super(message);
  }
}

function readProfile(id: string | undefined): OrderProfile {
  const profile = orderProfile(id ?? "");
  if (!profile) {
    const problem = id ? `Unknown manufacturer: ${id}.` : "Missing --for.";
    throw new OrderStop(`${problem} Choose from: ${ORDER_PROFILE_IDS.join(", ")}`, 2);
  }
  return profile;
}

async function findProjectFiles(
  root: string,
  selected: string | undefined,
): Promise<{ boardFile: string; schematicFile: string }> {
  const projects = await discoverProjects(root, selected);
  if (projects.length > 1) {
    const names = projects.map((project) => path.relative(root, path.resolve(root, project.projectFile)));
    throw new OrderStop(`Several projects found. Choose one with --project: ${names.join(", ")}`, 2);
  }
  const boardFile = projects[0]?.boardFiles[0];
  const schematicFile = projects[0]?.schematicFiles[0];
  if (!boardFile || !schematicFile) {
    throw new OrderStop(`No KiCad project with a board and a schematic found in ${root}.`, 2);
  }
  return { boardFile: path.resolve(root, boardFile), schematicFile: path.resolve(root, schematicFile) };
}

async function readRequest(root: string, options: OrderPackageOptions): Promise<OrderRequest> {
  const profile = readProfile(options.for);
  if (options.out !== undefined && !options.out.toLowerCase().endsWith(".zip")) {
    throw new OrderStop(`--out must name a .zip file: ${options.out}`, 2);
  }
  const files = await findProjectFiles(root, options.project);
  const name = `${path.basename(files.boardFile, ".kicad_pcb")}-${profile.id}.zip`;
  return { root, profile, ...files, target: path.resolve(options.out ?? path.join(root, "build", name)) };
}

/** `pcb export stats` exists since KiCad 10; an unknown version is asked for the command itself. */
async function supportsBoardStats(cliPath: string, version: string | undefined): Promise<boolean> {
  const major = version ? parseKicadMajor(version) : undefined;
  if (major !== undefined) {
    return major >= 10;
  }
  const help = await runProcess(cliPath, ["pcb", "export", "stats", "--help"], { timeoutMs: 10_000 });
  return help.code === 0;
}

async function findKicadCli(options: OrderPackageOptions, locale: ReturnType<typeof resolveLocale>): Promise<string> {
  const cli = await detectKicadCli(options.kicadCli);
  if (!cli.found || !cli.path) {
    throw new OrderStop(t("cli.error.environment.kicadMissing", {}, locale), 3);
  }
  if (!(await supportsBoardStats(cli.path, cli.version))) {
    throw new OrderStop("order needs KiCad 10 or newer, because it reads KiCad's board statistics.", 3);
  }
  return cli.path;
}

function findingPlace(finding: Finding): string {
  return finding.location?.line ? `${finding.resource.path}:${finding.location.line}` : finding.resource.path;
}

/** One line per rule, so that a long list stays readable. */
function describeFindings(findings: readonly Finding[]): string[] {
  const rules = Map.groupBy(findings, (finding) => finding.ruleId);
  return [...rules].map(([ruleId, group]) => {
    const messages = [...new Set(group.map((finding) => `${finding.message} (${findingPlace(finding)})`))];
    const more = messages.length > PLACES_PER_RULE ? `; and ${messages.length - PLACES_PER_RULE} more` : "";
    return `Blocking finding: ${ruleId}, ${group.length}x: ${messages.slice(0, PLACES_PER_RULE).join("; ")}${more}`;
  });
}

function assertReadyToOrder(result: RunResult, failOn: FailOn): void {
  if (!result.summary.failed && !hasNotChecked(result)) {
    return;
  }
  const blocking = result.findings.filter((finding) => shouldFail([finding], failOn));
  const unchecked = (result.notChecked ?? []).map((entry) => `Could not be checked: ${entry.ruleId}: ${entry.message}`);
  // A release gate can be stricter than --fail-on; then every finding is shown.
  const shown = result.summary.failed && blocking.length === 0 ? result.findings : blocking;
  const lines = [...describeFindings(shown), ...unchecked, "No order package was written."];
  throw new OrderStop(lines.join("\n"), 1);
}

async function readBoardFacts(cliPath: string, boardFile: string): Promise<OrderBoardFacts> {
  try {
    return await collectOrderBoardFacts(cliPath, boardFile);
  } catch (error) {
    throw new OrderStop(`Cannot read the board: ${error instanceof Error ? error.message : String(error)}`, 1);
  }
}

/** kicad-cli leaves an editor state file (.kicad_prl) next to the design; remove those that were not there before. */
async function withoutLeftovers<T>(files: readonly string[], run: () => Promise<T>): Promise<T> {
  const states = [...new Set(files.map((file) => file.replace(/\.[^.]+$/u, ".kicad_prl")))];
  const absent: string[] = [];
  for (const state of states) {
    if (!(await pathExists(state))) absent.push(state);
  }
  return withCleanup(run, () => Promise.all(absent.map(removeFile)));
}

async function checkAndPack(
  request: OrderRequest,
  cliPath: string,
  options: OrderPackageOptions,
  check: OrderCheck,
  streams: Streams,
): Promise<number> {
  const { root: _root, ...files } = request;
  const { result, failOn } = await check();
  assertReadyToOrder(result, failOn);
  const facts = await readBoardFacts(cliPath, request.boardFile);
  return runOrderPackage({ ...files, facts, cliPath, variant: options.variant, dryRun: options.dryRun, streams });
}

/**
 * Writes the order package of the project under `root` when its check passes. Returns the exit
 * code of `boardreadyops order`; a refusal is explained on `streams.stderr`.
 */
export async function writeOrderPackageFiles(
  root: string,
  options: OrderPackageOptions,
  check: OrderCheck,
  streams: Streams,
): Promise<number> {
  const locale = resolveLocale();
  try {
    const request = await readRequest(root, options);
    const cliPath = await findKicadCli(options, locale);
    return await withoutLeftovers([request.boardFile, request.schematicFile], () =>
      checkAndPack(request, cliPath, options, check, streams),
    );
  } catch (error) {
    if (!(error instanceof OrderStop)) {
      throw error;
    }
    streams.stderr.write(`${error.message}\n`);
    return error.exitCode;
  }
}
