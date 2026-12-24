import { describe, expect, it, vi } from "vitest";
import {
  type BoardReportDependencies,
  boardPicture,
  hasBoardReport,
  loadBoardReport,
} from "../../../apps/web/lib/board-report.js";

const run = { id: "8d0f9f9a-0000-4000-8000-000000000001", repository: "acme/board" };
const source = { githubInstallationId: 7, owner: "acme", repository: "board", workflowRunId: "123" };
const environment = { DATABASE_URL: "postgres://unused", NODE_ENV: "production" };
const report = "<!doctype html>\n<title>board</title>";
const artifact = { id: 5, name: "boardreadyops.report.html", expired: false, size_in_bytes: 100 };

function github(options: { artifacts?: unknown[]; location?: string; body?: string } = {}) {
  return vi.fn(async (input: unknown, _init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/actions/runs/123/artifacts")) {
      return Response.json({ artifacts: options.artifacts ?? [{ id: 4, name: "boardreadyops" }, artifact] });
    }
    if (url.endsWith("/actions/artifacts/5/zip")) {
      return new Response(null, {
        status: 302,
        headers: { location: options.location ?? "https://blobs.example/report" },
      });
    }
    return new Response(options.body ?? report);
  });
}

function dependencies(fetcher: ReturnType<typeof github>, found: typeof source | undefined = source) {
  return {
    fetch: fetcher as unknown as typeof fetch,
    installationToken: async () => "installation-token",
    findSource: async () => found,
  } satisfies BoardReportDependencies;
}

describe("board report of a hosted run", () => {
  it("reads the report and keeps the token away from the file host", async () => {
    const fetcher = github();
    expect(await loadBoardReport(run, environment, dependencies(fetcher))).toBe(report);
    const [address, init] = fetcher.mock.calls.at(-1) ?? [];
    expect(address).toBe("https://blobs.example/report");
    expect(init?.headers).toBeUndefined();
  });

  it("reports whether one exists without downloading it", async () => {
    const fetcher = github();
    expect(await hasBoardReport(run, environment, dependencies(fetcher))).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["GitHub no longer keeps it", { artifacts: [{ ...artifact, expired: true }] }],
    ["it is too large", { artifacts: [{ ...artifact, size_in_bytes: 9 * 1024 * 1024 }] }],
    ["the address is not encrypted", { location: "http://blobs.example/report" }],
    ["the file is not a report", { body: '{"message":"no"}' }],
  ])("shows nothing when %s", async (_case, options) => {
    expect(await loadBoardReport(run, environment, dependencies(github(options)))).toBeUndefined();
  });

  it("refuses a source that is not the authorized repository", async () => {
    const fetcher = github();
    const other = dependencies(fetcher, { ...source, repository: "other" });
    expect(await loadBoardReport(run, environment, other)).toBeUndefined();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("never fails the page", async () => {
    const failing = dependencies(github());
    failing.installationToken = async () => {
      throw new Error("GitHub is down");
    };
    expect(await hasBoardReport(run, environment, failing)).toBe(false);
  });
});

describe("board picture inside a report", () => {
  const withPhoto = (src: string) =>
    `<!doctype html><script type="application/json" id="data">${JSON.stringify({ photos: { front: { src } } })}</script>`;

  it("returns the raster photograph", () => {
    const picture = boardPicture(withPhoto("data:image/png;base64,iVBORw0KGgo="));
    expect(picture?.type).toBe("image/png");
    expect(picture?.bytes.subarray(1, 4).toString("ascii")).toBe("PNG");
  });

  it.each(["data:image/svg+xml;base64,PHN2Zz4=", "data:text/html;base64,PGI+", "https://example.com/board.png"])(
    "refuses %s",
    (source) => {
      expect(boardPicture(withPhoto(source))).toBeUndefined();
    },
  );

  it("shows nothing for a report without data", () => {
    expect(boardPicture("<!doctype html><p>no data</p>")).toBeUndefined();
    expect(boardPicture('<script type="application/json" id="data">{</script>')).toBeUndefined();
  });
});
