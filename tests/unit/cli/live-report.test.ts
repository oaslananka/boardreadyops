import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { LiveReport } from "../../../src/cli/live-report.js";
import type { LiveServer } from "../../../src/cli/live-server.js";
import { summarizeFindings } from "../../../src/core/findings.js";
import type { RunResult } from "../../../src/core/result.js";
import { type BoardImages, drawBoardImages } from "../../../src/kicad/board-images.js";
import type { BoardPageData } from "../../../src/report/board/types.js";

vi.mock("../../../src/kicad/board-images.js", async (original) => ({
  ...(await original<typeof import("../../../src/kicad/board-images.js")>()),
  drawBoardImages: vi.fn(),
}));

const BOARD = `(kicad_pcb (version 20241229) (generator "pcbnew")
  (gr_rect (start 100 50) (end 160 90) (stroke (width 0.1) (type solid)) (fill no) (layer "Edge.Cuts")))`;
const RECT = { x: 0.1, y: 0.1, width: 0.8, height: 0.8 };

let published: { phase: string; data: BoardPageData }[] = [];
let photo = "A";
const server: LiveServer = {
  address: "http://127.0.0.1:1/x/",
  publish: (data, phase) => published.push({ phase, data }),
  say: () => undefined,
  close: async () => undefined,
};

function images(only: string | undefined): BoardImages {
  const drawn = { group: "copper" as const, layer: "F.Cu", svg: "<svg/>" };
  return {
    layers: { front: only === "photos" ? [] : [drawn], back: [], inner: [] },
    photo: only === "layers" ? {} : { front: { png: Buffer.from(photo), width: 10, height: 10, rect: RECT } },
    reasons: ["the same reason"],
    toPicture: () => undefined,
  };
}

beforeEach(() => {
  published = [];
  photo = "A";
  vi.mocked(drawBoardImages).mockReset();
  vi.mocked(drawBoardImages).mockImplementation(async (_file, options) => images(options?.only));
});

async function project(): Promise<{ root: string; result: RunResult }> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "bro-live-report-"));
  onTestFinished(() => fs.rm(root, { recursive: true, force: true }));
  await fs.writeFile(path.join(root, "board.kicad_pcb"), BOARD);
  const files = { boardFiles: ["board.kicad_pcb"], schematicFiles: [], jobsetFiles: [] };
  return { root, result: resultOf([{ projectFile: "board.kicad_pro", root: ".", ...files }]) };
}

function resultOf(projects: RunResult["projects"]): RunResult {
  return {
    schemaVersion: 1,
    tool: { name: "boardreadyops", version: "1.0.0" },
    summary: summarizeFindings([], "high"),
    projects,
    findings: [],
    fabrication: { bom: [], outputs: [] },
    generatedAt: "2026-12-23T10:00:00.000Z",
  };
}

const front = (index: number) => published[index]?.data.photos.front?.src;
const encoded = (text: string) => `data:image/png;base64,${Buffer.from(text).toString("base64")}`;

describe("live report", () => {
  it("shows findings and layers first, then the photo, and draws an unchanged board only once", async () => {
    const { root, result } = await project();
    const report = new LiveReport(server, { root });
    const shown = vi.fn();
    const run = { result, checks: [], signal: new AbortController().signal, onShown: shown };
    await report.show(run);
    expect(published.map(({ phase }) => phase)).toEqual(["drawing", "ready"]);
    expect(published[0]?.data.layers).toEqual({ F_Cu: "<svg/>" });
    expect(front(0)).toBeUndefined();
    expect(front(1)).toBe(encoded("A"));
    expect(shown).toHaveBeenCalledTimes(2);

    await report.show(run);
    expect(drawBoardImages).toHaveBeenCalledTimes(2);
    expect(published[2]).toEqual(published[1]);

    await fs.appendFile(path.join(root, "board.kicad_pcb"), "\n");
    photo = "B";
    await report.show(run);
    // The old photo stays until the new one is there, so that the board does not disappear.
    expect([front(3), front(4)]).toEqual([encoded("A"), encoded("B")]);
    expect(published.map(({ phase }) => phase).slice(3)).toEqual(["drawing", "ready"]);
  });

  it("shows nothing of a run that a newer save ended", async () => {
    const { root, result } = await project();
    const report = new LiveReport(server, { root });
    const old = new AbortController();
    vi.mocked(drawBoardImages).mockImplementation(async (_file, options) => {
      if (options?.only === "photos") old.abort();
      return images(options?.only);
    });
    await expect(report.show({ result, checks: [], signal: old.signal })).rejects.toThrow();
    expect(published.map(({ phase }) => phase)).toEqual(["drawing"]);
  });

  it("shows the lists of a project without a board", async () => {
    const report = new LiveReport(server, { root: os.tmpdir() });
    await report.show({ result: resultOf([]), checks: [], signal: new AbortController().signal });
    expect(published.map(({ phase, data }) => [phase, data.box])).toEqual([["ready", undefined]]);
  });
});
