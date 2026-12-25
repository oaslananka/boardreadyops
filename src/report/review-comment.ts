import type { FabricationBomDiff } from "../core/diff/fabrication.js";
import type { HardwareImpactBaselineReason } from "../core/diff/hardware-impact.js";
import type { RunResult } from "../core/result.js";
import type { Locale } from "../i18n/t.js";
import { missingByReason } from "./board/missing-checks.js";
import type { BoardPageData, BoardPageGroup, BoardPagePlace } from "./board/types.js";
import {
  answer,
  blockingGroups,
  changeCounts,
  fixStep,
  type Level,
  openPlaces,
  placeWhere,
  plural,
  SHOWN_PROBLEMS,
  sourceLine,
} from "./board/words.js";
import { firstRunNotice } from "./first-run-notice.js";
import { stickyMarker } from "./markdown.js";

/** The result of the branch that a pull request changes, or why there is none. */
export interface ReviewBase {
  sha?: string | undefined;
  missing?: HardwareImpactBaselineReason | "failed" | undefined;
}

export interface ReviewComment {
  result: RunResult;
  /** The same data as the board report, so that both say the same. */
  data: BoardPageData;
  base?: ReviewBase | undefined;
  /** The uploaded board report. */
  reportUrl?: string | undefined;
  /** The picture of the board with a ring around each problem. */
  pictureUrl?: string | undefined;
  /** The uploaded order package. */
  orderUrl?: string | undefined;
  /** Parts that differ from the base. */
  parts?: FabricationBomDiff | undefined;
  runUrl?: string | undefined;
  locale?: Locale | undefined;
}

const FOLDED_LINES = 30;
const FIXED_LINES = 10;
const REASON_LINES = 5;
const MAX_TEXT = 160;
const SHORT_SHA = 7;

/** The comment on a pull request: can this board be ordered, what changed, what to fix first, where to see it. */
export function formatReviewComment(comment: ReviewComment): string {
  const { result, data } = comment;
  const blocking = blockingGroups(data);
  const paragraphs = [
    `${stickyMarker}\n### ${headline(comment)}`,
    picture(comment),
    firstRunNotice(result, comment.locale) ?? "",
    [comparisonLine(comment), ...notCompared(data), alsoChanged(result, comment.parts)].filter(Boolean).join("\n"),
    blocking
      .slice(0, SHOWN_PROBLEMS)
      .map((group, index) => problem(group, index + 1, data))
      .join("\n"),
    foldedProblems(data, blocking.slice(SHOWN_PROBLEMS)),
    foldedFixes(data),
    foldedParts(comment.parts),
    notChecked(result),
    links(comment),
    `<sub>${sourceLine(data)}</sub>`,
  ];
  return `${paragraphs.filter(Boolean).join("\n\n")}\n`;
}

function headline({ result, data }: ReviewComment): string {
  const { tone, title } = answer(data, false);
  const policyFailed = result.policy?.enforced === true && result.policy.status === "fail";
  return policyFailed && tone !== "block" ? "The policy of this project is not met" : title;
}

function comparisonLine({ data, base }: ReviewComment): string {
  if (!base) return "";
  const commit = base.sha?.slice(0, SHORT_SHA);
  if (data.compared !== undefined) {
    const counts = changeCounts(data);
    return `Compared with ${commit ?? data.compared}: ${counts.new} new, ${counts.fixed} fixed, ${counts.unchanged} unchanged.`;
  }
  const what = commit ? `earlier result for ${commit}` : "earlier result";
  const unknown = "so this comment cannot say what is new.";
  if (base.missing === "not-found") {
    return `There is no ${what}, ${unknown} Run this workflow on pushes to the base branch too.`;
  }
  if (base.missing === "candidate-mismatch") {
    return `The checked files are not the ones of this pull request, ${unknown}`;
  }
  return `The ${what} could not be ${base.missing === "failed" ? "loaded" : "read"}, ${unknown}`;
}

function notCompared(data: BoardPageData): string[] {
  const rows = data.evidence.find((section) => section.title === "Comparison")?.rows ?? [];
  return rows.filter(([name]) => name === "Not compared").map(([name, text]) => `${name}: ${plain(text)}.`);
}

function picture({ pictureUrl, reportUrl, data }: ReviewComment): string {
  if (!pictureUrl) return "";
  const rings = ringWords(data);
  const image = `![The board with its problems ringed](${pictureUrl})`;
  return [reportUrl ? `[${image}](${reportUrl})` : image, rings ? `<sub>${rings}</sub>` : ""]
    .filter(Boolean)
    .join("\n");
}

/** The picture rings what blocks an order; only when nothing does, what to look at. */
function ringWords(data: BoardPageData): string {
  const drawn = (level: Level) =>
    data.groups.some((group) => group.level === level && openPlaces(group).some((place) => place.x !== undefined));
  const two = "Two rings mean new in this change.";
  if (drawn("block")) return `Each red ring has the number of its problem in the list below. ${two}`;
  return drawn("look") ? `Amber rings are to look at. ${two}` : "";
}

const PART_LINES = 15;

function foldedParts(parts: FabricationBomDiff | undefined): string {
  const changed = parts?.rows.filter((row) => row.status !== "unchanged") ?? [];
  const total = parts ? parts.addedCount + parts.removedCount + parts.changedCount : 0;
  if (changed.length === 0 || total === 0) return "";
  const lines = changed.slice(0, PART_LINES).map((row) => {
    const name = plain(row.reference);
    if (row.status === "added") return `${name} added: ${plain(row.current)}`;
    if (row.status === "removed") return `${name} removed: ${plain(row.previous)}`;
    return `${name}: ${plain(row.previous)} → ${plain(row.current)}`;
  });
  const more = total - lines.length;
  if (more > 0) lines.push(`${more} more`);
  return `<details><summary>${plural(total, "part")} changed</summary>\n\n${bullets(lines)}\n\n</details>`;
}

function alsoChanged({ hardwareImpact: impact }: RunResult, parts: FabricationBomDiff | undefined): string {
  if (impact?.baseline.status !== "available") return "";
  const { bom, manufacturing } = impact.facts;
  const rows = bom.added + bom.removed + bom.changed;
  const outputs = manufacturing.outputsAdded + manufacturing.outputsRemoved + manufacturing.outputsChanged;
  const changed = [
    // The parts have their own list when both results carry them.
    rows > 0 && !parts ? `${plural(rows, "row")} of the parts list` : "",
    outputs > 0 ? plural(outputs, "manufacturing output") : "",
  ].filter(Boolean);
  return changed.length > 0 ? `Also changed: ${changed.join(", ")}.` : "";
}

/** One problem with its place and the first thing to do. The backslashes keep it one list item with three lines. */
function problem(group: BoardPageGroup, number: number, data: BoardPageData): string {
  const places = openPlaces(group);
  const added = places.filter((place) => place.change === "new");
  const count = [plural(places.length, "place"), added.length > 0 ? `${added.length} new` : ""];
  const shown = added.at(0) ?? places.at(0);
  const step = fixStep(group.steps);
  return [
    `${number}. **${plain(group.title)}** in ${count.filter(Boolean).join(", ")}`,
    shown ? placeLine(shown, data) : "",
    step ? `To fix: ${plain(step)}` : "",
  ]
    .filter(Boolean)
    .join("\\\n   ");
}

function placeLine(place: BoardPagePlace, data: BoardPageData): string {
  return [place.text.replace(/\.$/u, ""), placeWhere(place, data.box)].filter(Boolean).map(plain).join(", ");
}

const REST: readonly [level: Level, words: string][] = [
  ["block", "more to fix"],
  ["look", "to look at"],
  ["note", "good to know"],
];

function foldedProblems(data: BoardPageData, moreBlocking: readonly BoardPageGroup[]): string {
  const levels = REST.map(([level, words]) => {
    const groups = level === "block" ? moreBlocking : data.groups.filter((group) => group.level === level);
    return { words, groups: groups.filter((group) => openPlaces(group).length > 0) };
  }).filter(({ groups }) => groups.length > 0);
  const summary = levels.map(({ words, groups }) => `${groups.length} ${words}`).join(", ");
  const items = levels
    .flatMap(({ groups }) => groups)
    .map((group) => `${plain(group.title)}: ${plural(openPlaces(group).length, "place")}`);
  return folded(summary, items, FOLDED_LINES);
}

function foldedFixes(data: BoardPageData): string {
  const items = data.groups.flatMap((group) =>
    group.places
      .filter((place) => place.change === "fixed")
      .map((place) => `${plain(group.title)}: ${placeLine(place, data)}`),
  );
  return folded(`${items.length} fixed`, items, FIXED_LINES);
}

function folded(summary: string, items: readonly string[], limit: number): string {
  if (items.length === 0) return "";
  return `<details><summary>${summary}</summary>\n\n${bullets(firstOf(items, limit))}\n\n</details>`;
}

function notChecked(result: RunResult): string {
  const reasons = missingByReason(result);
  if (reasons.length === 0) return "";
  const lines = reasons.map(([reason, names]) => `${plain(names.join(", "))}: ${plain(reason)}`);
  return `Not checked:\n\n${bullets(firstOf(lines, REASON_LINES))}`;
}

function firstOf(items: readonly string[], limit: number): readonly string[] {
  const more = items.length - limit;
  return more > 0 ? [...items.slice(0, limit), `${more} more in the board report`] : items;
}

function links(comment: ReviewComment): string {
  const order = comment.orderUrl ? link("Download the order package", comment.orderUrl) : "";
  return [order, reportLinks(comment)].filter(Boolean).join(" · ");
}

function reportLinks({ reportUrl, runUrl }: ReviewComment): string {
  const report = reportUrl && link("Open the board report", reportUrl);
  if (!runUrl) return report ?? "";
  return report
    ? [report, link("see all results of this run", runUrl)].join(" or ")
    : link("See all results of this run", runUrl);
}

function link(words: string, address: string): string {
  return `[${words}](${address})`;
}

function bullets(items: readonly string[]): string {
  return items.map((item) => `- ${item}`).join("\n");
}

const ENTITIES = new Map([...`&<>[]\\*_~|\``].map((sign) => [sign, `&#${sign.codePointAt(0)};`]));
/** GitHub looks for names, issues and addresses after it has read the entities, so only a gap stops it. */
const GAP = "&#8203;";

/** GitHub also reads a dollar sign as the start of a formula after a backslash or as an entity. */
const DOLLAR = ["span", "/span"].map((tag) => `<${tag}>`).join("$");

/** Text of a design as plain text: no mention, link, formula or markup comes out of it. */
function plain(text: string): string {
  const line = text.replaceAll(/\s+/gu, " ").trim();
  const signs = [...line];
  const short = signs.length > MAX_TEXT ? `${signs.slice(0, MAX_TEXT).join("")}…` : line;
  return short
    .replaceAll(/[&<>[\]\\*_~|`]/gu, (sign) => ENTITIES.get(sign) ?? "")
    .replaceAll("@", `@${GAP}`)
    .replaceAll(/#(?=\d)(?!\d+;)/gu, `#${GAP}`)
    .replaceAll(/\bGH-/giu, (start) => `${start.slice(0, 2)}${GAP}-`)
    .replaceAll("://", `:${GAP}//`)
    .replaceAll(/\bwww\./giu, (start) => `${start.slice(0, 3)}${GAP}.`)
    .split("$")
    .join(DOLLAR);
}
