import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { summarizeFindings } from "../../../src/core/findings.js";
import type { RunResult } from "../../../src/core/result.js";

const mocks = vi.hoisted(() => ({ info: vi.fn(), getContent: vi.fn() }));

vi.mock("@actions/core", () => ({ info: mocks.info }));
vi.mock("@actions/github", () => ({
  getOctokit: () => ({ rest: { repos: { getContent: mocks.getContent } } }),
}));

import { fetchBaseBoard } from "../../../src/action/base-board.js";

const SHA = "a".repeat(40);
let workspace = "";
let root = "";

beforeEach(async () => {
  workspace = await fs.mkdtemp(path.join(os.tmpdir(), "bro-base-board-"));
  root = path.join(workspace, "hardware");
  await fs.mkdir(root);
  await fs.writeFile(path.join(root, "main.kicad_pcb"), "(kicad_pcb new)\n");
  await fs.writeFile(path.join(root, "main.kicad_pro"), "{}\n");
  vi.stubEnv("GITHUB_TOKEN", "test-token");
  vi.stubEnv("GITHUB_REPOSITORY", "octo/board");
  vi.stubEnv("GITHUB_WORKSPACE", workspace);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
  await fs.rm(workspace, { recursive: true, force: true });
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

describe("board of the base branch", () => {
  it("is written outside the workspace with the project next to it, and removed again", async () => {
    mocks.getContent.mockResolvedValue({ data: "(kicad_pcb old)\n" });
    const before = await fetchBaseBoard(runResult(), { root, sha: SHA });
    expect(mocks.getContent).toHaveBeenCalledWith({
      owner: "octo",
      repo: "board",
      path: "hardware/main.kicad_pcb",
      ref: SHA,
      mediaType: { format: "raw" },
    });
    expect(before).toMatchObject({ name: "commit aaaaaaa", variables: { KIPRJMOD: root } });
    const file = before?.file ?? "";
    expect(path.relative(workspace, file).startsWith("..")).toBe(true);
    expect(await fs.readFile(file, "utf8")).toBe("(kicad_pcb old)\n");
    expect(await fs.readFile(path.join(path.dirname(file), "main.kicad_pro"), "utf8")).toBe("{}\n");
    await before?.dispose();
    await expect(fs.access(file)).rejects.toThrow();
  });

  it("is not fetched into a picture when the change left the board alone", async () => {
    mocks.getContent.mockResolvedValue({ data: new TextEncoder().encode("(kicad_pcb new)\r\n").buffer });
    await expect(fetchBaseBoard(runResult(), { root, sha: SHA })).resolves.toBeUndefined();
  });

  it("is left out when the base has none or it cannot be read", async () => {
    mocks.getContent.mockRejectedValueOnce(Object.assign(new Error("Not Found"), { status: 404 }));
    await expect(fetchBaseBoard(runResult(), { root, sha: SHA })).resolves.toBeUndefined();
    mocks.getContent.mockRejectedValueOnce(new Error("rate limited"));
    await expect(fetchBaseBoard(runResult(), { root, sha: SHA })).resolves.toBeUndefined();
    expect(mocks.info).toHaveBeenLastCalledWith("The board before this change could not be read: rate limited");
    vi.stubEnv("GITHUB_TOKEN", "");
    await expect(fetchBaseBoard(runResult(), { root, sha: SHA })).resolves.toBeUndefined();
    expect(mocks.getContent).toHaveBeenCalledTimes(2);
  });
});
