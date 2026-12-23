import { stripVTControlCharacters } from "node:util";
import type { RuleCheck } from "../core/context.js";
import type { RunResult } from "../core/result.js";
import { t } from "../i18n/t.js";
import { boardPageData } from "../report/board/data.js";
import type { BoardPageData, BoardPageGroup } from "../report/board/types.js";
import { type Answer, answer, LEVELS, type Level, plural } from "../report/board/words.js";
import type { Colors } from "./terminal.js";

interface RunSummaryInput {
  result: RunResult;
  checks: readonly RuleCheck[];
  colors: Colors;
  columns: number;
}

/** With the headline and the place of the report this still fits a terminal of 24 lines. */
const MAX_ROWS = 8;

/** The result on one screen. It uses the words and the order of the HTML report. */
export function runSummary({ result, checks, colors, columns }: RunSummaryInput): string {
  const data = boardPageData({ result, checks });
  const { tone, title } = answer(data, false);
  return [
    "",
    colors.dim(cut(`${data.project}${otherProjects(result.projects.length - 1)}`, columns)),
    colors.bold(headlineColor(tone, colors)(title)),
    ...coverage(result, data).flatMap((line) => wrap(line, columns)),
    ...groupLines(data.groups, colors, columns),
    ...relaxedNote(result).map((line) => colors.dim(cut(line, columns))),
    "",
  ].join("\n");
}

function headlineColor(tone: Answer["tone"], colors: Colors): (text: string) => string {
  if (tone === "block") return colors.red;
  return tone === "clear" ? colors.green : colors.yellow;
}

/** The shapes of the report, so that a level is never shown by colour alone. */
function mark(level: Level, colors: Colors): string {
  if (level === "block") return colors.red("◆");
  return level === "look" ? colors.yellow("▲") : colors.blue("●");
}

function otherProjects(count: number): string {
  return count > 0 ? ` and ${plural(count, "more project")}` : "";
}

function coverage(result: RunResult, data: BoardPageData): string[] {
  const missing = data.missing.join(", ");
  if (result.findings.some((finding) => finding.ruleId.endsWith(".kicad-cli-unavailable"))) {
    return [`KiCad was not found, so this did not run: ${missing}.`, t("cli.run.installKicad")];
  }
  if (missing) return [`Could not be checked: ${missing}.`];
  return data.checked_list.length > 0 ? [`${plural(data.checked_list.length, "check")} ran.`] : [];
}

function groupLines(groups: readonly BoardPageGroup[], colors: Colors, columns: number): string[] {
  const lines: string[] = [];
  let free = MAX_ROWS;
  let named = false;
  for (const { level, title } of LEVELS) {
    const own = groups.filter((group) => group.level === level);
    if (own.length === 0) continue;
    // Notes need no action, so next to something to do their number is enough.
    const shown = level === "note" && named ? [] : own.slice(0, free);
    free -= shown.length;
    const rest = own.length - shown.length;
    lines.push("");
    if (shown.length === 0) {
      lines.push(`${title}: ${rest}${named ? " more" : ""}`);
      continue;
    }
    named = true;
    lines.push(colors.bold(title), ...shown.map((group) => `  ${mark(level, colors)} ${row(group, columns - 4)}`));
    if (rest > 0) lines.push(colors.dim(`    ${rest} more`));
  }
  return lines;
}

function row(group: BoardPageGroup, width: number): string {
  const places = group.places.length > 1 ? `, ${group.places.length} places` : "";
  return `${cut(group.title, width - places.length)}${places}`;
}

function relaxedNote(result: RunResult): string[] {
  if (result.ruleProfile?.id !== "first-run") return [];
  return ["", "Without boardreadyops.yml some checks do not block. Add it: boardreadyops init"];
}

/** Breaks a sentence between words. */
function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (line && line.length + 1 + word.length > width) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  return [...lines, line];
}

/** Text of design files may hold control characters, which a terminal would obey. */
function cut(text: string, width: number): string {
  const clean = stripVTControlCharacters(text)
    .replaceAll(/[\p{Cc}\s]+/gu, " ")
    .trim();
  const letters = [...clean];
  return letters.length <= width ? clean : `${letters.slice(0, Math.max(1, width - 1)).join("")}…`;
}
