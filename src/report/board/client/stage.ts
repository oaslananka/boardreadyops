import type { BoardPageData } from "../types.js";
import { button, el, find, findAll, svg } from "./dom.js";
import {
  between,
  type Camera,
  centreOn,
  type Frame,
  fitCamera,
  fitScale,
  limitScale,
  rulerTicks,
  type Side,
  seenX,
  type Tick,
  toScreen,
  travelTime,
  turned,
  zoomAt,
} from "./geometry.js";
import { levelIcon } from "./icon.js";
import type { Layers } from "./layers.js";
import { isChosen, type ListedPlace, markedPlaces, measuredPoint, type PageState } from "./state.js";

/** Pixels per millimetre at which the drawing is laid out. The camera scales it from there. */
const LAYOUT_SCALE = 24;
const RING_PX = 17;
const RULER_PX = 26;
type Box = NonNullable<BoardPageData["box"]>;

export interface BoardArea {
  box: Box;
  region: Box;
}

interface StageActions {
  choose(entry: ListedPlace): void;
}

/** The board between its rulers: picture, markers, measuring lines and camera. */
export class Stage {
  readonly #data: BoardPageData;
  readonly #area: BoardArea;
  readonly #state: PageState;
  readonly #layers: Layers;
  readonly #actions: StageActions;
  readonly #stage = find(".stage");
  readonly #world = find(".world");
  readonly #face = find(".face");
  readonly #pins = find(".pins");
  readonly #marks = find<SVGSVGElement>(".marks");
  readonly #grid = find<SVGSVGElement>(".grid");
  readonly #tagX = find(".tag.tx");
  readonly #tagY = find(".tag.ty");
  readonly #calm = matchMedia("(prefers-reduced-motion: reduce)");
  #pinPlaces: { element: HTMLElement; x: number; y: number }[] = [];
  #camera: Camera = { k: 10, tx: 0, ty: 0 };
  #goal: Camera | undefined;
  #travel = 0;
  #frameRequest = 0;

  constructor(
    data: BoardPageData,
    area: BoardArea,
    state: PageState,
    layers: Layers,
    actions: StageActions,
    camera?: Camera,
  ) {
    this.#data = data;
    this.#area = area;
    this.#state = state;
    this.#layers = layers;
    this.#actions = actions;
    if (camera) this.#camera = camera;
    this.#world.style.width = `${area.region[2] * LAYOUT_SCALE}px`;
    this.#world.style.height = `${area.region[3] * LAYOUT_SCALE}px`;
  }

  /** Where the camera is, or where it is going. */
  get camera(): Camera {
    return this.#goal ?? this.#camera;
  }

  get #frame(): Frame {
    return { width: this.#stage.clientWidth, height: this.#stage.clientHeight };
  }

  /** Draws everything again after the side, the view, a layer or the selection changed. */
  draw(): void {
    this.#drawFace();
    this.#drawTools();
    this.drawPins();
  }

  #drawFace(): void {
    const photo = this.#photo(this.#state.view);
    if (photo) {
      const [x, y, width, height] = photo.rect;
      const picture = el("img", { src: photo.src, alt: "" });
      picture.style.left = `${(x - this.#area.region[0]) * LAYOUT_SCALE}px`;
      picture.style.top = `${(y - this.#area.region[1]) * LAYOUT_SCALE}px`;
      picture.style.width = `${width * LAYOUT_SCALE}px`;
      picture.style.height = `${height * LAYOUT_SCALE}px`;
      this.#face.replaceChildren(picture);
      return;
    }
    const sheet = this.#state.side === "back" ? "sheet back" : "sheet";
    const body = svg("svg", { viewBox: this.#area.region.join(" "), class: sheet });
    if (this.#data.outline) body.append(svg("path", { class: "board-body", d: this.#data.outline }));
    const pictures = this.#layers
      .pictures(this.#state.side, !this.#data.outline)
      .map(({ key, url }) => el("img", { src: url, alt: "", class: key === "Mask" ? `${sheet} thin` : sheet }));
    this.#face.replaceChildren(body, ...pictures);
  }

  #drawTools(): void {
    const { side, view } = this.#state;
    for (const choice of findAll("[data-side]")) {
      choice.setAttribute("aria-pressed", String(choice.dataset.side === side));
    }
    for (const choice of findAll("[data-view]")) {
      choice.setAttribute("aria-pressed", String(choice.dataset.view === view));
      choice.hidden = !this.canShow(viewOf(choice.dataset.view));
    }
    const { before } = this.#data;
    const tag = find(".before-tag");
    tag.hidden = view !== "before";
    tag.textContent = before ? `Before this change: ${before.name}` : "";
    // Without any photo there is nothing to choose.
    find(".view").hidden = !this.#data.photos.front && !this.#data.photos.back;
    const legend = find(".legend");
    legend.hidden = view !== "layers" || !this.#layers.any;
    legend.replaceChildren(
      el("legend", { class: "vh" }, "Layers"),
      ...this.#layers.legend(side).map((row) => {
        const box = el("input", { type: "checkbox", "data-key": `layer ${row.key}` });
        box.checked = row.shown;
        box.addEventListener("change", () => {
          this.#layers.toggle(row.key);
          this.#drawFace();
        });
        const label = el("label", {}, box, row.title);
        label.style.setProperty("--c", row.colour);
        return label;
      }),
    );
  }

  /** Whether there is a picture of this kind for the visible side. */
  canShow(view: PageState["view"]): boolean {
    return view === "layers" || this.#photo(view) !== undefined;
  }

  /** The photo of the visible side that this view shows, if it shows one. */
  #photo(view: PageState["view"]): BoardPageData["photos"]["front"] {
    if (view === "layers") return undefined;
    const photos = view === "before" ? this.#data.before?.photos : this.#data.photos;
    return photos?.[this.#state.side];
  }

  drawPins(): void {
    const dimmed = this.#state.group !== undefined || this.#state.part !== undefined;
    this.#pinPlaces = markedPlaces(this.#data, this.#state).map((entry) => {
      const chosen = isChosen(entry, this.#state);
      const classes = ["pin", `l-${entry.group.level}`];
      if (entry.place.change === "fixed") classes.push("fixed");
      if (chosen) classes.push("on");
      else if (dimmed && entry.group !== this.#state.group) classes.push("dim");
      const element = button(
        { class: classes.join(" "), tabindex: "-1", "aria-hidden": "true", title: entry.group.title },
        () => {
          this.#actions.choose(entry);
        },
        levelIcon(entry.group.level),
      );
      return { element, x: entry.place.x ?? 0, y: entry.place.y ?? 0 };
    });
    this.#pins.replaceChildren(...this.#pinPlaces.map((pin) => pin.element));
    this.#place();
  }

  /** Puts the picture, the markers and the rulers where the camera is, at most once per frame. */
  #place(): void {
    cancelAnimationFrame(this.#frameRequest);
    this.#frameRequest = requestAnimationFrame(() => {
      if (this.#frame.width === 0) return;
      const { k, tx, ty } = this.#camera;
      const [left, top] = this.#area.region;
      this.#world.style.transform = `translate(${left * k + tx}px,${top * k + ty}px) scale(${k / LAYOUT_SCALE})`;
      for (const pin of this.#pinPlaces) {
        const at = this.#onScreen(pin);
        pin.element.style.transform = `translate(${at.x}px,${at.y}px)`;
      }
      this.#drawRulers();
      this.#drawMeasure();
    });
  }

  #onScreen(point: { x: number; y: number }): { x: number; y: number } {
    return toScreen(point, this.#camera, this.#state.side, this.#area.box);
  }

  #drawRulers(): void {
    const { width, height } = this.#frame;
    const [left, top] = this.#area.box;
    const zero = this.#onScreen({ x: left, y: top });
    const across = rulerTicks(zero.x, this.#camera.k, width, this.#state.side === "back");
    const down = rulerTicks(zero.y, this.#camera.k, height);
    find(".ruler.x").replaceChildren(ruler(across, "x"));
    find(".ruler.y").replaceChildren(ruler(down, "y"));
    this.#grid.replaceChildren(
      ...across.filter(isMain).map(({ at }) => svg("line", { x1: at, x2: at, y1: 0, y2: height })),
      ...down.filter(isMain).map(({ at }) => svg("line", { y1: at, y2: at, x1: 0, x2: width })),
    );
  }

  /** Lines from the chosen place to both rulers, with its distance from the front left corner. */
  #drawMeasure(): void {
    const point = measuredPoint(this.#state);
    this.#tagX.hidden = point === undefined;
    this.#tagY.hidden = point === undefined;
    if (!point) {
      this.#marks.replaceChildren();
      return;
    }
    const { width, height } = this.#frame;
    const { x, y } = this.#onScreen(point);
    const lines = [
      { x1: 0, x2: x - RING_PX, y1: y, y2: y },
      { x1: x + RING_PX, x2: width, y1: y, y2: y },
      { x1: x, x2: x, y1: 0, y2: y - RING_PX },
      { x1: x, x2: x, y1: y + RING_PX, y2: height },
    ];
    const ring = { cx: x, cy: y, r: RING_PX };
    this.#marks.replaceChildren(
      ...["under", "over"].flatMap((layer) => [
        ...lines.map((line) => svg("line", { ...line, class: layer })),
        svg("circle", { ...ring, class: layer }),
      ]),
    );
    const [left, top] = this.#area.box;
    this.#tagX.textContent = (point.x - left).toFixed(2);
    this.#tagX.style.left = `${x}px`;
    this.#tagY.textContent = (point.y - top).toFixed(2);
    this.#tagY.style.top = `${y}px`;
  }

  #jump(camera: Camera): void {
    this.#camera = camera;
    this.#place();
  }

  stop(): void {
    cancelAnimationFrame(this.#travel);
    this.#goal = undefined;
  }

  #fly(to: Camera): void {
    const frame = this.#frame;
    if (frame.width === 0) return;
    this.stop();
    if (this.#calm.matches) {
      this.#jump(to);
      return;
    }
    this.#goal = to;
    const from = this.#camera;
    const time = travelTime(from, to, frame);
    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / time);
      this.#jump(between(from, to, 1 - (1 - progress) ** 3, frame));
      if (progress < 1) this.#travel = requestAnimationFrame(step);
      else this.#goal = undefined;
    };
    this.#travel = requestAnimationFrame(step);
  }

  showAll(instantly = false): void {
    const camera = fitCamera(this.#frame, this.#area.box);
    if (instantly) this.#jump(camera);
    else this.#fly(camera);
  }

  /** Follows a change of the window. Without a selection the whole board stays in view. */
  resized(): void {
    if (measuredPoint(this.#state)) this.#place();
    else this.showAll(true);
  }

  drag(dx: number, dy: number): void {
    this.#jump({ ...this.#camera, tx: this.#camera.tx + dx, ty: this.#camera.ty + dy });
  }

  zoom(factor: number, at?: { x: number; y: number }, smoothly = false): void {
    const frame = this.#frame;
    const middle = { x: frame.width / 2, y: frame.height / 2 };
    const camera = zoomAt(this.#camera, factor, at ?? middle, frame, this.#area.box);
    if (smoothly) this.#fly(camera);
    else this.#jump(camera);
  }

  /** Turns the board over and keeps the same place in the middle. */
  turn(side: Side): void {
    if (side === this.#state.side) return;
    const { camera } = this;
    this.stop();
    this.#camera = turned(camera, this.#frame, this.#area.box);
    this.#state.side = side;
    // A side without an earlier picture shows the board of now.
    if (this.#state.view === "before" && !this.canShow("before")) this.#state.view = "photo";
    if (!this.canShow(this.#state.view)) this.#state.view = "layers";
    this.draw();
    if (this.#calm.matches) return;
    this.#face.classList.remove("flip");
    this.#face.style.setProperty("--from", side === "back" ? "-90deg" : "90deg");
    // Reading the size starts the animation again when the board is turned twice in a row.
    if (this.#face.offsetWidth >= 0) this.#face.classList.add("flip");
  }

  /** Shows the chosen place, on the other side of the board if necessary. */
  goToSelection(): void {
    const point = measuredPoint(this.#state);
    if (!point) {
      this.#place();
      return;
    }
    const side = (this.#state.part ?? this.#state.group?.places.at(this.#state.place))?.side;
    if (side === "front" || side === "back") this.turn(side);
    const { box } = this.#area;
    const near = Math.max(this.#camera.k, fitScale(this.#frame, box) * 3.2);
    const seen = { x: seenX(point.x, this.#state.side, box), y: point.y };
    this.#fly(centreOn(seen, limitScale(near, this.#frame, box), this.#frame));
  }
}

export function viewOf(name: string | undefined): PageState["view"] {
  return name === "photo" || name === "before" ? name : "layers";
}

function isMain(tick: Tick): boolean {
  return tick.label !== undefined;
}

function ruler(ticks: readonly Tick[], axis: "x" | "y"): SVGSVGElement {
  const drawing = svg("svg");
  for (const { at, label } of ticks) {
    const start = label === undefined ? RULER_PX - 6 : RULER_PX - 11;
    const line =
      axis === "x" ? { x1: at, x2: at, y1: start, y2: RULER_PX } : { y1: at, y2: at, x1: start, x2: RULER_PX };
    drawing.append(svg("line", { ...line, class: label === undefined ? "minor" : "main" }));
    if (label === undefined) continue;
    const text = svg(
      "text",
      axis === "x" ? { x: at + 4, y: 12 } : { x: 12, y: at - 4, transform: `rotate(-90 12 ${at - 4})` },
    );
    text.textContent = label;
    drawing.append(text);
  }
  return drawing;
}
