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

/** The report as one HTML file that needs no network and no other file. */
export function boardPageHtml(data: BoardPageData): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${contentPolicy()}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeText(data.project)} board report</title>
<style>${fontFaces()}${page.css}</style>
</head>
<body>
${page.body}
<script type="application/json" id="data">${embeddedJson(data)}</script>
<script>${page.script}</script>
</body>
</html>
`;
}

/** The page runs only its own script and loads nothing, whatever the names in a design contain. */
function contentPolicy(): string {
  const script = createHash("sha256").update(page.script, "utf8").digest("base64");
  return [
    "default-src 'none'",
    `script-src 'sha256-${script}'`,
    "style-src 'unsafe-inline'",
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
