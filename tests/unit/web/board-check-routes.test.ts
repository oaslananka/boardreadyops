import { Buffer } from "node:buffer";
import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ check: vi.fn(), access: vi.fn(), find: vi.fn(), download: vi.fn(), zip: vi.fn() }));

vi.mock("../../../apps/web/lib/board-check/check.js", async (load) => ({
  ...(await load<typeof import("../../../apps/web/lib/board-check/check.js")>()),
  checkBoard: mocks.check,
}));
vi.mock("../../../apps/web/lib/board-check/machine.js", () => ({
  machineAccess: mocks.access,
  createMachine: vi.fn(),
}));
vi.mock("../../../apps/web/lib/board-check/repository.js", () => ({
  findViewableRepository: mocks.find,
  downloadRepositoryZip: mocks.download,
  RepositoryTooLargeError: class extends Error {},
}));
vi.mock("../../../apps/web/lib/board-check/zip-reader.js", () => ({
  readProjectZip: mocks.zip,
  ZipError: class extends Error {},
}));

import { POST as tryPost } from "../../../apps/web/app/api/try/route.js";
import { POST as repositoryPost } from "../../../apps/web/app/api/v1/repositories/[repositoryId]/check/route.js";
import { resetCheckLimitForTests } from "../../../apps/web/lib/board-check/limit.js";
import { packProject } from "../../../apps/web/lib/board-check/project-files.js";

const headers = { origin: "https://site.test", host: "site.test" };
const board = gzipSync(packProject([{ path: "a.kicad_pcb", bytes: new Uint8Array([1]) }]));
const upload = (body: Uint8Array, extra: Record<string, string> = headers) =>
  tryPost(new Request("https://site.test/api/try?for=pcbway", { method: "POST", headers: extra, body }));
const repository = () =>
  repositoryPost(new Request("https://site.test/api/v1/repositories/r1/check", { method: "POST", headers }), {
    params: Promise.resolve({ repositoryId: "r1" }),
  });

beforeEach(() => {
  mocks.access.mockReturnValue({ token: "t", teamId: "a", projectId: "b" });
  mocks.check.mockResolvedValue({ report: Buffer.from("<p>r</p>") });
  mocks.find.mockResolvedValue({ id: "r1", userId: "7" });
  mocks.zip.mockResolvedValue([{ path: "a.kicad_pcb", bytes: new Uint8Array([1]) }]);
  vi.spyOn(process.stderr, "write").mockImplementation(() => true);
});

afterEach(() => {
  resetCheckLimitForTests();
  vi.clearAllMocks();
});

describe("upload route", () => {
  it("checks an uploaded project for the chosen manufacturer", async () => {
    const answer = await upload(board);
    expect(answer.status).toBe(200);
    expect(await (await answer.formData()).get("report")).toBeTruthy();
    expect(mocks.check.mock.calls[0]?.[1]).toBe("pcbway");
  });

  it("refuses another site, an unreadable body and a project without a design", async () => {
    expect((await upload(board, { origin: "https://evil.test", host: "site.test" })).status).toBe(403);
    expect((await upload(new Uint8Array([1, 2, 3]))).status).toBe(400);
    expect((await upload(gzipSync(packProject([])))).status).toBe(400);
    expect((await upload(new Uint8Array(4_100_000))).status).toBe(413);
    expect(mocks.check).not.toHaveBeenCalled();
  });

  it("says when checking is not available, fails or is asked too often", async () => {
    mocks.access.mockReturnValueOnce(undefined);
    expect((await upload(board)).status).toBe(503);
    mocks.check.mockRejectedValueOnce(new Error("no machine"));
    expect((await upload(board)).status).toBe(502);
    for (let index = 0; index < 5; index += 1) await upload(board);
    const refused = await upload(board);
    expect(refused.status).toBe(429);
    expect(refused.headers.get("retry-after")).toBe("600");
  });
});

describe("repository check route", () => {
  it("checks the default branch of a repository the person may see", async () => {
    expect((await repository()).status).toBe(200);
    expect(mocks.download).toHaveBeenCalledWith(expect.objectContaining({ id: "r1" }));
  });

  it("reads nothing for a repository that is not the person's", async () => {
    mocks.find.mockResolvedValue(undefined);
    expect((await repository()).status).toBe(404);
    expect(mocks.download).not.toHaveBeenCalled();
  });

  it("says when there is no board, and when the check fails", async () => {
    mocks.zip.mockResolvedValueOnce([]);
    expect((await repository()).status).toBe(422);
    mocks.download.mockRejectedValueOnce(new Error("no"));
    expect((await repository()).status).toBe(502);
  });
});
