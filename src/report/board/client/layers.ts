import type { Side } from "./geometry.js";

interface LayerRow {
  /** The part of the layer name behind F_ or B_, or the whole name of an inner layer. */
  key: string;
  title: string;
  front: string;
  back: string;
  shown: boolean;
}

/** Colours follow the default theme of KiCad, so that the drawing looks familiar. */
const OUTER_LAYERS: readonly LayerRow[] = [
  { key: "Silkscreen", title: "Silkscreen", front: "#f2eda1", back: "#f0c4bb", shown: true },
  { key: "Cu", title: "Copper", front: "#c83434", back: "#4d7fc4", shown: true },
  { key: "Mask", title: "Solder mask openings", front: "#d864ff", back: "#02d8cb", shown: false },
  { key: "Courtyard", title: "Part outlines", front: "#ff6be8", back: "#5be4f7", shown: false },
];
const INNER_COLOURS = ["#7fc87f", "#ce7d2c", "#4fcbcb", "#db628b", "#a7a5c6", "#28ccd9"];
/** From the bottom of the drawing to the top. */
const DRAWING_ORDER = ["Cu", "Mask", "Courtyard", "Silkscreen"];
const EDGE_COLOUR = "#d9c47a";
/** Colour of holes and openings in a layer drawing. */
const HOLE_COLOUR = "#0b1a14";

export class Layers {
  readonly #drawings: ReadonlyMap<string, string>;
  readonly #rows: readonly LayerRow[];
  readonly #shown: Set<string>;
  readonly #urls = new Map<string, string>();

  constructor(drawings: Readonly<Record<string, string>>) {
    this.#drawings = new Map(Object.entries(drawings));
    const inner = [...this.#drawings.keys()]
      .filter((name) => /^In\d+_Cu$/u.test(name))
      .map((name, index): LayerRow => {
        const colour = INNER_COLOURS.at(index % INNER_COLOURS.length) ?? EDGE_COLOUR;
        return { key: name, title: `Inner copper ${index + 1}`, front: colour, back: colour, shown: false };
      });
    const outer = OUTER_LAYERS.filter(
      (row) => this.#drawings.has(`F_${row.key}`) || this.#drawings.has(`B_${row.key}`),
    );
    this.#rows = [...outer, ...inner];
    this.#shown = new Set(this.#rows.filter((row) => row.shown).map((row) => row.key));
  }

  /** Shows the same layers as the drawing of an older run, and gives its pictures back to the browser. */
  replace(old: Layers): void {
    for (const { key } of old.#rows.filter((row) => this.#rows.some((own) => own.key === row.key))) {
      if (old.#shown.has(key)) this.#shown.add(key);
      else this.#shown.delete(key);
    }
    for (const url of old.#urls.values()) URL.revokeObjectURL(url);
  }

  get any(): boolean {
    return this.#rows.length > 0;
  }

  legend(side: Side): { key: string; title: string; colour: string; shown: boolean }[] {
    return this.#rows.map((row) => ({
      key: row.key,
      title: row.title,
      colour: side === "front" ? row.front : row.back,
      shown: this.#shown.has(row.key),
    }));
  }

  toggle(key: string): void {
    if (!this.#shown.delete(key)) this.#shown.add(key);
  }

  /** Addresses of the drawings to lay over each other for a side, lowest first. */
  pictures(side: Side, drawEdge: boolean): { key: string; url: string }[] {
    const prefix = side === "front" ? "F_" : "B_";
    const inner = this.#rows.filter((row) => row.key.startsWith("In")).map((row) => ({ row, name: row.key }));
    const outer = DRAWING_ORDER.flatMap((key) => {
      const row = this.#rows.find((entry) => entry.key === key);
      return row ? [{ row, name: `${prefix}${key}` }] : [];
    });
    const pictures = [...inner, ...outer]
      .filter(({ row }) => this.#shown.has(row.key))
      .map(({ row, name }) => ({ key: row.key, url: this.#url(name, side === "front" ? row.front : row.back) }));
    if (drawEdge) pictures.unshift({ key: "Edge_Cuts", url: this.#url("Edge_Cuts", EDGE_COLOUR) });
    return pictures.filter((picture) => picture.url !== "");
  }

  #url(name: string, colour: string): string {
    const drawing = this.#drawings.get(name);
    if (drawing === undefined) return "";
    const known = this.#urls.get(name);
    if (known !== undefined) return known;
    const url = URL.createObjectURL(new Blob([tinted(drawing, colour)], { type: "image/svg+xml" }));
    this.#urls.set(name, url);
    return url;
  }
}

/** In a drawing from KiCad black and white are holes, and every other colour is the layer itself. */
export function tinted(drawing: string, colour: string): string {
  return drawing.replaceAll(/#[0-9a-f]{6}\b/giu, (found) => (/^#(?:0{6}|f{6})$/iu.test(found) ? HOLE_COLOUR : colour));
}
