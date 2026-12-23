import { createHash } from "node:crypto";
import page from "virtual:board-report-page";
import type { BoardPageData } from "./types.js";

/** Characters of each font file, so that a browser only decodes what a page uses. */
const UNICODE_RANGES = new Map([
  [
    "latin",
    "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
  ],
  [
    "latin-ext",
    "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF",
  ],
]);

const FONT_NOTICE =
  "/* Barlow: Copyright 2017 The Barlow Project Authors (https://github.com/jpt/barlow), SIL Open Font License 1.1 */";

/**
 * The report as one HTML file that needs no network and no other file.
 * With a version it is the page of a watched project, which asks its own server for newer results.
 */
export function boardPageHtml(data: BoardPageData, live?: { version: number }): string {
  const scripts = live ? [page.script, page.liveScript] : [page.script];
  const styles = `${fontFaces()}${page.css}`;
  return `<!DOCTYPE html>
<html lang="en"${live ? ` data-version="${live.version}"` : ""}>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${contentPolicy(scripts, styles, live !== undefined)}">
<meta name="viewport" content="width=device-width, initial-scale=1">
${live ? NO_ICON_HTML : ""}<title>${escapeText(data.project)} board report</title>
<style>${styles}</style>
</head>
<body>
${page.body}
<script type="application/json" id="data">${embeddedJson(data)}</script>
${scripts.map((script) => `<script>${script}</script>`).join("\n")}
</body>
</html>
`;
}

/** Without this the browser asks the local server for an icon that it does not have. */
const NO_ICON_HTML = '<link rel="icon" href="data:,">\n';

/**
 * The page runs only its own scripts and style sheet and loads nothing, whatever the names in a design contain.
 * The script sets positions through `element.style`, which the policy does not restrict.
 */
function contentPolicy(scripts: readonly string[], styles: string, live: boolean): string {
  const hashOf = (text: string): string => `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`;
  return [
    "default-src 'none'",
    `script-src ${scripts.map(hashOf).join(" ")}`,
    ...(live ? ["connect-src 'self'"] : []),
    `style-src ${hashOf(styles)}`,
    "img-src data: blob:",
    "font-src data:",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}

function fontFaces(): string {
  const faces = page.fonts
    .map(({ weight, subset, data }) => {
      const range = UNICODE_RANGES.get(subset) ?? "U+0-10FFFF";
      return `@font-face{font-family:Barlow;font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${data}) format("woff2");unicode-range:${range}}`;
    })
    .join("");
  return FONT_NOTICE + faces;
}

/** Without a "<" the text cannot end the script element that holds it. */
function embeddedJson(data: BoardPageData): string {
  return JSON.stringify(data).replaceAll("<", String.raw`\u003c`);
}

function escapeText(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
