import type { BoardPageData, BoardPageGroup, BoardPagePart, BoardPagePlace } from "../types.js";
import type { Level } from "../words.js";
import type { Side } from "./geometry.js";

export type Tab = "problems" | "parts" | "checks";
type View = "photo" | "layers" | "before";

/** What is chosen and shown. The drawing and the panel read it; only main.ts changes the selection. */
export interface PageState {
  side: Side;
  view: View;
  /** Somebody chose the view. Until then a photo is shown as soon as there is one. */
  viewChosen: boolean;
  tab: Tab;
  query: string;
  /** Levels whose list is closed and whose markers are hidden. */
  closed: Set<Level>;
  onlyThisSide: boolean;
  /** Limits a comparison to its new or its fixed places. */
  change: "all" | "new" | "fixed";
  group?: BoardPageGroup | undefined;
  /** Index in the places of the chosen group. */
  place: number;
  part?: BoardPagePart | undefined;
  printing: boolean;
}

export function firstState(data: BoardPageData): PageState {
  return {
    side: "front",
    view: data.photos.front ? "photo" : "layers",
    viewChosen: false,
    tab: "problems",
    query: "",
    closed: closedAtStart(data),
    onlyThisSide: false,
    change: "all",
    place: 0,
    printing: false,
  };
}

/** Notes start closed when something more important is listed, so the first view shows what matters. */
function closedAtStart(data: BoardPageData): Set<Level> {
  const listsMore = data.groups.some((group) => group.level !== "note");
  return new Set(listsMore ? ["note"] : []);
}

/** How far a place may move between two runs and still be the same one. */
const SAME_PLACE_MM = 2;

/** The selection and the filters of an open page for the result of a newer run. */
export function keptState(state: PageState, data: BoardPageData): PageState {
  const group = data.groups.find(({ key, level }) => key === state.group?.key && level === state.group.level);
  const place = group && samePlace(state.group?.places.at(state.place), group.places);
  return {
    ...state,
    view: data.photos.front && !state.viewChosen ? "photo" : state.view,
    group: place === undefined ? undefined : group,
    place: place ?? 0,
    part: data.parts.find((part) => part.ref === state.part?.ref),
  };
}

/** Index of the place that was chosen before, or undefined when it is gone. */
function samePlace(old: BoardPagePlace | undefined, places: readonly BoardPagePlace[]): number | undefined {
  if (!old) return undefined;
  const same = places.findIndex((place) => place.text === old.text && place.x === old.x && place.y === old.y);
  if (same >= 0) return same;
  const nearest = places
    .map((place, index) => ({ index, distance: distance(place, old) }))
    .sort((a, b) => a.distance - b.distance)
    .at(0);
  return nearest && nearest.distance <= SAME_PLACE_MM ? nearest.index : undefined;
}

function distance(a: BoardPagePlace, b: BoardPagePlace): number {
  if (a.x === undefined || a.y === undefined || b.x === undefined || b.y === undefined || a.side !== b.side) {
    return Number.POSITIVE_INFINITY;
  }
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export interface ListedPlace {
  group: BoardPageGroup;
  place: BoardPagePlace;
  index: number;
}

function onSide(place: BoardPagePlace, side: Side): boolean {
  return place.side === "both" || place.side === side;
}

function hasChange(place: BoardPagePlace, { change }: PageState): boolean {
  return change === "all" || place.change === change;
}

/** The places of a group that the list shows. */
export function listedPlaces(group: BoardPageGroup, state: PageState): ListedPlace[] {
  return group.places
    .map((place, index) => ({ group, place, index }))
    .filter(({ place }) => hasChange(place, state) && (!state.onlyThisSide || onSide(place, state.side)));
}

/** The places with a marker on the visible side. The chosen place always has one. */
export function markedPlaces(data: BoardPageData, state: PageState): ListedPlace[] {
  const order = ["note", "look", "block"];
  return data.groups
    .filter((group) => !state.closed.has(group.level))
    .flatMap((group) => group.places.map((place, index) => ({ group, place, index })))
    .filter(({ place }) => place.x !== undefined && place.y !== undefined && hasChange(place, state))
    .filter((entry) => onSide(entry.place, state.side) || isChosen(entry, state))
    .sort((a, b) => order.indexOf(a.group.level) - order.indexOf(b.group.level));
}

export function isChosen(entry: ListedPlace, state: PageState): boolean {
  return entry.group === state.group && entry.index === state.place;
}

/** The point that the rulers measure. */
export function measuredPoint(state: PageState): { x: number; y: number } | undefined {
  const chosen = state.part ?? state.group?.places.at(state.place);
  return chosen?.x === undefined || chosen.y === undefined ? undefined : { x: chosen.x, y: chosen.y };
}
