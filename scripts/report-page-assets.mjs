import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build, transform } from "esbuild";

/** Import name of the static parts of the board report page. Declared in src/types/report-page.d.ts. */
export const REPORT_PAGE_MODULE = "virtual:board-report-page";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PAGE = path.join(ROOT, "src", "report", "board");
const FONT_WEIGHTS = [400, 500, 600];
const FONT_SUBSETS = ["latin", "latin-ext"];

/** Bundles the browser code, the styles, the markup and the fonts of the page into one module. */
async function reportPageModule() {
  const [script, css, body, fonts] = await Promise.all([
    pageScript(),
    pageStyles(),
    pageFile("page.html"),
    pageFonts(),
  ]);
  return `export default ${JSON.stringify({ script, css, body, fonts })};`;
}

async function pageScript() {
  const result = await build({
    entryPoints: [path.join(PAGE, "client", "main.ts")],
    absWorkingDir: ROOT,
    bundle: true,
    minify: true,
    write: false,
    platform: "browser",
    format: "iife",
    target: "es2022",
    charset: "utf8",
    legalComments: "none",
    logLevel: "silent",
  });
  return result.outputFiles[0].text.trim();
}

async function pageStyles() {
  const result = await transform(await pageFile("page.css"), { loader: "css", minify: true, legalComments: "none" });
  return result.code.trim();
}

async function pageFonts() {
  const names = FONT_WEIGHTS.flatMap((weight) => FONT_SUBSETS.map((subset) => ({ weight, subset })));
  return await Promise.all(
    names.map(async ({ weight, subset }) => ({
      weight,
      subset,
      data: (await readFile(path.join(PAGE, "fonts", `barlow-${subset}-${weight}.woff2`))).toString("base64"),
    })),
  );
}

async function pageFile(name) {
  const text = await readFile(path.join(PAGE, name), "utf8");
  // The bundle must have the same bytes on every system, whatever line ends the checkout uses.
  return text.replaceAll("\r\n", "\n");
}

export function reportPageEsbuildPlugin() {
  return {
    name: "board-report-page",
    setup(builder) {
      builder.onResolve({ filter: /^virtual:board-report-page$/ }, (args) => ({ path: args.path, namespace: "page" }));
      builder.onLoad({ filter: /.*/, namespace: "page" }, async () => ({ contents: await reportPageModule() }));
    },
  };
}

export function reportPageVitePlugin() {
  const resolvedId = `\0${REPORT_PAGE_MODULE}`;
  return {
    name: "board-report-page",
    resolveId: (id) => (id === REPORT_PAGE_MODULE ? resolvedId : undefined),
    load: (id) => (id === resolvedId ? reportPageModule() : undefined),
  };
}
