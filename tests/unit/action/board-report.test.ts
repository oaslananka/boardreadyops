import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { summarizeFindings } from "../../../src/core/findings.js";
import type { RunResult } from "../../../src/core/result.js";

const mocks = vi.hoisted(() => ({ warning: vi.fn(), uploadArtifact: vi.fn() }));

vi.mock("@actions/core", () => ({ warning: mocks.warning }));
vi.mock("@actions/github", () => ({ context: { payload: {} }, getOctokit: vi.fn() }));
vi.mock("@actions/artifact", () => ({
  DefaultArtifactClient: class {
    uploadArtifact = mocks.uploadArtifact;
  },
}));

import { writeBoardReport } from "../../../src/action/board-report.js";
import { uploadBoardReport } from "../../../src/action/upload.js";

const result: RunResult = {
  schemaVersion: 1,
  tool: { name: "boardreadyops", version: "1.75.0" },
  summary: summarizeFindings([], "high"),
  projects: [],
  findings: [],
  fabrication: { bom: [], outputs: [] },
  generatedAt: "2026-12-23T11:15:42.000Z",
};
let root = "";

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "bro-action-report-"));
  vi.stubEnv("GITHUB_ACTIONS", "true");
  vi.stubEnv("GITHUB_SERVER_URL", "https://github.com");
  vi.stubEnv("GITHUB_REPOSITORY", "octo/board");
  vi.stubEnv("GITHUB_RUN_ID", "900");
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
  await fs.rm(root, { recursive: true, force: true });
});

describe("board report of the Action", () => {
  it("is one HTML file with the comparison", async () => {
    const file = path.join(root, "out", "board.html");
    const report = await writeBoardReport(result, file, { root, base: { result, sha: "a".repeat(40) } });
    expect(report).toMatchObject({ file, data: { compared: "commit aaaaaaa" } });
    expect(await fs.readFile(file, "utf8")).toMatch(/^<!doctype html>/iu);
  });

  it("is left out when it is switched off or cannot be written, and the comment still gets its data", async () => {
    const off = await writeBoardReport(result, undefined, { root });
    expect(off).not.toHaveProperty("file");
    expect(mocks.warning).not.toHaveBeenCalled();
    const failed = await writeBoardReport(result, root, { root });
    expect(failed).toEqual(off);
    expect(mocks.warning).toHaveBeenCalledWith(expect.stringContaining("The board report could not be written"));
  });

  it("is uploaded as a file that a browser can open", async () => {
    mocks.uploadArtifact.mockResolvedValue({ id: 5 });
    const file = path.join(root, "board.html");
    await expect(uploadBoardReport(file, root)).resolves.toBe(
      "https://github.com/octo/board/actions/runs/900/artifacts/5",
    );
    expect(mocks.uploadArtifact).toHaveBeenCalledWith("board.html", [file], root, {
      retentionDays: 14,
      skipArchive: true,
    });
  });

  it("has no address when it was not uploaded", async () => {
    mocks.uploadArtifact.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("name is taken"));
    await expect(uploadBoardReport("board.html", root)).resolves.toBeUndefined();
    await expect(uploadBoardReport("board.html", root)).resolves.toBeUndefined();
    expect(mocks.warning).toHaveBeenCalledWith("The board report could not be uploaded on its own: name is taken");
    vi.stubEnv("GITHUB_ACTIONS", "");
    await expect(uploadBoardReport("board.html", root)).resolves.toBeUndefined();
    expect(mocks.uploadArtifact).toHaveBeenCalledTimes(2);
  });
});
