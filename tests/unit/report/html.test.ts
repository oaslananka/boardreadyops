// @vitest-environment happy-dom
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { HtmlValidate } from "html-validate";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createBoardReport } from "../../../src/board/board-report.js";
import { writeReports } from "../../../src/cli/output.js";
import { validateConfig } from "../../../src/core/config.js";
import { createFinding, summarizeFindings } from "../../../src/core/findings.js";
import type { RunResult } from "../../../src/core/result.js";
import { Page } from "../../../src/report/board/client/page.js";
import { boardPageHtml } from "../../../src/report/board/page.js";
import type { BoardPageData } from "../../../src/report/board/types.js";
import { sampleData } from "./client/sample.js";

const NO_KICAD = path.join(os.tmpdir(), "no-such-kicad-cli");
const BOARD = `(kicad_pcb (version 20240108) (generator "test")
  (title_block (rev "C"))
  (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (44 "Edge.Cuts" user))
  (gr_rect (start 100 50) (end 160 90) (layer "Edge.Cuts") (width 0.1))
  (footprint "R_0402" (layer "B.Cu") (at 110 60) (property "Reference" "R1") (property "Value" "10k")))`;

/** The script element with the given start tag, as a browser would cut it out. */
function script(html: string, tag: string): string {
  const start = html.lastIndexOf(tag) + tag.length;
  return html.slice(start, html.indexOf("</script", start));
}

function dataOf(html: string): BoardPageData {
  return JSON.parse(script(html, '<script type="application/json" id="data">')) as BoardPageData;
}

function result(): RunResult {
  const findings = [
    createFinding({
      ruleId: "bom.missing-mpn",
      severity: "high",
      message: "R1 is missing an MPN.",
      project: "hw/main.kicad_pro",
      resource: { path: "hw/main.kicad_pcb", kind: "pcb" },
      details: { reference: "R1" },
    }),
  ];
  return {
    schemaVersion: 1,
    tool: { name: "boardreadyops", version: "1.0.2" },
    summary: summarizeFindings(findings, "high"),
    projects: [
      {
        projectFile: "hw/main.kicad_pro",
        root: "hw",
        schematicFiles: [],
        boardFiles: ["hw/antenna.kicad_pcb", "hw/main.kicad_pcb"],
        jobsetFiles: [],
      },
    ],
    findings,
    fabrication: { bom: [], outputs: [] },
    generatedAt: "2026-05-22T00:00:00.000Z",
  };
}

async function writeProject(board = BOARD): Promise<string> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "boardreadyops-html-report-"));
  await fs.mkdir(path.join(root, "hw"));
  await fs.writeFile(path.join(root, "hw/main.kicad_pcb"), board);
  return root;
}

const silent = { write: () => true } as unknown as NodeJS.WritableStream;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the file of the HTML report", () => {
  it("is valid HTML", async () => {
    const validator = new HtmlValidate({
      extends: ["html-validate:recommended"],
      // The styles and the script are part of the file, and hidden parts are filled by the script.
      rules: { "require-sri": "off", "no-inline-style": "off", "long-title": "off" },
    });
    const report = await validator.validateString(boardPageHtml(sampleData()));
    const messages = report.results.flatMap((entry) => entry.messages);
    expect(messages.map((message) => `${message.ruleId}: ${message.message}`)).toEqual([]);
  });

  it("allows only its own script and loads nothing from the network", () => {
    const html = boardPageHtml(sampleData());
    const policy = /http-equiv="Content-Security-Policy" content="([^"]+)"/u.exec(html)?.[1] ?? "";
    const hash = createHash("sha256").update(script(html, "<script>")).digest("base64");
    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain(`script-src 'sha256-${hash}'`);
    expect(policy).not.toMatch(/https?:/u);
    expect(html).not.toMatch(/<link|<script src|@import|url\((?!data:)/u);
  });

  it("allows only its own style sheet", () => {
    const html = boardPageHtml(sampleData());
    const policy = /http-equiv="Content-Security-Policy" content="([^"]+)"/u.exec(html)?.[1] ?? "";
    const styles = html.slice(html.indexOf("<style>") + "<style>".length, html.indexOf("</style>"));
    expect(policy).toContain(`style-src 'sha256-${createHash("sha256").update(styles).digest("base64")}'`);
    expect(policy).not.toContain("unsafe-");
    expect(html).not.toMatch(/\sstyle="/u);
  });

  it("keeps names from the design out of the markup", () => {
    const hostile = `</script><script>alert(1)</script><!-- $& $1 "quoted" 'single'`;
    const html = boardPageHtml(sampleData({ project: hostile, revision: hostile }));
    expect(dataOf(html).project).toBe(hostile);
    expect(html).not.toContain("<script>alert(1)");
    expect(html).toContain("&lt;/script&gt;&lt;script&gt;alert(1)");
    expect(html.match(/<\/script>/gu)).toHaveLength(2);
  });

  it("has no WCAG A or AA violations on any tab", async () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe(): void {}
      },
    );
    const html = boardPageHtml(sampleData());
    document.documentElement.lang = "en";
    document.head.innerHTML = "<title>Board report</title>";
    document.body.innerHTML = html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
    new Page(sampleData()).start();
    const { default: axe } = await import("axe-core");
    for (const tab of ["problems", "parts", "checks"]) {
      document.querySelector<HTMLElement>(`[data-tab="${tab}"]`)?.click();
      document.querySelector<HTMLElement>(".group > button")?.click();
      const { violations } = await axe.run(document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
      });
      expect(violations.map((violation) => `${tab}: ${violation.id}: ${violation.help}`)).toEqual([]);
    }
  });
});

describe("writing the HTML report", () => {
  it("draws the board from its file when KiCad is missing and says what is not shown", async () => {
    const root = await writeProject();
    const onDraw = vi.fn();
    const data = dataOf((await createBoardReport(result(), { root, kicadCli: NO_KICAD, onDraw })).page);
    expect(onDraw).toHaveBeenCalledOnce();
    expect(data).toMatchObject({
      project: "main",
      revision: "C",
      copper: 2,
      box: [100, 50, 60, 40],
      region: [93, 46, 74, 48],
      photos: {},
      layers: {},
      parts: [{ ref: "R1", side: "back", x: 110, y: 60 }],
    });
    expect(data.outline).toMatch(/^M/u);
    expect(data).not.toHaveProperty("kicad");
    expect(data.groups[0]?.places[0]).toMatchObject({ x: 110, y: 60, side: "back" });
    expect(data.evidence[0]).toMatchObject({ title: "Board drawing", rows: [["Missing", expect.any(String)]] });
  });

  it("still lists the problems when the board cannot be read", async () => {
    const root = await writeProject("not a board");
    const data = dataOf((await createBoardReport(result(), { root, kicadCli: NO_KICAD })).page);
    expect(data.groups).toHaveLength(1);
    expect(data).not.toHaveProperty("box");
    expect(data.evidence[0]?.rows).toEqual([["Missing", "hw/main.kicad_pcb could not be read"]]);
  });

  it("stops when the run is cancelled", async () => {
    const root = await writeProject();
    const signal = AbortSignal.abort(new Error("stopped"));
    await expect(createBoardReport(result(), { root, kicadCli: NO_KICAD, signal })).rejects.toThrow("stopped");
  });

  it("writes to the configured path and links the other files of the run", async () => {
    const root = await writeProject();
    const report = { html: "build/report.html", json: "build/report.json" };
    const written = await writeReports(
      result(),
      root,
      {},
      { config: { version: 1, report }, errors: [] },
      silent,
      "en",
      { kicadCli: NO_KICAD },
    );
    expect(written.get("html")).toBe(path.join(root, "build/report.html"));
    const data = dataOf(await fs.readFile(path.join(root, "build/report.html"), "utf8"));
    expect(data.evidence.flatMap((section) => section.links ?? [])).toEqual([["JSON report", "report.json"]]);
  });

  it("accepts a path or false in the configuration", () => {
    expect(validateConfig({ version: 1, report: { html: "build/report.html" } })).toEqual([]);
    expect(validateConfig({ version: 1, report: { html: false } })).toEqual([]);
  });
});
