import type { BoardPageData, BoardPageGroup, BoardPagePart, BoardPagePlace } from "./types.js";

export type Level = BoardPageGroup["level"];

export const LEVELS: readonly { level: Level; title: string; shape: string }[] = [
  { level: "block", title: "Fix before ordering", shape: "M6 0 12 6 6 12 0 6Z" },
  { level: "look", title: "Look at these", shape: "M6 .5 12 11.5H0Z" },
  { level: "note", title: "Good to know", shape: "M6 0A6 6 0 1 1 6 12 6 6 0 0 1 6 0Z" },
];

export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/** The places of a group that are a problem now. */
export function openPlaces(group: BoardPageGroup): BoardPagePlace[] {
  return group.places.filter((place) => place.change !== "fixed");
}

/** How many problems the comment lists in full, and so how far the rings in its picture are numbered. */
export const SHOWN_PROBLEMS = 5;

/** The problems that block an order, in the order the comment lists them: new ones first. */
export function blockingGroups(data: Pick<BoardPageData, "groups">): BoardPageGroup[] {
  const hasNew = (group: BoardPageGroup) => group.places.some((place) => place.change === "new");
  return data.groups
    .filter((group) => group.level === "block" && openPlaces(group).length > 0)
    .sort((left, right) => Number(hasNew(right)) - Number(hasNew(left)));
}

const FINDING_THE_PLACE = /Rules Checker and click the violation/u;

/** The step that changes the design. KiCad help starts with how to find the place, which the reader already has. */
export function fixStep(steps: readonly string[]): string | undefined {
  return steps.find((step) => !FINDING_THE_PLACE.test(step)) ?? steps.at(0);
}

export type ChangeCounts = Record<NonNullable<BoardPagePlace["change"]>, number>;

/** How many places are new, fixed and the same as in the earlier result. */
export function changeCounts(data: Pick<BoardPageData, "groups">): ChangeCounts {
  const places = data.groups.flatMap((group) => group.places);
  const count = (change: keyof ChangeCounts) => places.filter((place) => place.change === change).length;
  return { new: count("new"), fixed: count("fixed"), unchanged: count("unchanged") };
}

export interface Answer {
  /** Colour of the headline: red, green, or neutral when the answer is open. */
  tone: "block" | "clear" | "open";
  title: string;
  text: string;
}

/** The first thing on the page: can this board be ordered? */
export function answer(data: BoardPageData, hasBoard: boolean): Answer {
  const blocking = blockingGroups(data);
  const missing = data.missing.length > 0 ? `Could not be checked: ${data.missing.join(", ")}.` : "";
  if (blocking.length > 0) {
    const places = blocking.reduce((sum, group) => sum + openPlaces(group).length, 0);
    const onBoard = hasBoard && blocking.some((group) => openPlaces(group).some((place) => place.x !== undefined));
    const next = onBoard ? "Choose one to see it on the board." : "Choose one for the details.";
    return {
      tone: "block",
      title: `${plural(blocking.length, "problem")} to fix before you order`,
      text: [`${blocking.length === 1 ? "It appears" : "They appear"} in ${plural(places, "place")}. ${next}`, missing]
        .filter(Boolean)
        .join(" "),
    };
  }
  if (missing) {
    return {
      tone: "open",
      title: "Not fully checked",
      text: `${missing} The other checks found nothing that blocks an order.`,
    };
  }
  return { tone: "clear", title: "Nothing found that blocks an order", text: coverage(data) };
}

function coverage(data: BoardPageData): string {
  const ran = data.checked_list.length;
  const left = data.not_checked.length;
  if (ran === 0) return "The Checks tab shows what was covered.";
  if (left === 0) return `${plural(ran, "check")} ran.`;
  return `${plural(ran, "check")} ran, ${left} did not. The Checks tab says which.`;
}

export function boardFacts(data: BoardPageData): string[] {
  return [
    data.size ? `${data.size[0].toFixed(1)} × ${data.size[1].toFixed(1)} mm` : "",
    data.copper ? plural(data.copper, "copper layer") : "",
    data.parts.length > 0 ? plural(data.parts.length, "part") : "",
    data.revision ? `Revision ${data.revision}` : "",
    `Checked ${data.checked}`,
  ].filter(Boolean);
}

/** What made this report, and what it is not. */
export function sourceLine(data: BoardPageData): string {
  const tools = [data.kicad ? `KiCad ${data.kicad}` : "", `BoardReadyOps ${data.tool}`].filter(Boolean).join(" and ");
  return `Made with ${tools}. This report does not replace the manufacturer's own check.`;
}

/** The change of a place since the earlier result, when there is something to say. */
export function changeWord({ change }: BoardPagePlace): string {
  if (change === "new") return "New";
  return change === "fixed" ? "Fixed" : "";
}

const SIDES = { front: "Front", back: "Back", both: "Both sides" };

export function placeWhere(place: BoardPagePlace, box: BoardPageData["box"]): string {
  if (place.x === undefined || place.y === undefined) {
    const source = place.sheet === undefined ? place.file : sheetWords(place.sheet);
    return [source, place.value].filter(Boolean).join(", ");
  }
  const [left, top] = box ?? [0, 0];
  const position = `${(place.x - left).toFixed(2)} × ${(place.y - top).toFixed(2)} mm`;
  return [layerWords(place), position, place.value].filter(Boolean).join(", ");
}

function sheetWords(sheet: string): string {
  return `Schematic sheet ${sheet === "/" ? "(main)" : sheet}`;
}

function layerWords(place: BoardPagePlace): string {
  const { layer } = place;
  if (layer === "Edge.Cuts") return "Board edge";
  if (layer && !/^[FB]\./u.test(layer)) return layer.replace(/\.Cu$/u, " copper");
  return SIDES[place.side ?? "both"];
}

export function partWords(part: BoardPagePart): string {
  const side = part.side ?? "not on the board";
  return [part.fp, part.mpn || "no part number", part.dnp ? "not fitted" : "", side].filter(Boolean).join(", ");
}

export function partMatches(part: BoardPagePart, query: string): boolean {
  const wanted = query.trim().toLowerCase();
  return [part.ref, part.value, part.fp, part.mpn].join(" ").toLowerCase().includes(wanted);
}
