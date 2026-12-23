import { LEVELS, type Level } from "../words.js";
import { svg } from "./dom.js";

/** Every level has its own shape, so that colour is never the only difference. */
export function levelIcon(level: Level): SVGSVGElement {
  const icon = svg("svg", { viewBox: "0 0 12 12", "aria-hidden": "true", class: `l-${level}` });
  icon.append(svg("path", { d: LEVELS.find((entry) => entry.level === level)?.shape ?? "" }));
  return icon;
}
