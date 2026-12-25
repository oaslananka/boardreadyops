import type { RuleCheck } from "../../core/context.js";
import type { FabricationDiff } from "../../core/diff/fabrication.js";
import type { Finding, Severity } from "../../core/findings.js";
import type { ProjectBom, ProjectBomComponent, RunResult } from "../../core/result.js";
import { splitRefs } from "../../util/strings.js";
import { checkName } from "./check-names.js";
import { compareResults, comparisonSection, type EarlierResult } from "./comparison.js";
import { evidenceSections, type ReportArtifact } from "./data-evidence.js";
import { findingGroups, type PartPosition } from "./data-findings.js";
import { isNotCheckedNote, type MissingCheck, missingChecks, ruleFinder } from "./missing-checks.js";
import type { BoardPageData, BoardPagePart } from "./types.js";
import { changeCounts } from "./words.js";

/** A part on the drawn board. */
interface DrawnPart extends PartPosition {
  ref: string;
  fp: string;
  dnp: boolean;
}

type Drawing = Pick<BoardPageData, "outline" | "photos" | "layers"> &
  Partial<Pick<BoardPageData, "revision" | "kicad" | "copper" | "box" | "region" | "before">>;

/** The board that the page shows, read and drawn by the caller. */
export interface DrawnBoard extends Drawing {
  /** Project file of the board as it is named in the result. */
  project: string;
  parts: DrawnPart[];
  /** Why parts of the drawing are missing. */
  reasons: string[];
}

export interface BoardPageInput {
  result: RunResult;
  /** What the pipeline said about every rule. Without it the page does not list the checks that ran. */
  checks?: readonly RuleCheck[];
  board?: DrawnBoard | undefined;
  artifacts?: readonly ReportArtifact[];
  /** Changes since the previous release. */
  changes?: FabricationDiff | undefined;
  /** With it every place says whether it is new or fixed. */
  base?: EarlierResult | undefined;
}

/** The project whose board is worth drawing: the one with the most problems that have a position. */
export function projectToDraw(result: RunResult): RunResult["projects"][number] | undefined {
  const positions = new Map<string | undefined, number>();
  for (const finding of result.findings) {
    if (finding.location?.boardCoordinates) positions.set(finding.project, (positions.get(finding.project) ?? 0) + 1);
  }
  const withBoard = result.projects.filter((project) => project.boardFiles.length > 0);
  const count = (project: RunResult["projects"][number]) => positions.get(project.projectFile) ?? 0;
  return withBoard.toSorted((a, b) => count(b) - count(a)).at(0);
}

export function boardPageData(input: BoardPageInput): BoardPageData {
  const { result, board } = input;
  const project = board?.project ?? result.projects.at(0)?.projectFile;
  const checks = checkLists(input);
  const comparison = input.base && compareResults(input.base, result, input.checks ?? []);
  const parts = new Map(board?.parts.map((part) => [part.ref, { x: part.x, y: part.y, side: part.side }]));
  const groups = findingGroups(
    [...result.findings.filter((finding) => !isNotCheckedNote(finding)), ...(comparison?.fixed ?? [])],
    {
      project,
      parts,
      severalProjects: result.projects.length > 1,
      blockFrom: blockingSeverity(result),
      changeOf: comparison?.changeOf,
    },
  );
  return {
    project: projectName(project),
    checked: utcMinutes(result.generatedAt),
    tool: result.tool.version,
    ...(result.ruleProfile?.name === "First-run default" ? { unconfigured: true } : {}),
    ...drawing(board),
    ...(comparison ? { compared: comparison.name } : {}),
    groups,
    parts: partList(
      result.boms?.find((bom) => bom.project === project),
      board?.parts ?? [],
    ),
    checked_list: checks.checked,
    not_checked: checks.notChecked,
    missing: checks.missing,
    evidence: [
      ...(comparison ? [comparisonSection(comparison, changeCounts({ groups }))] : []),
      ...drawingNotes(input),
      ...evidenceSections(result, input.artifacts ?? [], input.changes),
    ],
  };
}

function drawing(board: DrawnBoard | undefined): Drawing & Pick<Partial<BoardPageData>, "size"> {
  if (!board) return { outline: "", photos: {}, layers: {} };
  const { revision, kicad, copper, box, region, outline, photos, layers, before } = board;
  return {
    outline,
    photos,
    layers,
    ...(revision ? { revision } : {}),
    ...(kicad ? { kicad } : {}),
    ...(copper ? { copper } : {}),
    ...(box ? { box, size: [box[2], box[3]] } : {}),
    ...(region ? { region } : {}),
    ...(before ? { before } : {}),
  };
}

function projectName(projectFile: string | undefined): string {
  const name = projectFile?.split(/[\\/]/u).at(-1) ?? "";
  const dot = name.lastIndexOf(".");
  return (dot > 0 ? name.slice(0, dot) : name) || "Hardware project";
}

function utcMinutes(iso: string): string {
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

const BELOW_HIGH: readonly Severity[] = ["medium", "low", "info"];

/** High problems always block. A stricter gate shows itself in the number of blocking problems of the run. */
function blockingSeverity(result: RunResult): Severity {
  const open = result.findings.filter((finding) => !finding.suppressed);
  const blocking = result.readiness?.blocking ?? 0;
  const counted = new Set<Severity>(["critical", "high"]);
  let total = open.filter((finding) => counted.has(finding.severity)).length;
  let from: Severity = "high";
  for (const severity of BELOW_HIGH) {
    if (blocking <= total) break;
    total += open.filter((finding) => finding.severity === severity).length;
    from = severity;
  }
  return from;
}

const INACTIVE = new Map<RuleCheck["state"], string>([
  ["off", "Switched off in the settings"],
  ["opt-in", "Runs only when the settings switch it on"],
  ["not-selected", "Left out of this run"],
]);

interface CheckLists {
  checked: BoardPageData["checked_list"];
  notChecked: BoardPageData["not_checked"];
  missing: string[];
}

function checkLists(input: BoardPageInput): CheckLists {
  const missing = missingChecks(input.result);
  const missingNames = [...new Set(missing.map((entry) => checkName(entry.ruleId)))];
  // Over several projects a check counts as done when it judged something in one of them.
  const states = new Map<string, RuleCheck>();
  for (const check of input.checks ?? []) {
    const known = states.get(check.ruleId)?.state;
    if (known === "ran" || (known === "no-input" && check.state !== "ran")) continue;
    states.set(check.ruleId, check);
  }
  const counts = resultCounts(input.result.findings);
  const lists: CheckLists = { checked: [], notChecked: missingRows(missing), missing: missingNames };
  for (const [ruleId, { state, reason }] of states) {
    const name = checkName(ruleId);
    if (missingNames.includes(name)) continue;
    if (state === "ran") lists.checked.push([name, resultText(counts.get(ruleId) ?? 0)]);
    else lists.notChecked.push([name, reason ?? INACTIVE.get(state) ?? state]);
  }
  return lists;
}

/** One row for every check and reason, so that the same reason in ten projects is said once. */
function missingRows(missing: readonly MissingCheck[]): CheckLists["notChecked"] {
  const reasons = new Map<string, Set<string>>();
  for (const { ruleId, reason } of missing) {
    const name = checkName(ruleId);
    reasons.set(name, (reasons.get(name) ?? new Set()).add(reason));
  }
  return [...reasons].map(([name, texts]) => [name, [...texts].join(" ")]);
}

function resultCounts(findings: readonly Finding[]): Map<string, number> {
  const ruleOf = ruleFinder();
  const counts = new Map<string, number>();
  for (const finding of findings) {
    const ruleId = ruleOf(finding);
    counts.set(ruleId, (counts.get(ruleId) ?? 0) + 1);
  }
  return counts;
}

function resultText(count: number): string {
  if (count === 0) return "Nothing found";
  return count === 1 ? "1 finding" : `${count} findings`;
}

/** What the drawing does not show. A missing picture is not a missing check. */
function drawingNotes({ result, board }: BoardPageInput): BoardPageData["evidence"] {
  const rows: [string, string][] = [...new Set(board?.reasons)].map((reason) => ["Missing", reason]);
  if (!board) rows.push(["Missing", "No board file was found"]);
  const others = result.projects.filter((project) => project.projectFile !== board?.project);
  if (board && others.length > 0) {
    const names = others.map((project) => project.projectFile).join(", ");
    rows.push(["Not shown", `${names}. Run with --project to see one of them.`]);
  }
  return rows.length > 0 ? [{ title: "Board drawing", rows }] : [];
}

function partList(bom: ProjectBom | undefined, drawn: readonly DrawnPart[]): BoardPagePart[] {
  const byRef = new Map(drawn.map((part) => [part.ref, part]));
  const parts =
    !bom || bom.components.length === 0
      ? drawn.map((part) => pagePart(part.ref, undefined, part))
      : bom.components.flatMap((component) =>
          splitRefs(component.reference).map((ref) => pagePart(ref, component, byRef.get(ref))),
        );
  return parts.sort((a, b) => a.ref.localeCompare(b.ref, "en", { numeric: true }));
}

function pagePart(
  ref: string,
  component: ProjectBomComponent | undefined,
  drawn: DrawnPart | undefined,
): BoardPagePart {
  return {
    ref,
    value: component?.value ?? "",
    fp: footprintName(component?.footprint ?? drawn?.fp ?? ""),
    mpn: component?.mpn ?? "",
    dnp: component?.dnp ?? drawn?.dnp ?? false,
    ...(drawn ? { x: drawn.x, y: drawn.y, side: drawn.side } : {}),
  };
}

/** "Resistor_SMD:R_0402" becomes "R_0402". */
function footprintName(footprint: string): string {
  return footprint.slice(footprint.indexOf(":") + 1);
}
