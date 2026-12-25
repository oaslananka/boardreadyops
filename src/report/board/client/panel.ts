import type { BoardPageData, BoardPageEvidence, BoardPageGroup } from "../types.js";
import {
  changeCounts,
  changeWord,
  LEVELS,
  type Level,
  partMatches,
  partWords,
  placeWhere,
  sourceLine,
} from "../words.js";
import { accept } from "./accept.js";
import { button, el, find, findAll } from "./dom.js";
import { levelIcon } from "./icon.js";
import { type ListedPlace, listedPlaces, type PageState, type Tab } from "./state.js";

type Part = BoardPageData["parts"][number];

interface PanelActions {
  /** Chooses a place, or clears the selection. */
  choose(entry: ListedPlace | undefined): void;
  choosePart(part: Part): void;
  /** Goes to the next or the previous place of the open problem. */
  step(by: 1 | -1): void;
  /** Opens or closes a level, or limits the list to the visible side or to one kind of change. */
  filter(change: { level: Level } | { onlyThisSide: boolean } | Pick<PageState, "change">): void;
}

/** The lists beside the board. They reach every place without a mouse. */
export class Panel {
  #data: BoardPageData;
  readonly #state: PageState;
  readonly #actions: PanelActions;
  #hasBoard: boolean;
  readonly #body = find(".body");
  readonly #list = find("#list");
  #shownTab: Tab | undefined;

  constructor(data: BoardPageData, state: PageState, hasBoard: boolean, actions: PanelActions) {
    this.#data = data;
    this.#state = state;
    this.#hasBoard = hasBoard;
    this.#actions = actions;
  }

  /** Shows the result of a newer run from the next drawing on. */
  take(data: BoardPageData, hasBoard: boolean): void {
    this.#data = data;
    this.#hasBoard = hasBoard;
  }

  draw(): void {
    const { tab } = this.#state;
    for (const choice of findAll("[data-tab]")) {
      const chosen = choice.dataset.tab === tab;
      choice.setAttribute("aria-selected", String(chosen));
      choice.tabIndex = chosen ? 0 : -1;
    }
    find(".find").hidden = tab !== "parts";
    this.#list.setAttribute("aria-labelledby", `tab-${tab}`);
    // The other lists may hold nothing to focus, and then only the list itself can be scrolled with the keyboard.
    this.#list.tabIndex = tab === "problems" ? -1 : 0;
    const scroll = this.#shownTab === tab ? this.#body.scrollTop : 0;
    const focused = focusKey(document.activeElement);
    this.#list.replaceChildren(...this.#content(tab));
    this.#shownTab = tab;
    this.#body.scrollTop = scroll;
    // The list is built again after every choice. The keyboard must stay where it was.
    if (focused) this.#byKey(focused)?.focus({ preventScroll: true });
  }

  #byKey(key: string): HTMLElement | undefined {
    return findAll("#list [data-key]").find((element) => element.dataset.key === key);
  }

  #content(tab: Tab): Node[] {
    if (tab === "parts") return this.#parts();
    return tab === "checks" ? this.#checks() : this.#problems();
  }

  /** Brings the chosen place into view inside the lists. */
  revealSelection(): void {
    this.#list.querySelector(".group.open")?.scrollIntoView({ block: "nearest" });
    this.#list.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
  }

  #problems(): Node[] {
    if (this.#data.groups.length === 0) {
      return [el("p", { class: "empty" }, "No problems were found. The Checks tab shows what was covered.")];
    }
    const levels = LEVELS.flatMap(({ level, title }) => {
      const groups = this.#data.groups
        .filter((group) => group.level === level)
        .map((group) => ({ group, places: listedPlaces(group, this.#state) }))
        .filter(({ places }) => places.length > 0);
      if (groups.length === 0) return [];
      const open = this.#state.printing || !this.#state.closed.has(level);
      const heading = button(
        { "aria-expanded": String(open), "data-key": `level ${level}` },
        () => {
          this.#actions.filter({ level });
        },
        levelIcon(level),
        title,
        this.#count(groups.flatMap(({ places }) => places)),
      );
      const list = open ? groups.map(({ group, places }) => this.#group(group, places)) : [];
      return [el("h3", { class: `level l-${level}` }, heading), ...list];
    });
    if (levels.length === 0) levels.push(el("p", { class: "empty" }, this.#nothingListed()));
    const filters = [
      ...(this.#data.compared === undefined ? [] : [this.#changeFilter()]),
      ...(this.#hasBoard ? [this.#sideFilter()] : []),
    ];
    return [...filters, ...levels];
  }

  #nothingListed(): string {
    const { change, onlyThisSide } = this.#state;
    const nothingFixed = change === "fixed" ? "Nothing was fixed" : "There are no problems";
    const what = change === "new" ? "Nothing is new" : nothingFixed;
    return onlyThisSide ? `${what} on this side.` : `${what}.`;
  }

  /** The number of problems. What is fixed is not a problem any more and only counts when nothing else is listed. */
  #count(places: readonly ListedPlace[]): Node {
    const open = places.filter(({ place }) => place.change !== "fixed").length;
    const onlyFixed = this.#state.change === "fixed" ? String(places.length) : "Fixed";
    return el("span", { class: "n" }, open > 0 ? String(open) : onlyFixed);
  }

  #changeFilter(): Node {
    const counts = changeCounts(this.#data);
    const choices = [
      ["all", "All"],
      ["new", `New ${counts.new}`],
      ["fixed", `Fixed ${counts.fixed}`],
    ] as const;
    return el(
      "fieldset",
      { class: "seg changes" },
      el("legend", { class: "vh" }, `Compared with ${this.#data.compared ?? ""}`),
      ...choices.map(([change, label]) =>
        button(
          {
            "data-change": change,
            "data-key": `change ${change}`,
            "aria-pressed": String(this.#state.change === change),
          },
          () => {
            this.#actions.filter({ change });
          },
          label,
        ),
      ),
    );
  }

  #sideFilter(): Node {
    const box = el("input", { type: "checkbox", "data-key": "side filter" });
    box.checked = this.#state.onlyThisSide;
    box.addEventListener("change", () => {
      this.#actions.filter({ onlyThisSide: box.checked });
    });
    return el("label", { class: "only" }, box, "Only the side that is shown");
  }

  #group(group: BoardPageGroup, places: readonly ListedPlace[]): Node {
    const open = group === this.#state.group || this.#state.printing;
    const first = places.at(0);
    const title = button(
      { "aria-expanded": String(open), "data-key": `group ${group.level} ${group.key}` },
      () => {
        this.#actions.choose(group === this.#state.group ? undefined : first);
      },
      el("span", {}, group.title),
      this.#count(places),
    );
    const box = el("div", { class: open ? "group open" : "group" }, title);
    if (open) box.append(this.#groupDetail(group, places));
    return box;
  }

  #groupDetail(group: BoardPageGroup, places: readonly ListedPlace[]): Node {
    const detail = el("div", { class: "detail" });
    if (group.why) detail.append(el("p", { class: "why" }, group.why));
    if (group.steps.length > 0) detail.append(el("ol", {}, ...group.steps.map((step) => el("li", {}, step))));
    detail.append(ruleLine(group));
    const position = places.findIndex((entry) => entry.index === this.#state.place);
    if (places.length > 1) detail.append(this.#walk(position + 1, places.length));
    detail.append(el("div", { class: "places" }, ...places.map((entry) => this.#place(entry))));
    const chosen = group === this.#state.group ? group.places.at(this.#state.place) : undefined;
    const intended = chosen && accept(group, chosen, this.#data.unconfigured === true);
    if (intended) detail.append(intended);
    if (chosen && chosen.facts.length > 0) {
      detail.append(
        el("details", {}, el("summary", { "data-key": "facts" }, "All details of this place"), table(chosen.facts)),
      );
    }
    return detail;
  }

  #walk(position: number, count: number): Node {
    return el(
      "div",
      { class: "walk" },
      el("span", {}, `Place ${position} of ${count}`),
      button(
        { class: "btn", "data-key": "previous" },
        () => {
          this.#actions.step(-1);
        },
        "Previous",
      ),
      button(
        { class: "btn", "data-key": "next" },
        () => {
          this.#actions.step(1);
        },
        "Next",
      ),
    );
  }

  #place(entry: ListedPlace): Node {
    const chosen = entry.group === this.#state.group && entry.index === this.#state.place;
    return button(
      {
        class: "item",
        "data-key": `place ${entry.group.key} ${entry.index}`,
        ...(chosen ? { "aria-current": "true" } : {}),
      },
      () => {
        this.#actions.choose(entry);
      },
      entry.place.text,
      el("small", {}, [changeWord(entry.place), placeWhere(entry.place, this.#data.box)].filter(Boolean).join(", ")),
    );
  }

  #parts(): Node[] {
    if (this.#data.parts.length === 0) return [el("p", { class: "empty" }, "This run has no parts list.")];
    const found = this.#data.parts.filter((part) => partMatches(part, this.#state.query));
    if (found.length === 0) return [el("p", { class: "empty" }, `No part matches “${this.#state.query}”.`)];
    return found.map((part) => {
      const row = button(
        {
          class: "part",
          "data-key": `part ${part.ref}`,
          ...(part === this.#state.part ? { "aria-current": "true" } : {}),
        },
        () => {
          this.#actions.choosePart(part);
        },
        el("b", {}, part.ref),
        el("span", {}, part.value || "No value"),
        el("small", {}, partWords(part)),
      );
      row.disabled = part.x === undefined || !this.#hasBoard;
      return row;
    });
  }

  #checks(): Node[] {
    const sections: BoardPageEvidence[] = [
      { title: "Checked", rows: this.#data.checked_list },
      { title: "Not checked", rows: this.#data.not_checked },
      ...this.#data.evidence,
    ].filter((section) => section.rows.length > 0 || (section as BoardPageEvidence).links !== undefined);
    return [el("div", { class: "checks" }, ...sections.flatMap(evidence), el("p", {}, sourceLine(this.#data)))];
  }
}

function focusKey(element: Element | null): string | undefined {
  return element instanceof HTMLElement && element.closest("#list") ? element.dataset.key : undefined;
}

function ruleLine(group: BoardPageGroup): Node {
  const line = el("p", { class: "rule" }, group.key);
  if (group.link?.startsWith("https://")) {
    line.append(" ", el("a", { href: group.link, rel: "noreferrer", target: "_blank" }, "Read more about this check"));
  }
  return line;
}

function table(rows: readonly (readonly [string, string])[]): Node {
  return el("dl", {}, ...rows.flatMap(([name, value]) => [el("dt", {}, name), el("dd", {}, value)]));
}

function evidence(section: BoardPageEvidence): Node[] {
  const links = section.links?.map(([label, href]) => el("li", {}, el("a", { href }, label))) ?? [];
  return [
    el("h3", {}, section.title),
    ...(section.rows.length > 0 ? [table(section.rows)] : []),
    ...(links.length > 0 ? [el("ul", {}, ...links)] : []),
  ];
}
