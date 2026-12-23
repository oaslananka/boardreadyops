import type { BoardPageData, BoardPageGroup, BoardPagePart, BoardPagePlace } from "../types.js";
import type { Level } from "../words.js";
import type { Side } from "./geometry.js";

export type Tab = "problems" | "parts" | "checks";
type View = "photo" | "layers";

/** What is chosen and shown. The drawing and the panel read it; only main.ts changes the selection. */
export interface PageState {
  side: Side;
  view: View;
  tab: Tab;
  query: string;
  /** Levels whose list is closed and whose markers are hidden. */
  closed: Set<Level>;
  onlyThisSide: boolean;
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
    tab: "problems",
    query: "",
    closed: new Set(),
    onlyThisSide: false,
    place: 0,
    printing: false,
  };
}

export interface ListedPlace {
  group: BoardPageGroup;
  place: BoardPagePlace;
  index: number;
}

function onSide(place: BoardPagePlace, side: Side): boolean {
  return place.side === "both" || place.side === side;
}

/** The places of a group that the list shows. */
export function listedPlaces(group: BoardPageGroup, state: PageState): ListedPlace[] {
  return group.places
    .map((place, index) => ({ group, place, index }))
    .filter((entry) => !state.onlyThisSide || onSide(entry.place, state.side));
}

/** The places with a marker on the visible side. The chosen place always has one. */
export function markedPlaces(data: BoardPageData, state: PageState): ListedPlace[] {
  const order = ["note", "look", "block"];
  return data.groups
    .filter((group) => !state.closed.has(group.level))
    .flatMap((group) => group.places.map((place, index) => ({ group, place, index })))
    .filter(({ place }) => place.x !== undefined && place.y !== undefined)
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
