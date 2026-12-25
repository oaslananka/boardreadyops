// @vitest-environment happy-dom
import page from "virtual:board-report-page";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Layers, tinted } from "../../../../src/report/board/client/layers.js";
import { Page } from "../../../../src/report/board/client/page.js";
import type { BoardPageData } from "../../../../src/report/board/types.js";
import { group, place, sampleData } from "./sample.js";

const WIDTH = 1000;
const HEIGHT = 800;
let calm = true;
let width = WIDTH;
let clock = 0;
let frames = new Map<number, FrameRequestCallback>();
let resized: (() => void) | undefined;
let listeners: [string, EventListenerOrEventListenerObject][] = [];

/** Runs animation frames 50 ms apart until the page is still. */
function settle(limit = 60): void {
  for (let round = 0; round < limit && frames.size > 0; round += 1) {
    clock += 50;
    const waiting = [...frames.values()];
    frames.clear();
    for (const run of waiting) run(clock);
  }
}

beforeEach(() => {
  calm = true;
  clock = 0;
  frames = new Map();
  let next = 0;
  vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => {
    next += 1;
    frames.set(next, run);
    return next;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduced-motion") && calm }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(run: () => void) {
        resized = run;
      }
      observe(): void {}
    },
  );
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  width = WIDTH;
  const add = window.addEventListener.bind(window);
  vi.stubGlobal("addEventListener", (type: string, run: EventListenerOrEventListenerObject) => {
    listeners.push([type, run]);
    add(type, run);
  });
});

afterEach(() => {
  for (const [type, run] of listeners) window.removeEventListener(type, run);
  listeners = [];
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("data-theme");
  document.body.className = "";
});

function open(data: BoardPageData = sampleData()): Page {
  document.body.innerHTML = page.body;
  // The simulated browser has no layout.
  Object.defineProperties(get(".stage"), {
    clientWidth: { get: () => width },
    clientHeight: { get: () => HEIGHT },
  });
  const opened = new Page(data);
  opened.start();
  resized?.();
  settle();
  return opened;
}

function get(selector: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`${selector} is missing`);
  return found;
}

const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const texts = (selector: string) => all(selector).map((element) => element.textContent);

function click(selector: string): void {
  get(selector).click();
  settle();
}

function press(key: string, target: EventTarget = document.body, more: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more });
  target.dispatchEvent(event);
  settle();
  return event;
}

function pointer(type: string, id: number, x: number, y: number, target = get(".stage")): void {
  target.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true }));
  settle();
}

function pinPosition(element: HTMLElement): [number, number] {
  const [x = Number.NaN, y = Number.NaN] = (element.style.transform.match(/-?[\d.]+/gu) ?? []).map(Number);
  return [x, y];
}

const pressed = (selector: string) => get(selector).getAttribute("aria-pressed") === "true";
const worldScale = () => Number(/scale\(([\d.]+)\)/u.exec(get(".world").style.transform)?.[1]);

describe("board report page", () => {
  it("shows the board, the answer and the problems by level", () => {
    open();
    expect(get("h1").textContent).toBe("Main board");
    expect(texts(".facts span")).toHaveLength(5);
    expect(get(".answer h2").textContent).toBe("1 problem to fix before you order");
    expect(get(".answer").classList.contains("block")).toBe(true);
    expect(get(".face img").getAttribute("src")).toBe("data:image/png;base64,AAAA");
    expect(texts(".level button")).toEqual(["Fix before ordering3", "Look at these1", "Good to know1"]);
    // Good to know starts closed, and a place on the back has no marker on the front.
    expect(get('[data-key="level note"]').getAttribute("aria-expanded")).toBe("false");
    expect(all(".pin")).toHaveLength(2);
    click('[data-key="level note"]');
    expect(all(".pin")).toHaveLength(3);
    expect(get(".legend").hidden).toBe(true);
    expect(texts(".ruler.x text")).toContain("0");
  });

  it("opens a problem, goes to its place and shows the measures", () => {
    open();
    click(".group > button");
    expect(get(".group.open > button").getAttribute("aria-expanded")).toBe("true");
    expect(get(".why").textContent).toContain("can short");
    expect(texts(".detail li")).toEqual(["Open the board.", "Move the track."]);
    expect(get(".rule a").getAttribute("href")).toBe("https://example.test/clearance");
    expect(get(".walk span").textContent).toBe("Place 1 of 3");
    expect(get('[aria-current="true"]').textContent).toContain("Track too close to pad 1");
    expect(get(".detail details dl").textContent).toBe("Filemain.kicad_pcb");
    expect(get(".tag.tx").textContent).toBe("10.00");
    expect(get(".tag.ty").textContent).toBe("10.00");
    expect(get("#say").textContent).toBe("Title of drc.clearance, 1 of 3. Track too close to pad 1");
    // The marker is where the measuring lines cross.
    expect(pinPosition(get(".pin.on"))[0]).toBeCloseTo(Number.parseFloat(get(".tag.tx").style.left));
    click(".group.open > button");
    expect(all(".group.open")).toHaveLength(0);
    expect(get(".tag.tx").hidden).toBe(true);
    expect(all(".marks *")).toHaveLength(0);
  });

  it("turns the board over for a place on the back and keeps the focus", () => {
    open();
    click(".group > button");
    const next = get('[data-key="next"]');
    next.focus();
    next.click();
    settle();
    expect(pressed('[data-side="back"]')).toBe(true);
    expect(get(".face img").getAttribute("src")).toBe("data:image/png;base64,BBBB");
    expect((document.activeElement as HTMLElement).dataset.key).toBe("next");
    // Both sides have the same numbers, as in KiCad.
    expect(get(".tag.tx").textContent).toBe("50.00");
    press("k");
    expect(get(".walk span").textContent).toBe("Place 1 of 3");
    press("k");
    expect(get(".walk span").textContent).toBe("Place 3 of 3");
    expect(get('[aria-current="true"] small').textContent).toBe("In1 copper, 30.00 × 30.00 mm");
  });

  it("hides the list and the markers of a level", () => {
    open();
    click(".group > button");
    click('[data-key="level block"]');
    expect(get('[data-key="level block"]').getAttribute("aria-expanded")).toBe("false");
    expect(all(".group.open")).toHaveLength(0);
    expect(all(".pin.l-block")).toHaveLength(0);
    click('[data-key="level block"]');
    expect(all(".pin.l-block")).toHaveLength(2);
    // A step with the keyboard opens the level again.
    click('[data-key="level block"]');
    press("j");
    expect(get(".group.open .n").textContent).toBe("3");
  });

  it("limits the list to the side that is shown", () => {
    open();
    const box = get('[data-key="side filter"]') as HTMLInputElement;
    box.checked = true;
    box.dispatchEvent(new Event("change"));
    settle();
    expect(texts(".level button")).toEqual(["Fix before ordering2", "Good to know1"]);
    click(".group > button");
    click('[data-side="back"]');
    // The chosen place is only on the front.
    expect(all(".group.open")).toHaveLength(0);
    expect(texts(".level button")).toEqual(["Fix before ordering2"]);
    expect((get('[data-key="side filter"]') as HTMLInputElement).checked).toBe(true);
  });

  it("says so when the shown side has no problems", () => {
    open(sampleData({ groups: [group("a", "look", [place("x", { x: 110, y: 60, side: "back" })])] }));
    const box = get('[data-key="side filter"]') as HTMLInputElement;
    box.checked = true;
    box.dispatchEvent(new Event("change"));
    expect(get("#list .empty").textContent).toBe("There are no problems on this side.");
    press("j");
    expect(all(".group.open")).toHaveLength(0);
  });

  it("shows the notes from the start when there is nothing more important", () => {
    open(sampleData({ groups: [group("a", "note", [place("x", { x: 110, y: 60, side: "front" })])] }));
    expect(get('[data-key="level note"]').getAttribute("aria-expanded")).toBe("true");
    expect(all(".pin")).toHaveLength(1);
  });

  it("opens the problem behind a marker without moving the board", () => {
    open();
    click('[data-key="level note"]');
    click('[data-tab="parts"]');
    const before = get(".world").style.transform;
    get(".pin.l-block").click();
    settle();
    expect(get('[data-tab="problems"]').getAttribute("aria-selected")).toBe("true");
    expect(all(".group.open")).toHaveLength(1);
    expect(get(".world").style.transform).toBe(before);
    expect(all(".pin.dim").length).toBeGreaterThan(0);
    pointer("pointerdown", 1, 500, 300);
    pointer("pointerup", 1, 500, 300);
    expect(all(".group.open")).toHaveLength(0);
  });

  it("switches layers on and off and draws them in the colours of the side", () => {
    open();
    press("l");
    expect(pressed('[data-view="layers"]')).toBe(true);
    expect(texts(".legend label")).toEqual(["Silkscreen", "Copper", "Solder mask openings", "Inner copper 1"]);
    expect(all(".face .board-body")).toHaveLength(1);
    expect(all(".face img")).toHaveLength(2);
    const box = get('[data-key="layer Mask"]') as HTMLInputElement;
    box.checked = true;
    box.dispatchEvent(new Event("change"));
    expect(all(".face img.thin")).toHaveLength(1);
    box.checked = false;
    box.dispatchEvent(new Event("change"));
    expect(all(".face img")).toHaveLength(2);
    press("f");
    expect(all(".face .sheet.back").length).toBeGreaterThan(0);
    click('[data-view="photo"]');
    expect(all(".face img")).toHaveLength(1);
  });

  it("falls back to the layers for a side without a photo", () => {
    const { front } = sampleData().photos;
    open(sampleData({ photos: front ? { front } : {} }));
    press("f");
    expect(pressed('[data-view="layers"]')).toBe(true);
    expect(get('[data-view="photo"]').hidden).toBe(true);
    click('[data-view="photo"]');
    expect(pressed('[data-view="layers"]')).toBe(true);
  });

  it("flips between the board now and the board before the change", () => {
    const rect: [number, number, number, number] = [90, 45, 80, 45];
    open(
      sampleData({
        before: { name: "commit 1a2b3c4", photos: { front: { src: "data:image/png;base64,CCCC", rect } } },
      }),
    );
    const picture = () => get(".face img").getAttribute("src");
    expect(get(".before-tag").hidden).toBe(true);

    click('[data-view="before"]');
    expect(picture()).toBe("data:image/png;base64,CCCC");
    expect(get(".before-tag").textContent).toBe("Before this change: commit 1a2b3c4");
    expect(get('[data-view="before"]').getAttribute("aria-pressed")).toBe("true");

    press("b");
    expect(picture()).toBe("data:image/png;base64,AAAA");
    expect(get(".before-tag").hidden).toBe(true);
    press("b");
    expect(picture()).toBe("data:image/png;base64,CCCC");

    // The back side has no earlier picture, so the board of now is shown there.
    click('[data-side="back"]');
    expect(picture()).toBe("data:image/png;base64,BBBB");
    expect(get('[data-view="before"]').hidden).toBe(true);
    expect(get(".before-tag").hidden).toBe(true);
  });

  it("offers no earlier picture when the report compares with none", () => {
    open();
    expect(get('[data-view="before"]').hidden).toBe(true);
    expect(all("[data-before]").every((entry) => entry.hidden)).toBe(true);
    press("b");
    expect(get(".face img").getAttribute("src")).toBe("data:image/png;base64,AAAA");
  });

  describe("a place that is meant to be so", () => {
    const marked = (level: "block" | "note" = "block", rest: Partial<BoardPageData> = {}) => {
      const facts: [string, string][] = [["Fingerprint", "abc123"]];
      const places = [place("Track too close", { x: 110, y: 60, side: "front", facts })];
      return sampleData({ groups: [group("drc.clearance", level, places)], ...rest });
    };
    const type = (key: string, value: string) => {
      const input = get(`[data-key="${key}"]`) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event("input"));
    };
    const lines = () => get('[data-key="waiver lines"]');
    const copy = () => get('[data-key="copy waiver"]') as HTMLButtonElement;
    const writes = (writeText: (text: string) => Promise<void>) => {
      vi.stubGlobal("navigator", { clipboard: { writeText } });
    };

    it("gets its settings lines only after a reason and a name", async () => {
      const written = vi.fn().mockResolvedValue(undefined);
      writes(written);
      open(marked());
      click(".group > button");
      expect(copy().disabled).toBe(true);
      expect(lines().hidden).toBe(true);

      type("waiver reason", "Checked with the fab");
      expect(copy().disabled).toBe(true);
      type("waiver owner", "Ada");
      expect(lines().textContent).toBe(
        'waivers:\n  - rule: "drc.clearance"\n    fingerprint: "abc123"\n    owner: "Ada"\n    reason: "Checked with the fab"\n',
      );
      copy().click();
      await vi.waitFor(() => expect(get(".accept [role=status]").textContent).toBe("Copied"));
      expect(written).toHaveBeenCalledWith(lines().textContent);
    });

    it("keeps what was typed when the list is built again", () => {
      open(marked("block", { unconfigured: true }));
      click(".group > button");
      const box = get(".accept") as HTMLDetailsElement;
      box.open = true;
      box.dispatchEvent(new Event("toggle"));
      type("waiver reason", "Meant so");
      type("waiver owner", "Ada");
      // Closing the level throws the list away; opening it again builds it anew.
      click('[data-key="level block"]');
      click('[data-key="level block"]');
      click(".group > button");
      expect((get('[data-key="waiver reason"]') as HTMLInputElement).value).toBe("Meant so");
      expect(lines().textContent).toContain("ruleProfile: first-run");
    });

    it("selects the lines when the page may not use the clipboard", async () => {
      writes(() => Promise.reject(new Error("denied")));
      open(marked());
      click(".group > button");
      type("waiver reason", "Meant so");
      type("waiver owner", "Ada");
      copy().click();
      await vi.waitFor(() =>
        expect(get(".accept [role=status]").textContent).toBe("Selected. Copy it with the keyboard."),
      );
    });

    it("is not offered for a note or without a fingerprint", () => {
      open(marked("note"));
      click(".group > button");
      expect(document.querySelector(".accept")).toBeNull();
      document.body.innerHTML = "";
      open();
      click(".group > button");
      expect(document.querySelector(".accept")).toBeNull();
    });
  });

  it("finds a part and goes to it", () => {
    open();
    press("/");
    const search = get(".find input") as HTMLInputElement;
    expect(document.activeElement).toBe(search);
    search.value = "0402";
    search.dispatchEvent(new Event("input"));
    expect(texts(".part")).toEqual(["C7No valueC_0402, no part number, not fitted, back"]);
    // Keys belong to the text field while someone types.
    press("f", search);
    expect(pressed('[data-side="front"]')).toBe(true);
    click(".part");
    expect(pressed('[data-side="back"]')).toBe(true);
    expect(get(".tag.tx").textContent).toBe("40.00");
    search.value = "nothing";
    search.dispatchEvent(new Event("input"));
    expect(get("#list .empty").textContent).toBe("No part matches “nothing”.");
    search.focus();
    press("Escape", search);
    expect(document.activeElement).not.toBe(search);
    press("Escape");
    expect(get(".tag.tx").hidden).toBe(true);
  });

  it("offers no jump to a part that is not on the board", () => {
    open();
    click('[data-tab="parts"]');
    expect(all(".part").map((part) => (part as HTMLButtonElement).disabled)).toEqual([false, false, true]);
  });

  it("lists the checks, what was left out and the other files", () => {
    open();
    click('[data-tab="checks"]');
    expect(texts(".checks h3")).toEqual(["Checked", "Not checked", "This run", "Other files of this run"]);
    expect(get(".checks li a").getAttribute("href")).toBe("out.json");
    expect(get(".checks p").textContent).toContain("does not replace the manufacturer's own check");
    expect(get("#list").getAttribute("aria-labelledby")).toBe("tab-checks");
    expect(get("#list").tabIndex).toBe(0);
  });

  it("moves between the tabs with the arrow keys", () => {
    open();
    const selected = () => get('[aria-selected="true"]').dataset.tab;
    press("ArrowRight", get('[data-tab="problems"]'));
    expect(selected()).toBe("parts");
    press("End", get('[data-tab="parts"]'));
    expect(selected()).toBe("checks");
    press("ArrowRight", get('[data-tab="checks"]'));
    expect(selected()).toBe("problems");
    press("ArrowLeft", get('[data-tab="problems"]'));
    expect(selected()).toBe("checks");
    press("Home", get('[data-tab="checks"]'));
    expect(selected()).toBe("problems");
    expect(press("x", get('[data-tab="problems"]')).defaultPrevented).toBe(false);
    expect(all('[role="tab"][tabindex="0"]')).toHaveLength(1);
  });

  it("zooms with the buttons, the keys and the wheel", () => {
    open();
    const start = worldScale();
    click('[data-zoom="in"]');
    expect(worldScale()).toBeCloseTo(start * 1.6);
    press("-");
    expect(worldScale()).toBeCloseTo(start);
    press("+");
    press("0");
    expect(worldScale()).toBeCloseTo(start);
    for (const [deltaY, deltaMode] of [
      [-100, WheelEvent.DOM_DELTA_PIXEL],
      [-3, WheelEvent.DOM_DELTA_LINE],
    ] as const) {
      const before = worldScale();
      get(".stage").dispatchEvent(new WheelEvent("wheel", { deltaY, deltaMode, cancelable: true }));
      settle();
      expect(worldScale()).toBeGreaterThan(before);
    }
    press("=");
    const before = worldScale();
    get(".stage").dispatchEvent(new MouseEvent("dblclick", { clientX: 10, clientY: 10 }));
    settle();
    expect(worldScale()).toBeGreaterThan(before);
    get('[data-zoom="in"]').dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  });

  it("follows one finger and zooms with two", () => {
    open();
    const before = pinPosition(get(".pin"));
    pointer("pointermove", 1, 5, 5);
    pointer("pointerdown", 1, 100, 100);
    pointer("pointermove", 1, 140, 120);
    const moved = pinPosition(get(".pin"));
    expect(moved[0] - before[0]).toBeCloseTo(40);
    expect(moved[1] - before[1]).toBeCloseTo(20);
    const scale = worldScale();
    pointer("pointerdown", 2, 240, 120);
    pointer("pointermove", 2, 250, 120);
    pointer("pointermove", 2, 360, 120);
    expect(worldScale()).toBeCloseTo(scale * 2);
    pointer("pointerup", 2, 360, 120);
    pointer("pointercancel", 1, 140, 120);
    expect(get(".stage").classList.contains("drag")).toBe(false);
    pointer("pointerdown", 3, 5, 5, get('[data-zoom="in"]'));
    expect(get(".stage").classList.contains("drag")).toBe(false);
  });

  it("travels to a place unless the reader wants less motion", () => {
    calm = false;
    open();
    const start = worldScale();
    get(".group > button").click();
    settle(3);
    const onTheWay = worldScale();
    settle();
    expect(onTheWay).toBeGreaterThan(start);
    expect(worldScale()).toBeGreaterThan(onTheWay);
    get('[data-key="next"]').click();
    expect(get(".face").classList.contains("flip")).toBe(true);
    settle();
    click('[data-side="front"]');
    expect(get(".face").style.getPropertyValue("--from")).toBe("90deg");
  });

  it("keeps a chosen place where it is when the window changes", () => {
    open();
    click(".group > button");
    const before = get(".world").style.transform;
    resized?.();
    settle();
    expect(get(".world").style.transform).toBe(before);
  });

  it("draws nothing while the board has no room", () => {
    open();
    const before = get(".world").style.transform;
    width = 0;
    click('[data-zoom="in"]');
    expect(get(".world").style.transform).toBe(before);
    press("0");
    expect(get(".world").style.transform).toBe(before);
  });

  it("shows every problem on paper", () => {
    open();
    window.dispatchEvent(new Event("beforeprint"));
    expect(all(".group.open")).toHaveLength(3);
    window.dispatchEvent(new Event("afterprint"));
    expect(all(".group.open")).toHaveLength(0);
  });

  it("opens the list of keys and changes the colours", () => {
    open();
    click(".theme");
    expect(document.documentElement.dataset.theme).toBe("dark");
    click(".theme");
    expect(document.documentElement.dataset.theme).toBe("light");
    press("?");
    expect((get("dialog") as HTMLDialogElement).open).toBe(true);
    press("f");
    expect(pressed('[data-side="front"]')).toBe(true);
    (get("dialog") as HTMLDialogElement).close();
    press("f", document.body, { ctrlKey: true });
    expect(pressed('[data-side="front"]')).toBe(true);
    click(".keys");
    expect((get("dialog") as HTMLDialogElement).open).toBe(true);
  });

  it("shows only the lists when there is no board to draw", () => {
    const { box: _box, region: _region, ...rest } = sampleData({ outline: "", photos: {}, layers: {} });
    open(rest);
    expect(document.body.classList.contains("no-board")).toBe(true);
    expect(all('[data-key="side filter"]')).toHaveLength(0);
    click(".group > button");
    click('[data-key="next"]');
    press("f");
    press("l");
    click('[data-zoom="in"]');
    click('[data-zoom="out"]');
    press("0");
    expect(get(".walk span").textContent).toBe("Place 2 of 3");
    click('[data-tab="parts"]');
    expect(all(".part").every((part) => (part as HTMLButtonElement).disabled)).toBe(true);
  });

  it("draws the edge layer when the outline is not closed", () => {
    open(sampleData({ outline: "", photos: {}, layers: { Edge_Cuts: "<svg/>", F_Cu: "<svg/>" } }));
    expect(get(".view").hidden).toBe(true);
    expect(all(".face .board-body")).toHaveLength(0);
    expect(all(".face img")).toHaveLength(2);
    expect(document.body.classList.contains("no-board")).toBe(false);
  });

  it("says so when a run has no problems and no parts", () => {
    open(sampleData({ groups: [], parts: [], evidence: [], checked_list: [], not_checked: [] }));
    expect(get("#list .empty").textContent).toContain("No problems were found.");
    click('[data-tab="parts"]');
    expect(get("#list .empty").textContent).toBe("This run has no parts list.");
    click('[data-tab="checks"]');
    expect(all(".checks h3")).toHaveLength(0);
  });

  it("treats every name in a design as text", () => {
    const hostile = `</script><img src=x onerror="alert(1)">$&'"`;
    const bad = group(hostile, "block", [
      place(hostile, { x: 110, y: 60, side: "front", facts: [[hostile, hostile]] }),
    ]);
    open(
      sampleData({
        project: hostile,
        groups: [{ ...bad, title: hostile, why: hostile, steps: [hostile], link: "javascript:alert(1)" }],
        parts: [{ ref: hostile, value: hostile, fp: hostile, mpn: hostile, dnp: false }],
        checked_list: [[hostile, hostile]],
      }),
    );
    click(".group > button");
    expect(get("h1").textContent).toBe(hostile);
    expect(get(".why").textContent).toBe(hostile);
    for (const tab of ["parts", "checks", "problems"]) {
      click(`[data-tab="${tab}"]`);
      expect(all("#list img, #list script, [onerror]")).toHaveLength(0);
    }
    expect(all('a[href^="javascript"]')).toHaveLength(0);
  });

  it("starts by itself from the data in the file", async () => {
    document.body.innerHTML = `${page.body}<script type="application/json" id="data"></script>`;
    get("#data").textContent = JSON.stringify(sampleData());
    await import("../../../../src/report/board/client/main.js");
    expect(get("h1").textContent).toBe("Main board");
  });

  it("fails loudly when its markup is incomplete", () => {
    document.body.innerHTML = "";
    expect(() => new Page(sampleData())).toThrow();
  });
});

describe("layer drawings", () => {
  it("colours the layer and leaves holes dark", () => {
    expect(tinted('<path fill="#C83434"/><path fill="#ffffff"/><path stroke="#000000"/>', "#123456")).toBe(
      '<path fill="#123456"/><path fill="#0b1a14"/><path stroke="#0b1a14"/>',
    );
  });

  it("makes every picture only once and skips layers that one side does not have", () => {
    const create = vi.spyOn(URL, "createObjectURL");
    const layers = new Layers({ F_Cu: "<svg/>", B_Cu: "<svg/>", B_Silkscreen: "<svg/>" });
    expect(layers.pictures("front", false).map((picture) => picture.key)).toEqual(["Cu"]);
    expect(layers.pictures("back", false).map((picture) => picture.key)).toEqual(["Cu", "Silkscreen"]);
    layers.pictures("back", true);
    expect(create).toHaveBeenCalledTimes(3);
    expect(new Layers({}).any).toBe(false);
  });
});

describe("new results in an open page", () => {
  const problem = () => get(".group > button");

  it("keeps the zoom, the side, the view, the layers and the search", () => {
    const opened = open();
    click('[data-side="back"]');
    click('[data-view="layers"]');
    get('[data-key="layer Mask"]').click();
    click('[data-zoom="in"]');
    const search = get(".find input") as HTMLInputElement;
    search.value = "C7";
    search.dispatchEvent(new Event("input"));
    const scale = worldScale();

    opened.update(sampleData({ project: "Second board", checked: "2026-12-23 11:16 UTC" }));
    settle();

    expect(get("h1").textContent).toBe("Second board");
    expect(worldScale()).toBeCloseTo(scale, 6);
    expect(pressed('[data-side="back"]')).toBe(true);
    expect(pressed('[data-view="layers"]')).toBe(true);
    expect((get('[data-key="layer Mask"]') as HTMLInputElement).checked).toBe(true);
    click('[data-tab="parts"]');
    expect(texts(".part b")).toEqual(["C7"]);
  });

  it("shows the photo when it arrives, unless the layers were chosen", () => {
    const waiting = open(sampleData({ photos: {} }));
    expect(pressed('[data-view="layers"]')).toBe(true);
    waiting.update(sampleData());
    expect(pressed('[data-view="photo"]')).toBe(true);
    click('[data-view="layers"]');
    waiting.update(sampleData());
    expect(pressed('[data-view="layers"]')).toBe(true);
  });

  it("keeps the chosen place although it moved in the list", () => {
    const opened = open();
    problem().click();
    settle();
    const data = sampleData();
    data.groups = data.groups.map((entry, index) =>
      index === 0
        ? { ...entry, places: [place("A new place", { x: 105, y: 55, side: "front" as const }), ...entry.places] }
        : entry,
    );
    const scale = worldScale();
    opened.update(data);
    settle();
    expect(get('[aria-current="true"]').textContent).toContain("Track too close to pad 1");
    expect(get(".walk span").textContent).toBe("Place 2 of 4");
    expect(worldScale()).toBeCloseTo(scale, 6);
  });

  it("follows a place that moved a little and drops one that is gone", () => {
    const opened = open();
    problem().click();
    settle();
    const moved = sampleData();
    const first = moved.groups[0]?.places[0];
    if (!first) throw new Error("no place");
    first.x = 110.4;
    first.text = "Track too close to pad 1, 0.12 mm";
    opened.update(moved);
    settle();
    expect(get('[aria-current="true"]').textContent).toContain("0.12 mm");
    expect(get(".tag.tx").textContent).toBe("10.40");

    const scale = worldScale();
    opened.update(sampleData({ groups: [] }));
    settle();
    expect(document.querySelector('[aria-current="true"]')).toBeNull();
    expect(get(".tag.tx").hidden).toBe(true);
    expect(worldScale()).toBeCloseTo(scale, 6);
    expect(get("#say").textContent).toBe("The chosen problem is no longer found.");
    expect(get(".answer").className).toBe("answer clear");
  });

  it("keeps a chosen part and reacts once to a key", () => {
    const opened = open();
    click('[data-tab="parts"]');
    click('[data-key="part U1"]');
    opened.update(sampleData());
    settle();
    expect(get('[aria-current="true"] b').textContent).toBe("U1");
    press("f");
    expect(pressed('[data-side="back"]')).toBe(true);
    press("f");
    expect(pressed('[data-side="front"]')).toBe(true);
  });

  it("starts and stops showing a board when the drawing comes and goes", () => {
    const opened = open(sampleData({ layers: {}, photos: {}, outline: "" }));
    expect(document.body.classList.contains("no-board")).toBe(true);
    opened.update(sampleData());
    resized?.();
    settle();
    expect(document.body.classList.contains("no-board")).toBe(false);
    expect(all(".pin").length).toBeGreaterThan(0);
    pointer("pointerdown", 1, 100, 100);
    pointer("pointermove", 1, 140, 100);
    pointer("pointerup", 1, 140, 100);
    opened.update(sampleData({ layers: {}, photos: {}, outline: "" }));
    expect(document.body.classList.contains("no-board")).toBe(true);
    press("+");
  });
});

describe("a report that is compared with an earlier one", () => {
  const at = (x: number) => ({ x, y: 60, side: "front" as const, layer: "F.Cu" });
  const compared = () =>
    sampleData({
      compared: "commit 1a2b3c4",
      groups: [
        group("drc.clearance", "block", [
          place("Old one", { ...at(105), change: "unchanged" }),
          place("New one", { ...at(110), change: "new" }),
          place("Fixed one", { ...at(115), change: "fixed" }),
        ]),
        group("drc.hole", "look", [place("Fixed hole", { ...at(120), change: "fixed" })]),
      ],
    });
  const choices = () => all("[data-change]");
  const choose = (change: string) => {
    click(`[data-change="${change}"]`);
  };

  it("counts what is open and says what is fixed", () => {
    open(compared());
    expect(get(".answer h2").textContent).toBe("1 problem to fix before you order");
    expect(get(".answer p").textContent).toContain("in 2 places");
    expect(choices().map((choice) => [choice.textContent, choice.getAttribute("aria-pressed")])).toEqual([
      ["All", "true"],
      ["New 1", "false"],
      ["Fixed 2", "false"],
    ]);
    expect(texts(".group .n")).toEqual(["2", "Fixed"]);
    expect(all(".pin")).toHaveLength(4);
    expect(all(".pin.fixed")).toHaveLength(2);
    click(".group button");
    expect(texts(".item small").map((text) => text?.split(",").at(0))).toEqual(["Front", "New", "Fixed"]);
  });

  it("limits the list and the markers to new or to fixed places", () => {
    open(compared());
    choose("new");
    expect(texts(".group > button > span:first-child")).toEqual(["Title of drc.clearance"]);
    expect(texts(".group .n")).toEqual(["1"]);
    expect(all(".pin")).toHaveLength(1);
    choose("fixed");
    expect(texts(".group .n")).toEqual(["1", "1"]);
    expect(all(".pin.fixed")).toHaveLength(2);
    choose("all");
    expect(all(".pin")).toHaveLength(4);
  });

  it("clears a selection that the choice hides, and steps only through what is listed", () => {
    open(compared());
    click(".group button");
    choose("fixed");
    expect(all(".group.open")).toHaveLength(0);
    press("j");
    expect(get("[aria-current]").textContent).toContain("Fixed one");
    expect(get("#say").textContent).toBe("Title of drc.clearance, fixed, 3 of 3. Fixed one");
  });

  it("says that nothing is new or fixed", () => {
    open(
      sampleData({ compared: "commit 1a2b3c4", groups: [group("a", "look", [place("x", { change: "unchanged" })])] }),
    );
    choose("new");
    expect(get("#list .empty").textContent).toBe("Nothing is new.");
    choose("fixed");
    expect(get("#list .empty").textContent).toBe("Nothing was fixed.");
  });

  it("offers no such choice without a comparison", () => {
    open();
    expect(choices()).toHaveLength(0);
  });
});
