import type { BoardPageData } from "../types.js";
import { answer, boardFacts, changeWord } from "../words.js";
import { el, find, findAll } from "./dom.js";
import type { Camera, Side } from "./geometry.js";
import { listenToPointers } from "./input.js";
import { Layers } from "./layers.js";
import { Panel } from "./panel.js";
import { type BoardArea, Stage, viewOf } from "./stage.js";
import { firstState, keptState, type ListedPlace, listedPlaces, type PageState, type Tab } from "./state.js";

const ZOOM_STEP = 1.6;

export class Page {
  #data: BoardPageData;
  #layers: Layers;
  #stage: Stage | undefined;
  readonly #state: PageState;
  readonly #panel: Panel;
  readonly #keys = find<HTMLDialogElement>("dialog");
  readonly #say = find("#say");

  constructor(data: BoardPageData) {
    this.#data = data;
    this.#state = firstState(data);
    this.#layers = new Layers(data.layers);
    this.#stage = this.#newStage();
    this.#panel = new Panel(data, this.#state, this.#stage !== undefined, {
      choose: (entry) => {
        this.#choose(entry);
      },
      choosePart: (part) => {
        this.#state.part = part;
        this.#state.group = undefined;
        this.#show(true);
      },
      step: (by) => {
        this.#step(by);
      },
      filter: (change) => {
        this.#filter(change);
      },
    });
  }

  start(): void {
    this.#fillHeader();
    this.#listenToControls();
    this.#listenToKeys();
    this.#panel.draw();
    this.#stage?.draw();
    const board = find(".stage");
    const movable = {
      stop: () => this.#stage?.stop(),
      drag: (dx: number, dy: number) => this.#stage?.drag(dx, dy),
      zoom: (...change: Parameters<Stage["zoom"]>) => this.#stage?.zoom(...change),
    };
    listenToPointers(board, movable, () => {
      if (this.#state.group || this.#state.part) this.#choose(undefined, false);
    });
    new ResizeObserver(() => {
      this.#stage?.resized();
    }).observe(board);
  }

  /** Shows the result of a newer run. The camera, the filters and the selection stay. */
  update(data: BoardPageData): void {
    const chosen = this.#state.group ?? this.#state.part;
    const layers = new Layers(data.layers);
    layers.replace(this.#layers);
    this.#data = data;
    this.#layers = layers;
    Object.assign(this.#state, keptState(this.#state, data));
    this.#stage?.stop();
    this.#stage = this.#newStage(this.#stage?.camera);
    if (this.#stage && !this.#stage.canShow(this.#state.view)) this.#state.view = "layers";
    this.#panel.take(data, this.#stage !== undefined);
    this.#fillHeader();
    this.#stage?.draw();
    this.#panel.draw();
    if (chosen && !this.#state.group && !this.#state.part) {
      this.#say.textContent = "The chosen problem is no longer found.";
    }
  }

  #newStage(camera?: Camera): Stage | undefined {
    const area = drawnArea(this.#data, this.#layers);
    if (!area) return undefined;
    const choose = (entry: ListedPlace) => {
      this.#state.tab = "problems";
      this.#choose(entry, false);
    };
    return new Stage(this.#data, area, this.#state, this.#layers, { choose }, camera);
  }

  #fillHeader(): void {
    const hasBoard = this.#stage !== undefined;
    document.body.classList.toggle("no-board", !hasBoard);
    // A key that does nothing in this report is not offered.
    for (const entry of findAll("[data-before]")) entry.hidden = !this.#data.before;
    find("h1").textContent = this.#data.project;
    find(".facts").replaceChildren(...boardFacts(this.#data).map((fact) => el("span", {}, fact)));
    const { tone, title, text } = answer(this.#data, hasBoard);
    find(".answer").className = `answer ${tone}`;
    find(".answer h2").textContent = title;
    find(".answer p").textContent = text;
  }

  /** Chooses a place. Without travel the camera stays, because the place was chosen on the board. */
  #choose(entry: ListedPlace | undefined, travel = true): void {
    this.#state.group = entry?.group;
    this.#state.place = entry?.index ?? 0;
    this.#state.part = undefined;
    if (entry) this.#state.closed.delete(entry.group.level);
    this.#show(travel);
    if (!entry) return;
    const change = changeWord(entry.place).toLowerCase();
    const title = [entry.group.title, change, `${entry.index + 1} of ${entry.group.places.length}`];
    this.#say.textContent = `${title.filter(Boolean).join(", ")}. ${entry.place.text}`;
  }

  #show(travel: boolean): void {
    this.#stage?.drawPins();
    this.#panel.draw();
    if (travel) {
      if (this.#state.group || this.#state.part) this.#stage?.goToSelection();
      else this.#stage?.showAll();
    }
    this.#panel.revealSelection();
  }

  #step(by: 1 | -1): void {
    this.#state.tab = "problems";
    const group = this.#state.group ?? this.#data.groups.find((entry) => listedPlaces(entry, this.#state).length > 0);
    if (!group) return;
    const places = listedPlaces(group, this.#state);
    const position = places.findIndex((entry) => group === this.#state.group && entry.index === this.#state.place);
    const next = position < 0 ? 0 : (position + by + places.length) % places.length;
    const entry = places.at(next);
    if (entry) this.#choose(entry);
  }

  #filter(change: Parameters<ConstructorParameters<typeof Panel>[3]["filter"]>[0]): void {
    const { closed } = this.#state;
    if ("onlyThisSide" in change) this.#state.onlyThisSide = change.onlyThisSide;
    else if ("change" in change) this.#state.change = change.change;
    else if (!closed.delete(change.level)) closed.add(change.level);
    this.#dropHiddenSelection();
    this.#stage?.drawPins();
    this.#panel.draw();
  }

  /** A place that the filters hide cannot stay chosen. */
  #dropHiddenSelection(): void {
    const { group, place, closed } = this.#state;
    if (!group) return;
    const listed = listedPlaces(group, this.#state).some((entry) => entry.index === place);
    if (!listed || closed.has(group.level)) this.#state.group = undefined;
  }

  #turn(side: Side): void {
    this.#stage?.turn(side);
    this.#dropHiddenSelection();
    this.#stage?.drawPins();
    this.#panel.draw();
  }

  #look(view: PageState["view"]): void {
    if (!this.#stage?.canShow(view)) return;
    this.#state.view = view;
    this.#state.viewChosen = true;
    this.#stage.draw();
  }

  #open(tab: Tab): void {
    this.#state.tab = tab;
    this.#panel.draw();
  }

  #zoom(direction: string | undefined): void {
    if (direction === "in") this.#stage?.zoom(ZOOM_STEP, undefined, true);
    else if (direction === "out") this.#stage?.zoom(1 / ZOOM_STEP, undefined, true);
    else this.#stage?.showAll();
  }

  #listenToControls(): void {
    for (const control of findAll("[data-side]")) {
      control.addEventListener("click", () => {
        this.#turn(control.dataset.side === "back" ? "back" : "front");
      });
    }
    for (const control of findAll("[data-view]")) {
      control.addEventListener("click", () => {
        this.#look(viewOf(control.dataset.view));
      });
    }
    for (const control of findAll("[data-zoom]")) {
      control.addEventListener("click", () => {
        this.#zoom(control.dataset.zoom);
      });
    }
    const search = find<HTMLInputElement>(".find input");
    search.addEventListener("input", () => {
      this.#state.query = search.value;
      this.#panel.draw();
    });
    find(".keys").addEventListener("click", () => {
      this.#keys.showModal();
    });
    find(".theme").addEventListener("click", switchTheme);
    addEventListener("beforeprint", () => {
      this.#print(true);
    });
    addEventListener("afterprint", () => {
      this.#print(false);
    });
    this.#listenToTabs();
  }

  /** On paper every problem is open. */
  #print(printing: boolean): void {
    this.#state.printing = printing;
    this.#panel.draw();
  }

  #listenToTabs(): void {
    const tabs = findAll("[data-tab]");
    for (const [index, tab] of tabs.entries()) {
      tab.addEventListener("click", () => {
        this.#open(toTab(tab.dataset.tab));
      });
      tab.addEventListener("keydown", (event) => {
        const target = tabTarget(event.key, index, tabs.length);
        if (target === undefined) return;
        event.preventDefault();
        const next = tabs.at(target);
        next?.click();
        next?.focus();
      });
    }
  }

  #listenToKeys(): void {
    const actions = new Map<string, () => void>([
      [
        "j",
        () => {
          this.#step(1);
        },
      ],
      [
        "k",
        () => {
          this.#step(-1);
        },
      ],
      [
        "f",
        () => {
          this.#turn(this.#state.side === "front" ? "back" : "front");
        },
      ],
      [
        "b",
        () => {
          this.#look(this.#state.view === "before" ? "photo" : "before");
        },
      ],
      [
        "l",
        () => {
          this.#look(this.#state.view === "photo" ? "layers" : "photo");
        },
      ],
      [
        "+",
        () => {
          this.#zoom("in");
        },
      ],
      [
        "=",
        () => {
          this.#zoom("in");
        },
      ],
      [
        "-",
        () => {
          this.#zoom("out");
        },
      ],
      [
        "0",
        () => {
          this.#zoom("fit");
        },
      ],
      [
        "?",
        () => {
          this.#keys.showModal();
        },
      ],
      [
        "Escape",
        () => {
          this.#choose(undefined);
        },
      ],
      [
        "/",
        () => {
          this.#open("parts");
          find(".find input").focus();
        },
      ],
    ]);
    addEventListener("keydown", (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || this.#keys.open || isTyping(event)) return;
      const action = actions.get(event.key);
      if (!action) return;
      event.preventDefault();
      action();
    });
  }
}

/** The board needs its size and something to look at. Without them only the lists are shown. */
function drawnArea(data: BoardPageData, layers: Layers): BoardArea | undefined {
  const { box, region } = data;
  if (!box || !region) return undefined;
  const visible = data.outline !== "" || data.photos.front || data.photos.back || layers.any;
  return visible ? { box, region } : undefined;
}

function toTab(name: string | undefined): Tab {
  return name === "parts" || name === "checks" ? name : "problems";
}

function tabTarget(key: string, index: number, count: number): number | undefined {
  if (key === "ArrowRight") return (index + 1) % count;
  if (key === "ArrowLeft") return index - 1;
  if (key === "Home") return 0;
  return key === "End" ? count - 1 : undefined;
}

function isTyping(event: KeyboardEvent): boolean {
  const { target } = event;
  if (!(target instanceof HTMLInputElement) || target.type === "checkbox") return false;
  if (event.key === "Escape") target.blur();
  return true;
}

function switchTheme(): void {
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = dark ? "light" : "dark";
}
