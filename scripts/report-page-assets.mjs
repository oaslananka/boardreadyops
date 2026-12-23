import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

/** Import name of the static parts of the board report page. Declared in src/types/report-page.d.ts. */
export const REPORT_PAGE_MODULE = "virtual:board-report-page";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PAGE = path.join(ROOT, "src", "report", "board");
const FONT_WEIGHTS = [400, 500, 600];
const FONT_SUBSETS = ["latin", "latin-ext"];

const COMMON = { absWorkingDir: ROOT, bundle: true, minify: true, write: false, charset: "utf8", logLevel: "silent" };

/** Bundles the browser code, the styles, the markup and the fonts of the page into one module. */
async function reportPageModule() {
  const [script, liveScript, css] = await Promise.all([
    pageScript("main.ts"),
    pageScript("live-main.ts"),
    pageStyles(),
  ]);
  const fonts = FONT_WEIGHTS.flatMap((weight) => FONT_SUBSETS.map((subset) => ({ weight, subset })));
  const imports = fonts.map(
    ({ weight, subset }, index) => `import font${index} from "./fonts/barlow-${subset}-${weight}.woff2";`,
  );
  const entries = fonts.map(
    ({ weight, subset }, index) => `{ weight: ${weight}, subset: "${subset}", data: font${index} }`,
  );
  const result = await build({
    ...COMMON,
    minify: false,
    stdin: {
      contents: [
        `import body from "./page.html";`,
        ...imports,
        `export default { script: ${JSON.stringify(script)}, liveScript: ${JSON.stringify(liveScript)}, css: ${JSON.stringify(css)}, body, fonts: [${entries.join(", ")}] };`,
      ].join("\n"),
      resolveDir: PAGE,
    },
    format: "esm",
    loader: { ".html": "text", ".woff2": "base64" },
  });
  return result.outputFiles[0].text;
}

async function pageScript(entry) {
  const result = await build({
    ...COMMON,
    entryPoints: [path.join(PAGE, "client", entry)],
    platform: "browser",
    format: "iife",
    target: "es2022",
    legalComments: "none",
  });
  return result.outputFiles[0].text.trim();
}

async function pageStyles() {
  const result = await build({ ...COMMON, entryPoints: [path.join(PAGE, "page.css")], legalComments: "none" });
  return result.outputFiles[0].text.trim();
}

export function reportPageEsbuildPlugin() {
  return {
    name: "board-report-page",
    setup(builder) {
      builder.onResolve({ filter: /^virtual:board-report-page$/ }, (args) => ({ path: args.path, namespace: "page" }));
      builder.onLoad({ filter: /.*/, namespace: "page" }, async () => ({
        contents: await reportPageModule(),
        loader: "js",
      }));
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
