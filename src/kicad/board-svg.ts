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
const NUMBER = String.raw`[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?`;
const NUMBER_WITH_UNIT = new RegExp(`^${NUMBER}(?:%|px|mm|cm|in|pt|em|ex)?$`);
const NUMBER_LIST = new RegExp(String.raw`^${NUMBER}(?:[\s,]+${NUMBER})*$`);
const COLOR =
  /^(?:#[0-9a-fA-F]{3,8}|none|currentcolor|transparent|[a-zA-Z]+|rgb\(\s*[\d.%\s,]+\)|rgba\(\s*[\d.%\s,]+\))$/;
const PATH_DATA = /^[0-9eE\s.,+\-MLHVZmlhvzCSQqTtAa]+$/;
const NAME_TOKEN = /^(?:matrix|translate|scale|rotate|skewX|skewY)$/;
const TRANSFORM_NUMBER = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/;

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
  ["viewBox", (value) => NUMBER_LIST.test(value) && value.trim().split(/\s+/u).length === 4],
  ["width", (value) => NUMBER_WITH_UNIT.test(value)],
  ["height", (value) => NUMBER_WITH_UNIT.test(value)],
  ["x", (value) => NUMBER_WITH_UNIT.test(value)],
  ["y", (value) => NUMBER_WITH_UNIT.test(value)],
  ["cx", (value) => NUMBER_WITH_UNIT.test(value)],
  ["cy", (value) => NUMBER_WITH_UNIT.test(value)],
  ["r", (value) => NUMBER_WITH_UNIT.test(value)],
  ["rx", (value) => NUMBER_WITH_UNIT.test(value)],
  ["ry", (value) => NUMBER_WITH_UNIT.test(value)],
  ["x1", (value) => NUMBER_WITH_UNIT.test(value)],
  ["y1", (value) => NUMBER_WITH_UNIT.test(value)],
  ["x2", (value) => NUMBER_WITH_UNIT.test(value)],
  ["y2", (value) => NUMBER_WITH_UNIT.test(value)],
  ["font-size", (value) => NUMBER_WITH_UNIT.test(value)],
  ["textLength", (value) => NUMBER_WITH_UNIT.test(value)],
  ["opacity", (value) => NUMBER_WITH_UNIT.test(value)],
  ["fill-opacity", (value) => NUMBER_WITH_UNIT.test(value)],
  ["stroke-opacity", (value) => NUMBER_WITH_UNIT.test(value)],
  ["stroke-width", (value) => NUMBER_WITH_UNIT.test(value)],
  ["stroke-miterlimit", (value) => NUMBER_WITH_UNIT.test(value)],
  ["stroke-dashoffset", (value) => NUMBER_WITH_UNIT.test(value)],
  ["stroke-dasharray", (value) => value === "none" || NUMBER_LIST.test(value)],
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
  ["transform", (value) => isSafeTransform(value)],
  ["fill", (value) => COLOR.test(value)],
  ["stroke", (value) => COLOR.test(value)],
  ["color", (value) => COLOR.test(value)],
  ["d", (value) => PATH_DATA.test(value) && /[MLHVZmlhvz]/.test(value)],
  ["points", (value) => NUMBER_LIST.test(value)],
]);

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
  if (!serialized.includes("</svg>")) return undefined;
  return serialized;
}

function isSafeTransform(value: string): boolean {
  let index = 0;
  let saw = false;
  while (index < value.length) {
    while (index < value.length && isSpace(value.charCodeAt(index))) index += 1;
    if (index >= value.length) break;
    const nameEnd = readName(value, index);
    if (nameEnd === index) return false;
    const name = value.slice(index, nameEnd);
    if (!NAME_TOKEN.test(name)) return false;
    index = skipSpaces(value, nameEnd);
    if (value[index] !== "(") return false;
    index += 1;
    index = readNumberList(value, index);
    if (index < 0) return false;
    index = skipSpaces(value, index);
    if (value[index] !== ")") return false;
    index += 1;
    saw = true;
  }
  return saw || value.trim().length === 0;
}

function readName(value: string, start: number): number {
  let index = start;
  while (index < value.length && isNameChar(value.charCodeAt(index))) index += 1;
  return index;
}

function readNumberList(value: string, start: number): number {
  let index = skipSpaces(value, start);
  let sawNumber = false;
  while (index < value.length) {
    const end = readNumber(value, index);
    if (end === index) break;
    const token = value.slice(index, end);
    if (!TRANSFORM_NUMBER.test(token)) return -1;
    sawNumber = true;
    index = skipSpaces(value, end);
    if (value[index] === ",") {
      index = skipSpaces(value, index + 1);
    }
  }
  return sawNumber ? index : index;
}

function readNumber(value: string, start: number): number {
  let index = start;
  const first = value[index];
  if (first === "+" || first === "-") index += 1;
  let digits = 0;
  while (index < value.length && isDigit(value.charCodeAt(index))) {
    index += 1;
    digits += 1;
  }
  if (value[index] === ".") {
    index += 1;
    while (index < value.length && isDigit(value.charCodeAt(index))) {
      index += 1;
      digits += 1;
    }
  }
  if (digits === 0) return start;
  const exp = value[index];
  if (exp === "e" || exp === "E") {
    let expIndex = index + 1;
    const sign = value[expIndex];
    if (sign === "+" || sign === "-") expIndex += 1;
    let expDigits = 0;
    while (expIndex < value.length && isDigit(value.charCodeAt(expIndex))) {
      expIndex += 1;
      expDigits += 1;
    }
    if (expDigits > 0) index = expIndex;
  }
  return index;
}

function isSpace(code: number): boolean {
  return code === 32 || code === 9 || code === 10 || code === 13;
}

function isDigit(code: number): boolean {
  return code >= 48 && code <= 57;
}

function isNameChar(code: number): boolean {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function skipSpaces(value: string, start: number): number {
  let index = start;
  while (index < value.length && isSpace(value.charCodeAt(index))) index += 1;
  return index;
}

function parseSvgDocument(raw: string): SvgNode | undefined {
  const root: SvgNode = { name: "#root", attrs: [], children: [], text: "" };
  const stack: SvgNode[] = [root];
  let index = 0;
  while (index < raw.length) {
    const open = raw.indexOf("<", index);
    if (open < 0) {
      appendText(stack.at(-1), raw.slice(index));
      break;
    }
    if (open > index) appendText(stack.at(-1), raw.slice(index, open));
    const next = raw[open + 1];
    if (next === "?") {
      const end = raw.indexOf("?>", open + 2);
      if (end < 0) return undefined;
      index = end + 2;
      continue;
    }
    if (next === "!") {
      const end = skipDeclaration(raw, open);
      if (end < 0) return undefined;
      index = end;
      continue;
    }
    if (next === "/") {
      const close = raw.indexOf(">", open + 2);
      if (close < 0) return undefined;
      const name = raw.slice(open + 2, close).trim();
      const top = stack.at(-1);
      if (stack.length === 1 || !top || top.name !== name) return undefined;
      stack.pop();
      index = close + 1;
      continue;
    }
    const tag = parseOpenTag(raw, open);
    if (!tag) return undefined;
    const node: SvgNode = { name: tag.name, attrs: tag.attrs, children: [], text: "" };
    const parent = stack.at(-1);
    if (!parent) return undefined;
    parent.children.push(node);
    if (!tag.selfClosing) {
      stack.push(node);
      if (stack.length > MAX_SVG_DEPTH + 1) return undefined;
    }
    index = tag.end;
  }
  if (stack.length !== 1) return undefined;
  const candidates = root.children.filter((child) => child.name === "svg");
  if (root.children.length !== 1 || candidates.length !== 1) return undefined;
  return candidates[0];
}

function skipDeclaration(raw: string, start: number): number {
  if (raw.startsWith("<!--", start)) {
    const end = raw.indexOf("-->", start + 4);
    return end < 0 ? -1 : end + 3;
  }
  // CDATA and entity declarations are not emitted by KiCad and are risky.
  if (raw.startsWith("<![CDATA[", start)) return -1;
  if (/^<!ENTITY\b/iu.test(raw.slice(start))) return -1;
  if (raw.startsWith("<!DOCTYPE", start)) {
    return skipDoctype(raw, start);
  }
  // Unknown declaration: refuse rather than guessing.
  return -1;
}

function skipDoctype(raw: string, start: number): number {
  let depth = 0;
  let quote: '"' | "'" | undefined;
  for (let index = start; index < raw.length; index += 1) {
    const char = raw[index];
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
  return -1;
}

function appendText(node: SvgNode | undefined, value: string): void {
  if (!node || value.length === 0) return;
  node.text += decodeXmlText(value);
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
  if (!nameMatch) return undefined;
  const name = nameMatch[1];
  if (!name) return undefined;
  let cursor = start + nameMatch[0].length;
  const attrs: [string, string][] = [];
  while (cursor < text.length) {
    cursor = skipSpaces(text, cursor);
    const current = text[cursor];
    if (current === ">") return { name, attrs, end: cursor + 1, selfClosing: false };
    if (current === "/" && text[cursor + 1] === ">") return { name, attrs, end: cursor + 2, selfClosing: true };
    const parsed = parseAttribute(text, cursor);
    if (!parsed) return undefined;
    attrs.push(parsed.attr);
    cursor = parsed.end;
  }
  return undefined;
}

function parseAttribute(text: string, start: number): { attr: [string, string]; end: number } | undefined {
  const nameMatch = /^[\w:.-]+/u.exec(text.slice(start));
  if (!nameMatch) return undefined;
  let cursor = start + nameMatch[0].length;
  cursor = skipSpaces(text, cursor);
  let value = "";
  if (text[cursor] === "=") {
    cursor = skipSpaces(text, cursor + 1);
    const quote = text[cursor];
    if (quote === '"' || quote === "'") {
      const end = text.indexOf(quote, cursor + 1);
      if (end < 0) return undefined;
      value = decodeXmlText(text.slice(cursor + 1, end));
      cursor = end + 1;
    } else {
      const unquoted = /^[^\s>]*/u.exec(text.slice(cursor));
      if (!unquoted || unquoted[0].length === 0) return undefined;
      value = decodeXmlText(unquoted[0]);
      cursor += unquoted[0].length;
    }
  }
  return { attr: [nameMatch[0], value], end: cursor };
}

function serializeSvg(root: SvgNode, idPrefix: string, crop: Crop | undefined): string | undefined {
  const cleaned = cleanNode(root, idPrefix, 0);
  if (!cleaned) return undefined;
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
    filtered.push(["width", mm(crop.w)]);
    filtered.push(["height", mm(crop.h)]);
    filtered.push(["viewBox", [crop.x, crop.y, crop.w, crop.h].map(fmt).join(" ")]);
    return filtered;
  }
  const viewBox = attrs.find(([name]) => name === "viewBox");
  const rule = ATTRIBUTE_RULES.get("viewBox");
  if (!viewBox || !rule?.(viewBox[1])) return undefined;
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
  if (property === "fill" || property === "stroke") return COLOR.test(value);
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
  if (property === "stroke-dasharray") return value === "none" || NUMBER_LIST.test(value);
  return NUMBER_WITH_UNIT.test(value);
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
