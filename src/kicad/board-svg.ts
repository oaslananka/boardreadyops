export interface Crop {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface SvgNode {
  name: string;
  attrs: [string, string][];
  children: SvgNode[];
  text: string;
}

const MAX_SVG_BYTES = 4 * 1024 * 1024;
const MAX_SVG_DEPTH = 24;
const PATH_DATA = /^[0-9eE\s.,+\-MLHVZmlhvzCSQqTtAa]+$/;
const LENGTH_UNITS = ["%", "px", "mm", "cm", "in", "pt", "em", "ex"];

const TRANSFORM_NAMES = new Set(["matrix", "translate", "scale", "rotate", "skewX", "skewY"]);

const SVG_ELEMENTS = new Set([
  "svg",
  "g",
  "defs",
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "text",
  "tspan",
]);

const STYLE_PROPERTIES = new Set([
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-miterlimit",
  "stroke-dasharray",
  "stroke-dashoffset",
  "opacity",
  "display",
  "visibility",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "text-anchor",
  "letter-spacing",
  "word-spacing",
  "paint-order",
]);

type AttrRule = (value: string) => boolean;

const ATTRIBUTE_RULES = new Map<string, AttrRule>([
  ["viewBox", isViewBox],
  ["width", isNumberWithUnit],
  ["height", isNumberWithUnit],
  ["x", isNumberWithUnit],
  ["y", isNumberWithUnit],
  ["cx", isNumberWithUnit],
  ["cy", isNumberWithUnit],
  ["r", isNumberWithUnit],
  ["rx", isNumberWithUnit],
  ["ry", isNumberWithUnit],
  ["x1", isNumberWithUnit],
  ["y1", isNumberWithUnit],
  ["x2", isNumberWithUnit],
  ["y2", isNumberWithUnit],
  ["font-size", isNumberWithUnit],
  ["textLength", isNumberWithUnit],
  ["opacity", isNumberWithUnit],
  ["fill-opacity", isNumberWithUnit],
  ["stroke-opacity", isNumberWithUnit],
  ["stroke-width", isNumberWithUnit],
  ["stroke-miterlimit", isNumberWithUnit],
  ["stroke-dashoffset", isNumberWithUnit],
  ["stroke-dasharray", (value) => value === "none" || isNumberList(value)],
  ["stroke-linecap", (value) => /^(?:butt|round|square)$/.test(value)],
  ["stroke-linejoin", (value) => /^(?:miter|round|bevel)$/.test(value)],
  ["fill-rule", (value) => /^(?:evenodd|nonzero)$/.test(value)],
  ["text-anchor", (value) => /^(?:start|middle|end)$/.test(value)],
  ["lengthAdjust", (value) => /^(?:spacing|spacingAndGlyphs)$/.test(value)],
  ["font-family", (value) => /^[\w\s,'-]+$/.test(value)],
  ["font-weight", (value) => /^[\w ]+$/.test(value)],
  ["font-style", (value) => /^(?:normal|italic|oblique)$/.test(value)],
  ["display", (value) => /^\w+$/.test(value)],
  ["visibility", (value) => /^\w+$/.test(value)],
  ["version", (value) => /^[\d.]+$/.test(value)],
  ["transform", isValidTransform],
  ["fill", isColor],
  ["stroke", isColor],
  ["color", isColor],
  ["d", (value) => PATH_DATA.test(value) && /[MLHVZmlhvz]/.test(value)],
  ["points", isNumberList],
]);

export function isColor(value: string): boolean {
  if (/^#[0-9a-f]{3,8}$/iu.test(value)) return true;
  if (/^[a-z]+$/iu.test(value)) return true;
  if ((value.startsWith("rgb(") || value.startsWith("rgba(")) && value.endsWith(")")) {
    const inner = value.slice(value.indexOf("(") + 1, -1);
    const parts = splitList(inner);
    return parts.length > 0 && parts.every(isNumberWithUnit);
  }
  return false;
}

function isNumber(value: string): boolean {
  const trimmed = value.trim();
  return trimmed !== "" && !/[^0-9.eE+-]/u.test(trimmed) && Number.isFinite(Number(trimmed));
}

function splitList(value: string): string[] {
  const trimmed = value.trim();
  return trimmed === "" ? [] : trimmed.split(/[\s,]+/u);
}

function isNumberList(value: string): boolean {
  const parts = splitList(value);
  return parts.length > 0 && parts.every(isNumber);
}

function isNumberWithUnit(value: string): boolean {
  const trimmed = value.trim();
  for (const unit of LENGTH_UNITS) {
    if (trimmed.endsWith(unit)) return isNumber(trimmed.slice(0, -unit.length));
  }
  return isNumber(trimmed);
}

function isViewBox(value: string): boolean {
  const parts = splitList(value);
  return parts.length === 4 && parts.every(isNumber);
}

function isTransformGap(value: string): boolean {
  return /^[\s,]*$/u.test(value);
}

export function isValidTransform(value: string): boolean {
  if (value.trim().length === 0) return true;
  let cursor = 0;
  let count = 0;
  while (cursor < value.length) {
    const open = value.indexOf("(", cursor);
    if (open < 0) return count > 0 && isTransformGap(value.slice(cursor));
    const rawName = value.slice(cursor, open);
    const leading = /^[\s,]*/u.exec(rawName)?.at(0) ?? "";
    const name = rawName.slice(leading.length);
    if (!isTransformGap(leading) || !TRANSFORM_NAMES.has(name)) return false;
    const close = value.indexOf(")", open + 1);
    if (close < 0) return false;
    if (!isNumberList(value.slice(open + 1, close))) return false;
    cursor = close + 1;
    count += 1;
  }
  return count > 0;
}

/**
 * KiCad SVG text is untrusted design data: keep only an allow-list of elements
 * and attributes, drop scripts, foreign content, event handlers and external
 * references, and namespace every id with the layer it came from.
 */
export function sanitizeBoardSvg(raw: string, idPrefix: string, crop?: Crop): string | undefined {
  const document = parseSvgDocument(raw);
  if (!document) return undefined;
  const serialized = serializeSvg(document, idPrefix, crop);
  if (!serialized || Buffer.byteLength(serialized, "utf8") > MAX_SVG_BYTES) return undefined;
  return serialized;
}

function parseSvgDocument(raw: string): SvgNode | undefined {
  const root: SvgNode = { name: "#root", attrs: [], children: [], text: "" };
  const stack: SvgNode[] = [root];
  let index = 0;
  while (index < raw.length) {
    const open = raw.indexOf("<", index);
    if (open < 0) {
      if (!appendText(stack, raw.slice(index))) return undefined;
      break;
    }
    if (open > index && !appendText(stack, raw.slice(index, open))) return undefined;
    const end = parseTag(raw, open, stack);
    if (end === undefined) return undefined;
    index = end;
  }
  if (stack.length !== 1) return undefined;
  if (root.children.length !== 1) return undefined;
  const candidates = root.children.filter((child) => child.name === "svg");
  return candidates.length === 1 ? candidates.at(0) : undefined;
}

function parseTag(raw: string, open: number, stack: SvgNode[]): number | undefined {
  const next = raw.charAt(open + 1);
  if (next === "?") return parseProcessingInstruction(raw, open);
  if (next === "!") return skipDeclaration(raw, open);
  if (next === "/") return parseClosingTag(raw, open, stack);
  return parseElementTag(raw, open, stack);
}

function parseProcessingInstruction(raw: string, open: number): number | undefined {
  const end = raw.indexOf("?>", open + 2);
  return end < 0 ? undefined : end + 2;
}

function parseClosingTag(raw: string, open: number, stack: SvgNode[]): number | undefined {
  const close = raw.indexOf(">", open + 2);
  if (close < 0) return undefined;
  const name = raw.slice(open + 2, close).trim();
  const top = stack.at(-1);
  if (stack.length === 1 || top?.name !== name) return undefined;
  stack.pop();
  return close + 1;
}

function parseElementTag(raw: string, open: number, stack: SvgNode[]): number | undefined {
  const tag = parseOpenTag(raw, open);
  if (!tag) return undefined;
  const parent = stack.at(-1);
  if (!parent) return undefined;
  const node: SvgNode = { name: tag.name, attrs: tag.attrs, children: [], text: "" };
  parent.children.push(node);
  if (!tag.selfClosing) {
    stack.push(node);
    if (stack.length > MAX_SVG_DEPTH + 1) return undefined;
  }
  return tag.end;
}

function skipDeclaration(raw: string, start: number): number | undefined {
  if (raw.startsWith("<!--", start)) {
    const end = raw.indexOf("-->", start + 4);
    return end < 0 ? undefined : end + 3;
  }
  // CDATA and entity declarations are not emitted by KiCad and are risky.
  if (raw.startsWith("<![CDATA[", start)) return undefined;
  if (/^<!ENTITY\b/iu.test(raw.slice(start))) return undefined;
  if (raw.startsWith("<!DOCTYPE", start)) {
    return skipDoctype(raw, start);
  }
  // Unknown declaration: refuse rather than guessing.
  return undefined;
}

function skipDoctype(raw: string, start: number): number | undefined {
  let depth = 0;
  let quote: '"' | "'" | undefined;
  for (let index = start; index < raw.length; index += 1) {
    const char = raw.charAt(index);
    if (quote) {
      if (char === quote) quote = undefined;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === "<") depth += 1;
    if (char === ">") {
      depth -= 1;
      if (depth === 0) return index + 1;
    }
  }
  return undefined;
}

function appendText(stack: SvgNode[], value: string): boolean {
  if (value.length === 0) return true;
  const node = stack.at(-1);
  if (!node) return false;
  if (node.name === "#root") return value.trim().length === 0;
  node.text += decodeXmlText(value);
  return true;
}

function decodeXmlText(value: string): string {
  return value
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

function parseOpenTag(
  text: string,
  start: number,
): { name: string; attrs: [string, string][]; end: number; selfClosing: boolean } | undefined {
  const nameMatch = /^<([a-zA-Z][\w:-]*)/u.exec(text.slice(start));
  const name = nameMatch?.at(1);
  if (!name) return undefined;
  let cursor = start + (nameMatch?.at(0)?.length ?? 0);
  const attrs: [string, string][] = [];
  while (cursor < text.length) {
    cursor = skipSpaces(text, cursor);
    const current = text.charAt(cursor);
    if (current === ">") return { name, attrs, end: cursor + 1, selfClosing: false };
    if (current === "/" && text.charAt(cursor + 1) === ">") {
      return { name, attrs, end: cursor + 2, selfClosing: true };
    }
    const parsed = parseAttribute(text, cursor);
    if (!parsed) return undefined;
    attrs.push(parsed.attr);
    cursor = parsed.end;
  }
  return undefined;
}

function parseAttribute(text: string, start: number): { attr: [string, string]; end: number } | undefined {
  const nameMatch = /^[\w:.-]+/u.exec(text.slice(start));
  const name = nameMatch?.at(0);
  if (!name) return undefined;
  let cursor = start + name.length;
  cursor = skipSpaces(text, cursor);
  let value = "";
  if (text.charAt(cursor) === "=") {
    cursor = skipSpaces(text, cursor + 1);
    const quote = text.charAt(cursor);
    if (quote === '"' || quote === "'") {
      const end = text.indexOf(quote, cursor + 1);
      if (end < 0) return undefined;
      value = decodeXmlText(text.slice(cursor + 1, end));
      cursor = end + 1;
    } else {
      const unquoted = /^[^\s>]*/u.exec(text.slice(cursor));
      const rawValue = unquoted?.at(0) ?? "";
      if (rawValue.length === 0) return undefined;
      value = decodeXmlText(rawValue);
      cursor += rawValue.length;
    }
  }
  return { attr: [name, value], end: cursor };
}

function serializeSvg(root: SvgNode, idPrefix: string, crop: Crop | undefined): string | undefined {
  const cleaned = {
    attrs: cleanAttributes(root.attrs, idPrefix),
    body: cleanChildren(root, idPrefix, 0),
  };
  const attributes = applyCrop(cleaned.attrs, crop);
  if (!attributes) return undefined;
  if (!attributes.some(([name]) => name === "xmlns")) {
    attributes.unshift(["xmlns", "http://www.w3.org/2000/svg"]);
  }
  return `<svg${renderAttributes(attributes)}>${cleaned.body}</svg>`;
}

function applyCrop(attrs: [string, string][], crop: Crop | undefined): [string, string][] | undefined {
  const filtered = attrs.filter(([name]) => name !== "viewBox" && name !== "width" && name !== "height");
  if (crop) {
    filtered.push(
      ["width", mm(crop.w)],
      ["height", mm(crop.h)],
      ["viewBox", [crop.x, crop.y, crop.w, crop.h].map(fmt).join(" ")],
    );
    return filtered;
  }
  const viewBox = attrs.find(([name]) => name === "viewBox");
  const rule = ATTRIBUTE_RULES.get("viewBox");
  if (!viewBox || !rule?.(viewBox.at(1) ?? "")) return undefined;
  return attrs;
}

function cleanNode(
  node: SvgNode,
  idPrefix: string,
  depth: number,
): { attrs: [string, string][]; body: string } | undefined {
  if (depth > MAX_SVG_DEPTH || !SVG_ELEMENTS.has(node.name)) return undefined;
  const attrs = cleanAttributes(node.attrs, idPrefix);
  const body = cleanChildren(node, idPrefix, depth);
  return { attrs, body };
}

function cleanAttributes(attrs: [string, string][], idPrefix: string): [string, string][] {
  const out: [string, string][] = [];
  for (const [name, value] of attrs) {
    const cleaned = cleanAttribute(name, value, idPrefix);
    if (cleaned) out.push(cleaned);
  }
  return out;
}

function cleanAttribute(name: string, value: string, idPrefix: string): [string, string] | undefined {
  if (/^on/iu.test(name)) return undefined;
  if (name === "id") {
    return /^[\w:.-]+$/u.test(value) ? [name, idPrefix + value] : undefined;
  }
  if (name === "xmlns") {
    return value === "http://www.w3.org/2000/svg" ? [name, value] : undefined;
  }
  if (name === "style") {
    const style = cleanStyle(value);
    return style ? [name, style] : undefined;
  }
  const rule = ATTRIBUTE_RULES.get(name);
  return rule?.(value) ? [name, value] : undefined;
}

function cleanChildren(node: SvgNode, idPrefix: string, depth: number): string {
  const parts: string[] = [];
  const text = meaningfulText(node);
  if (text) parts.push(escapeText(text));
  for (const child of node.children) {
    const rendered = renderChild(child, idPrefix, depth);
    if (rendered) parts.push(rendered);
  }
  return parts.join("");
}

function meaningfulText(node: SvgNode): string {
  if (node.text.length === 0) return "";
  // Drop whitespace-only text nodes (KiCad emits many); keep real labels.
  if (node.text.trim().length === 0) return "";
  return node.text;
}

function renderChild(child: SvgNode, idPrefix: string, depth: number): string | undefined {
  const cleaned = cleanNode(child, idPrefix, depth + 1);
  if (!cleaned) return undefined;
  const attrs = renderAttributes(cleaned.attrs);
  return `<${child.name}${attrs}>${cleaned.body}</${child.name}>`;
}

function cleanStyle(value: string): string | undefined {
  const declarations: string[] = [];
  for (const declaration of value.split(";")) {
    const cleaned = cleanStyleDeclaration(declaration);
    if (cleaned) declarations.push(cleaned);
  }
  return declarations.length > 0 ? declarations.join("; ") : undefined;
}

function cleanStyleDeclaration(declaration: string): string | undefined {
  const separator = declaration.indexOf(":");
  if (separator < 0) return undefined;
  const property = declaration.slice(0, separator).trim().toLowerCase();
  const candidate = declaration.slice(separator + 1).trim();
  if (!STYLE_PROPERTIES.has(property) || candidate === "") return undefined;
  if (!styleValueAcceptable(property, candidate)) return undefined;
  return `${property}: ${candidate}`;
}

function styleValueAcceptable(property: string, value: string): boolean {
  if (/[<>\\]/u.test(value) || /url\(/iu.test(value) || /@|expression|javascript|vbscript/iu.test(value)) {
    return false;
  }
  if (property === "fill" || property === "stroke") return isColor(value);
  if (property === "fill-rule") return /^(?:evenodd|nonzero)$/.test(value);
  if (property === "stroke-linecap") return /^(?:butt|round|square)$/.test(value);
  if (property === "stroke-linejoin") return /^(?:miter|round|bevel)$/.test(value);
  if (property === "text-anchor") return /^(?:start|middle|end)$/.test(value);
  if (property === "font-family") return /^[\w\s,'-]+$/.test(value);
  if (property === "font-weight") return /^[\w ]+$/.test(value);
  if (property === "font-style") return /^(?:normal|italic|oblique)$/.test(value);
  if (property === "display" || property === "visibility" || property === "paint-order") {
    return /^\w[\w\s]*$/.test(value);
  }
  if (property === "stroke-dasharray") return value === "none" || isNumberList(value);
  return isNumberWithUnit(value);
}

function skipSpaces(value: string, start: number): number {
  let index = start;
  while (index < value.length && /\s/u.test(value.charAt(index))) index += 1;
  return index;
}

function renderAttributes(attributes: [string, string][]): string {
  return attributes.map(([name, value]) => ` ${name}="${escapeAttribute(value)}"`).join("");
}

function escapeText(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function escapeAttribute(value: string): string {
  return escapeText(value).replaceAll('"', "&quot;");
}

function round3(value: number): number {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function fmt(value: number): string {
  return String(round3(value));
}

function mm(value: number): string {
  return `${fmt(value)}mm`;
}
