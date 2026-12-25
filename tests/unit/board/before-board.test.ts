import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBoardReport } from "../../../src/board/board-report.js";
import { summarizeFindings } from "../../../src/core/findings.js";
import type { RunResult } from "../../../src/core/result.js";

const mocks = vi.hoisted(() => ({ drawBoardImages: vi.fn() }));

vi.mock("../../../src/kicad/board-images.js", async (original) => ({
  ...(await original<typeof import("../../../src/kicad/board-images.js")>()),
  drawBoardImages: mocks.drawBoardImages,
}));

const BOARD = `(kicad_pcb (version 20241229) (generator "pcbnew")
  (general (thickness 1.6))
  (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (44 "Edge.Cuts" user))
  (gr_rect (start 100 50) (end 160 90) (layer "Edge.Cuts")))`;

let root = "";

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "bro-before-"));
  await fs.writeFile(path.join(root, "main.kicad_pcb"), BOARD);
  await fs.writeFile(path.join(root, "earlier.kicad_pcb"), BOARD);
});

afterEach(async () => {
  vi.resetAllMocks();
  await fs.rm(root, { recursive: true, force: true });
});

function runResult(): RunResult {
  return {
    schemaVersion: 1,
    tool: { name: "boardreadyops", version: "1.75.0" },
    summary: summarizeFindings([], "high"),
    projects: [
      { projectFile: "main.kicad_pro", root, schematicFiles: [], boardFiles: ["main.kicad_pcb"], jobsetFiles: [] },
    ],
    findings: [],
    fabrication: { bom: [], outputs: [] },
    generatedAt: "2026-12-23T11:15:42.000Z",
  };
}

const drawn = (photo: boolean) => ({
  layers: { front: [], back: [], inner: [] },
  photo: photo
    ? { front: { png: Buffer.from("x"), width: 10, height: 10, rect: { x: 0.25, y: 0.25, width: 0.5, height: 0.5 } } }
    : {},
  reasons: [],
});

describe("board before the change", () => {
  it("is drawn as photos only, placed in the millimetres of the board", async () => {
    mocks.drawBoardImages.mockResolvedValue(drawn(true));
    const earlier = path.join(root, "earlier.kicad_pcb");
    const { data } = await createBoardReport(runResult(), {
      root,
      before: { name: "commit 1a2b3c4", file: earlier, variables: { KIPRJMOD: root } },
    });
    expect(data.before).toEqual({
      name: "commit 1a2b3c4",
      photos: { front: { src: "data:image/png;base64,eA==", rect: [70, 30, 120, 80] } },
    });
    expect(mocks.drawBoardImages).toHaveBeenLastCalledWith(earlier, { only: "photos", variables: { KIPRJMOD: root } });
  });

  it("is left out when there is no picture of it", async () => {
    mocks.drawBoardImages.mockResolvedValueOnce(drawn(true)).mockResolvedValueOnce(drawn(false));
    const { data } = await createBoardReport(runResult(), {
      root,
      before: { name: "commit 1a2b3c4", file: path.join(root, "earlier.kicad_pcb") },
    });
    expect(data.before).toBeUndefined();
  });
});
