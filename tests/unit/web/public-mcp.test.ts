import { Buffer } from "node:buffer";
import { deflateRawSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetCheckLimitForTests } from "../../../apps/web/lib/board-check/limit.js";
import type { Machine } from "../../../apps/web/lib/board-check/machine.js";
import { checkPublicRepository } from "../../../apps/web/lib/public-check/check.js";
import { type PublicMcpContext, servePublicMcp } from "../../../apps/web/lib/public-check/mcp.js";
import { boardPicture } from "../../../apps/web/lib/public-check/picture.js";
import {
  downloadPublicRepositoryZip,
  PublicRepositoryNotFoundError,
  publicRepository,
} from "../../../apps/web/lib/public-check/repository.js";
import { summarizeFindings } from "../../../apps/web/lib/public-check/summary.js";
import { encodePng } from "../../../src/util/png.js";

const access = { token: "t", teamId: "a", projectId: "b" };

/** A ZIP with one file, with only the fields the reader looks at. */
function zip(name: string): Buffer {
  const data = deflateRawSync(Buffer.from("x"));
  const file = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(file.length, 26);
  const head = Buffer.alloc(46);
  head.writeUInt32LE(0x02014b50, 0);
  head.writeUInt16LE(8, 10);
  head.writeUInt32LE(data.length, 20);
  head.writeUInt32LE(1, 24);
  head.writeUInt16LE(file.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(head.length + file.length, 12);
  end.writeUInt32LE(local.length + file.length + data.length, 16);
  return Buffer.concat([local, file, data, head, file, end]);
}

const findings = JSON.stringify({
  findings: [
    { ruleId: "kicad.drc.clearance", severity: "low", message: "near", resource: { path: "a.kicad_pcb" } },
    { ruleId: "bom.missing_mpn", severity: "high", message: "no part number", resource: { path: "a.kicad_sch" } },
    { ruleId: "bom.missing_mpn", severity: "high", message: "none", resource: { path: "a.kicad_sch" } },
  ],
  notChecked: [{ ruleId: "supply.risk" }],
});

/** A report page that carries a drawn board of 40 × 20 mm, as the real one does. */
function reportPage(): string {
  const png = encodePng({ width: 40, height: 20, data: Buffer.alloc(40 * 20 * 4, 200) });
  const photo = { src: `data:image/png;base64,${png.toString("base64")}`, rect: [0, 0, 40, 20] };
  const data = { box: [0, 0, 40, 20], photos: { front: photo }, groups: [] };
  return `<html><script type="application/json" id="data">${JSON.stringify(data)}</script></html>`;
}

function machine(page = reportPage()): Machine {
  return {
    write: async () => undefined,
    run: async () => 0,
    read: async (name) => Buffer.from(name.endsWith(".json") ? findings : page),
    stop: async () => undefined,
  };
}

const context: PublicMcpContext = {
  caller: "1.2.3.4",
  access,
  site: "https://site.test",
  dependencies: { download: async () => zip("hw/a.kicad_pcb"), start: async () => machine() },
};

/** One call as a client without sessions sends it. */
async function call(method: string, params: unknown, ctx: PublicMcpContext = context) {
  const request = new Request("https://site.test/mcp/check", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const response = await servePublicMcp(request, ctx);
  const body = await response.text();
  const data = body.startsWith("{") ? body : body.slice(body.indexOf("data: ") + 6).split("\n")[0];
  return JSON.parse(String(data)) as { result: Record<string, never> & { [key: string]: unknown } };
}

const tool = async (name: string, args: unknown, ctx?: PublicMcpContext) =>
  (await call("tools/call", { name, arguments: args }, ctx)).result as unknown as {
    isError?: boolean;
    content: Array<{ text: string }>;
    structuredContent?: Record<string, unknown>;
  };

beforeEach(() => vi.spyOn(process.stderr, "write").mockImplementation(() => true));
afterEach(() => resetCheckLimitForTests());

describe("public repository", () => {
  it("takes owner/name and github.com addresses, and nothing else", () => {
    expect(publicRepository("https://github.com/Own-er/board.git")?.fullName).toBe("Own-er/board");
    expect(publicRepository(" owner/board_1.0/ ")?.fullName).toBe("owner/board_1.0");
    for (const bad of ["owner", "owner/..", "../board", "a/b/c", "https://example.com/a/b", "o/b?x=1"]) {
      expect(publicRepository(bad), bad).toBeUndefined();
    }
  });

  it("is read without any credential", async () => {
    const asked: string[] = [];
    const repository = { owner: "o", name: "b", fullName: "o/b" };
    await downloadPublicRepositoryZip(repository, async (url) => {
      asked.push(url);
      return new Response("zip");
    });
    expect(asked).toEqual(["https://codeload.github.com/o/b/zip/HEAD"]);
    await expect(
      downloadPublicRepositoryZip(repository, async () => new Response("", { status: 404 })),
    ).rejects.toBeInstanceOf(PublicRepositoryNotFoundError);
    await expect(
      downloadPublicRepositoryZip(repository, async () => new Response("", { status: 500 })),
    ).rejects.toThrow("500");
  });

  it("says why a repository cannot be checked", async () => {
    const repository = { owner: "o", name: "b", fullName: "o/b" };
    const check = (download: () => Promise<Uint8Array>) =>
      checkPublicRepository(repository, "jlcpcb", access, { download, start: async () => machine() });
    await expect(check(async () => zip("notes.txt"))).rejects.toThrow("no KiCad board");
    await expect(check(async () => Buffer.from("not a zip, only some words here"))).rejects.toThrow("too large");
    await expect(
      check(async () => {
        throw new PublicRepositoryNotFoundError();
      }),
    ).rejects.toThrow("no public repository o/b");
  });
});

describe("findings summary", () => {
  it("groups by rule, worst first, and names what was not checked", () => {
    const summary = summarizeFindings(findings);
    expect(summary.verdict).toBe("fix_before_ordering");
    expect(summary.problems).toMatchObject({ high: 2, low: 1 });
    expect(summary.rules.map((rule) => [rule.ruleId, rule.count])).toEqual([
      ["bom.missing_mpn", 2],
      ["kicad.drc.clearance", 1],
    ]);
    expect(summary.notChecked).toEqual(["supply.risk"]);
    expect(summarizeFindings("{}").verdict).toBe("nothing_found");
  });

  it("names KiCad's own rules and says how to fix them", () => {
    const kicad = {
      ruleId: "drc.net_conflict",
      severity: "medium",
      message: "No corresponding pin found in schematic",
      fix: {
        description: "Pad net disagrees with schematic (net A). The board may be wired wrong.",
        steps: ["Update PCB from Schematic.", "Run DRC.", "Save.", "A fourth step."],
      },
    };
    const bare = { ruleId: "erc.pin_to_pin", severity: "low", message: "Pins conflict" };
    const { rules } = summarizeFindings(JSON.stringify({ findings: [kicad, bare] }));
    expect(rules.map((rule) => [rule.title, rule.howToFix])).toEqual([
      ["Pad net disagrees with schematic", ["Update PCB from Schematic.", "Run DRC.", "Save."]],
      ["Pin to pin", []],
    ]);
  });
});

describe("public MCP server", () => {
  it("offers two read-only tools", async () => {
    const { result } = await call("tools/list", {});
    const tools = result.tools as unknown as Array<{ name: string; annotations: { readOnlyHint: boolean } }>;
    expect(tools.map((entry) => entry.name)).toEqual(["check_board", "explain_rule"]);
    expect(tools.every((entry) => entry.annotations.readOnlyHint)).toBe(true);
  });

  it("checks a public repository and links to the board", async () => {
    const answer = await tool("check_board", { repository: "o/b" });
    expect(answer.structuredContent).toMatchObject({
      repository: "o/b",
      verdict: "fix_before_ordering",
      seeItOnTheBoard: "https://site.test/try?github=o/b",
    });
  });

  it("shows a view beside the answer and offers a ready-made question", async () => {
    const listed = (await call("tools/list", {})).result.tools as unknown as Array<{ _meta?: { ui?: unknown } }>;
    expect(listed[0]?._meta?.ui).toEqual({ resourceUri: "ui://boardreadyops/board.html" });
    const read = (await call("resources/read", { uri: "ui://boardreadyops/board.html" })).result.contents;
    expect((read as unknown as Array<{ mimeType: string; text: string }>)[0]).toMatchObject({
      mimeType: "text/html;profile=mcp-app",
      text: expect.stringContaining("Open the board report"),
    });
    const prompt = await call("prompts/get", { name: "check_before_ordering", arguments: { repository: "o/b" } });
    expect(JSON.stringify(prompt.result.messages)).toContain("check_board on o/b");
  });

  it("adds a picture of the board when the report has a drawing", async () => {
    const drawn = await tool("check_board", { repository: "o/b" });
    expect(drawn.content[1]).toMatchObject({ type: "image", mimeType: "image/png" });
    const bare = { download: async () => zip("hw/a.kicad_pcb"), start: async () => machine("<html></html>") };
    const plain = await tool("check_board", { repository: "o/b" }, { ...context, dependencies: bare });
    expect(plain.content).toHaveLength(1);
    expect(boardPicture(Buffer.from('<script type="application/json" id="data">not json</script>'))).toBeUndefined();
  });

  it("explains a rule", async () => {
    const answer = await tool("explain_rule", { ruleId: "bom.compliance" });
    expect(answer.structuredContent).toMatchObject({ ruleId: "bom.compliance", defaultSeverity: "high" });
    expect((await tool("explain_rule", { ruleId: "no.such" })).isError).toBe(true);
  });

  it("refuses with a sentence", async () => {
    const said = async (args: unknown, ctx?: PublicMcpContext) => {
      const answer = await tool("check_board", args, ctx);
      expect(answer.isError).toBe(true);
      return answer.content[0]?.text;
    };
    await expect(said({ repository: "nonsense" })).resolves.toContain("owner/name");
    await expect(said({ repository: "o/b" }, { ...context, access: undefined })).resolves.toContain("not available");
    const broken = { ...context, dependencies: { download: async () => Promise.reject(new Error("down")) } };
    await expect(said({ repository: "o/b" }, broken)).resolves.toContain("could not be checked");
    for (let index = 0; index < 9; index += 1) await tool("check_board", { repository: "o/b" });
    await expect(said({ repository: "o/b" })).resolves.toContain("Too many");
  });
});
