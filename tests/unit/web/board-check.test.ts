import { Buffer } from "node:buffer";
import { execFileSync } from "node:child_process";
import { deflateRawSync, gunzipSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  boardCheckResponse,
  checkBoard,
  manufacturerFrom,
  sameOrigin,
} from "../../../apps/web/lib/board-check/check.js";
import {
  compressedProject,
  pickedFrom,
  pickedFromDrop,
  projectFiles,
  requestCheck,
} from "../../../apps/web/lib/board-check/client.js";
import { resetCheckLimitForTests, takeCheckSlot } from "../../../apps/web/lib/board-check/limit.js";
import { createMachine, type Machine, machineAccess } from "../../../apps/web/lib/board-check/machine.js";
import {
  hasDesign,
  isProjectFile,
  type ProjectFile,
  packProject,
  unpackProject,
  withoutTopFolder,
} from "../../../apps/web/lib/board-check/project-files.js";
import { tarGzip } from "../../../apps/web/lib/board-check/tar.js";
import { readProjectZip } from "../../../apps/web/lib/board-check/zip-reader.js";

const file = (name: string, text: string): ProjectFile => ({ path: name, bytes: new TextEncoder().encode(text) });
const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

/** A ZIP as tools write it, with only the fields the reader looks at. */
function zip(entries: Array<{ name: string; data: string; method?: number; size?: number; flags?: number }>): Buffer {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name);
    const raw = Buffer.from(entry.data);
    const method = entry.method ?? 8;
    const packed = method === 8 ? deflateRawSync(raw) : raw;
    const size = entry.size ?? raw.length;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, packed);
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0);
    head.writeUInt16LE(entry.flags ?? 0, 8);
    head.writeUInt16LE(method, 10);
    head.writeUInt32LE(packed.length, 20);
    head.writeUInt32LE(size, 24);
    head.writeUInt16LE(name.length, 28);
    head.writeUInt32LE(offset, 42);
    central.push(head, name);
    offset += 30 + name.length + packed.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

afterEach(() => {
  resetCheckLimitForTests();
  vi.unstubAllGlobals();
});

describe("files of an uploaded project", () => {
  it("takes KiCad files and nothing that leads outside the project", () => {
    for (const name of ["a.kicad_pcb", "hw/b.kicad_sch", "fp-lib-table", "lib/x.pretty/y.kicad_mod"]) {
      expect(isProjectFile(name), name).toBe(true);
    }
    for (const name of [
      "../a.kicad_pcb",
      "/etc/a.kicad_pcb",
      "a\\b.kicad_pcb",
      "c:/a.kicad_pcb",
      "firmware/main.c",
      ".git/a.kicad_pcb",
      "board-backups/a.kicad_pcb",
      "hw/_restore_backup_2026-08-15T11-41-33-522/a.kicad_pcb",
      "__MACOSX/a.kicad_pcb",
      "hw//a.kicad_pcb",
      "secrets.env",
    ]) {
      expect(isProjectFile(name), name).toBe(false);
    }
    expect(hasDesign([file("fp-lib-table", "")])).toBe(false);
    expect(hasDesign([file("x.kicad_sch", "")])).toBe(true);
  });

  it("reads back exactly what it packs", () => {
    const files = [file("a.kicad_pcb", "board"), file("üst/b.kicad_sch", "")];
    expect(unpackProject(packProject(files)).map((entry) => [entry.path, text(entry.bytes)])).toEqual([
      ["a.kicad_pcb", "board"],
      ["üst/b.kicad_sch", ""],
    ]);
  });

  it("refuses a packed project that lies about itself", () => {
    const packed = packProject([file("a.kicad_pcb", "board")]);
    expect(() => unpackProject(packed.subarray(0, packed.length - 1))).toThrow();
    expect(() => unpackProject(new Uint8Array([...packed, 0]))).toThrow();
    expect(() => unpackProject(packProject([file("../a.kicad_pcb", "x")]))).toThrow();
    expect(() => unpackProject(new Uint8Array(2))).toThrow();
  });

  it("reads only the KiCad files of a ZIP", async () => {
    const archive = zip([
      { name: "p/a.kicad_pcb", data: "board ".repeat(50) },
      { name: "p/b.kicad_sch", data: "sheet", method: 0 },
      { name: "p/notes.txt", data: "private" },
    ]);
    const files = await readProjectZip(archive);
    expect(files.map((entry) => entry.path)).toEqual(["a.kicad_pcb", "b.kicad_sch"]);
    expect(text(files[0]?.bytes ?? new Uint8Array())).toBe("board ".repeat(50));
  });

  it("keeps folders when the files are not all under one", () => {
    const kept = [file("boardreadyops.yml", ""), file("hw/a.kicad_pcb", "")];
    expect(withoutTopFolder(kept).map((entry) => entry.path)).toEqual(["boardreadyops.yml", "hw/a.kicad_pcb"]);
    expect(withoutTopFolder([])).toEqual([]);
  });

  it("says why a ZIP cannot be used", async () => {
    await expect(readProjectZip(Buffer.from("not a zip at all, just text"))).rejects.toThrow("not a ZIP");
    await expect(readProjectZip(zip([{ name: "a.kicad_pcb", data: "x", flags: 1 }]))).rejects.toThrow("password");
    await expect(readProjectZip(zip([{ name: "a.kicad_pcb", data: "longer than said", size: 3 }]))).rejects.toThrow(
      "damaged",
    );
    await expect(readProjectZip(zip([{ name: "a.kicad_pcb", data: "x", size: 90_000_000 }]))).rejects.toThrow(
      "too large",
    );
    await expect(readProjectZip(zip([{ name: "a.kicad_pcb", data: "x", method: 12 }]))).rejects.toThrow("compression");
    const moved = zip([{ name: "a.kicad_pcb", data: "x" }]);
    moved.writeUInt32LE(0, 0);
    await expect(readProjectZip(moved)).rejects.toThrow("damaged");
    // The record at the end says how many entries there are and where their list starts.
    const huge = zip([{ name: "a.kicad_pcb", data: "x" }]);
    huge.writeUInt16LE(0xffff, huge.length - 12);
    await expect(readProjectZip(huge)).rejects.toThrow("too large");
    const astray = zip([{ name: "a.kicad_pcb", data: "x" }]);
    astray.writeUInt32LE(1, astray.length - 6);
    await expect(readProjectZip(astray)).rejects.toThrow("damaged");
    const settings = { name: "boardreadyops.yml", data: "x", size: 90_000_000 };
    await expect(readProjectZip(zip([{ name: "a.kicad_pcb", data: "x" }, settings]))).rejects.toThrow("too large");
  });

  it("limits how many files and how much of a ZIP is unpacked", async () => {
    const many = Array.from({ length: 801 }, (_, index) => ({ name: `${index}.kicad_sym`, data: "x" }));
    await expect(readProjectZip(zip(many))).rejects.toThrow("too large");
    const heavy = ["a.kicad_pcb", "b.kicad_sch"].map((name) => ({ name, data: "x", size: 50_000_000 }));
    await expect(readProjectZip(zip(heavy))).rejects.toThrow("too large");
  });

  it("writes an archive that tar reads, long names included", () => {
    const long = `${"deep/".repeat(30)}board.kicad_pcb`;
    const archive = tarGzip([file("a.kicad_pcb", "one"), file(long, "two")]);
    const listed = execFileSync("tar", ["-tzf", "-"], { input: archive, encoding: "utf8" });
    expect(listed.split(/\r?\n/u).filter(Boolean)).toEqual(["a.kicad_pcb", long]);
  });

  it("names a file with other letters in a record before it", () => {
    const blocks = gunzipSync(tarGzip([file("çip.kicad_sym", "three")]));
    expect(blocks.length % 512).toBe(0);
    expect(blocks.subarray(156, 157).toString()).toBe("x");
    expect(blocks.subarray(512, 540).toString("utf8")).toMatch(/^\d+ path=çip\.kicad_sym\n/u);
  });
});

describe("the BOM the settings file names", () => {
  const settings = [
    "version: 1",
    "projects:",
    "  - path: .",
    "    bom: ./parts/main.csv # the list to order from",
    "    variants:",
    "      - name: lite",
    '        bom: "lite.tsv"',
    "bom:",
    "  alternates: []",
  ].join("\n");
  const inside = [
    ["board.kicad_pcb", "board"],
    ["boardreadyops.yml", settings],
    ["parts/main.csv", "Reference,MPN"],
    ["lite.tsv", "Reference\tMPN"],
    ["customers.csv", "not named"],
  ] as const;
  const sent = ["board.kicad_pcb", "boardreadyops.yml", "lite.tsv", "parts/main.csv"];
  const paths = (files: readonly ProjectFile[]) => files.map((entry) => entry.path).sort();

  it("goes with a ZIP, and no other table does", async () => {
    const archive = zip(inside.map(([name, data]) => ({ name: `p/${name}`, data })));
    expect(paths(await readProjectZip(archive))).toEqual(sent);
  });

  it("goes with a chosen folder", async () => {
    const folder = inside.map(([name, data]) => {
      const chosen = new File([data], name.slice(name.lastIndexOf("/") + 1));
      Object.defineProperty(chosen, "webkitRelativePath", { value: `p/${name}` });
      return chosen;
    });
    expect(paths(await projectFiles(pickedFrom(folder)))).toEqual(sent);
  });

  it("is accepted by the server", () => {
    const files = [file("board.kicad_pcb", "board"), file("parts/main.csv", "Reference,MPN")];
    expect(unpackProject(packProject(files))).toHaveLength(2);
  });

  it("takes only a table inside the project, whatever the settings ask for", async () => {
    const asked = ["../outside.csv", "/etc/passwd.csv", ".secret/keys.csv", "keys.env"];
    const archive = zip([
      { name: "p/a.kicad_pcb", data: "board" },
      { name: "p/boardreadyops.yml", data: `projects:\n${asked.map((bom) => `  - bom: "${bom}"`).join("\n")}` },
      ...["../outside.csv", ".secret/keys.csv", "keys.env"].map((name) => ({ name: `p/${name}`, data: "x" })),
    ]);
    expect(paths(await readProjectZip(archive))).toEqual(["a.kicad_pcb", "boardreadyops.yml"]);
  });

  it("is not taken when the settings file names none", async () => {
    for (const data of ["", "version: 1", "projects: none", "projects:\n  - null"]) {
      const archive = zip([
        { name: "a.kicad_pcb", data: "board" },
        { name: "boardreadyops.yml", data },
        { name: "bom.csv", data: "Reference" },
      ]);
      expect(paths(await readProjectZip(archive)), data).toEqual(["a.kicad_pcb", "boardreadyops.yml"]);
    }
  });

  it("is left out when the settings file cannot be read", async () => {
    const archive = zip([
      { name: "a.kicad_pcb", data: "board" },
      { name: "boardreadyops.yml", data: "projects: [" },
      { name: "bom.csv", data: "Reference" },
    ]);
    expect(paths(await readProjectZip(archive))).toEqual(["a.kicad_pcb", "boardreadyops.yml"]);
  });
});

describe("check machine", () => {
  const claims = (value: object) => `x.${Buffer.from(JSON.stringify(value)).toString("base64url")}.y`;

  it("starts with the deployment's identity, or with a token on a developer's computer", () => {
    const identity = claims({ owner_id: "team_1", project_id: "prj_1" });
    expect(machineAccess(new Headers({ "x-vercel-oidc-token": identity }), {})).toEqual({
      token: identity,
      teamId: "team_1",
      projectId: "prj_1",
    });
    expect(machineAccess(new Headers(), { VERCEL_TOKEN: "t", VERCEL_TEAM_ID: "a", VERCEL_PROJECT_ID: "b" })).toEqual({
      token: "t",
      teamId: "a",
      projectId: "b",
    });
    expect(machineAccess(new Headers(), {})).toBeUndefined();
    expect(machineAccess(new Headers(), { VERCEL_OIDC_TOKEN: "nonsense" })).toBeUndefined();
  });

  it("starts without network, runs, reads and stops", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const request = async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      if (url.includes("/v3/sandboxes")) return Response.json({ session: { id: "s1" } });
      if (url.includes("/cmd")) return new Response('{"command":{"exitCode":null}}\n{"command":{"exitCode":3}}\n');
      if (url.includes("/fs/read")) {
        return String(init.body).includes("gone") ? new Response("", { status: 404 }) : new Response("data");
      }
      return Response.json({});
    };
    const machine = await createMachine({ token: "t", teamId: "team_1", projectId: "prj_1" }, { request });
    await machine.write("/tmp/p", [file("a.kicad_pcb", "x")]);
    await expect(machine.run("boardreadyops", ["check"], "/tmp/p", 1000)).resolves.toBe(3);
    await expect(machine.read("/tmp/r.html")).resolves.toEqual(Buffer.from("data"));
    await expect(machine.read("/tmp/gone")).resolves.toBeUndefined();
    await machine.stop();
    expect(JSON.parse(String(calls[0]?.init.body))).toMatchObject({
      projectId: "prj_1",
      persistent: false,
      networkPolicy: { mode: "deny-all" },
    });
    expect(calls.every((call) => call.url.endsWith("?teamId=team_1"))).toBe(true);
    expect(calls.at(-1)?.url).toContain("/v2/sandboxes/sessions/s1/stop");
  });

  it("fails with the status when the service refuses", async () => {
    const request = async () => new Response("quota", { status: 402 });
    await expect(createMachine({ token: "t", teamId: "a", projectId: "b" }, { request })).rejects.toThrow("402");
  });
});

describe("a web check", () => {
  function fakeMachine(outputs: Record<string, string>): Machine & { commands: string[][]; stopped: boolean } {
    const machine = {
      commands: [] as string[][],
      stopped: false,
      write: async () => undefined,
      run: async (command: string, args: readonly string[]) => {
        machine.commands.push([command, ...args]);
        return 0;
      },
      read: async (name: string) => (name in outputs ? Buffer.from(outputs[name] ?? "") : undefined),
      stop: async () => {
        machine.stopped = true;
      },
    };
    return machine;
  }

  it("checks in safe mode, orders, and removes the machine", async () => {
    const machine = fakeMachine({ "/home/kicad/report.html": "<html>", "/home/kicad/order.zip": "PK" });
    const check = await checkBoard([file("a.kicad_pcb", "x")], "pcbway", async () => machine);
    expect(check.report.toString()).toBe("<html>");
    expect(check.order?.toString()).toBe("PK");
    expect(machine.commands[1]).toContain("--safe-mode");
    expect(machine.commands[2]).toEqual(expect.arrayContaining(["order", "--for", "pcbway"]));
    expect(machine.stopped).toBe(true);
  });

  it("passes on why there is no order package", async () => {
    const machine = fakeMachine({ "/home/kicad/report.html": "<html>" });
    machine.run = async (_command, args) => (args[0] === "order" ? 2 : 0);
    const check = await checkBoard([], "jlcpcb", async () => machine);
    expect(check.orderCode).toBe(2);
    vi.stubGlobal("fetch", async () => boardCheckResponse(check, "jlcpcb"));
    await expect(requestCheck("/api/try")).resolves.toEqual({ report: "<html>", orderCode: "2" });
  });

  it("removes the machine when the check fails", async () => {
    const machine = fakeMachine({});
    await expect(checkBoard([], "jlcpcb", async () => machine)).rejects.toThrow("no report");
    expect(machine.stopped).toBe(true);
  });

  it("answers with the report and the order package", async () => {
    const answer = boardCheckResponse({ report: Buffer.from("<p>ok</p>"), order: Buffer.from("PK") }, "jlcpcb");
    const form = await answer.formData();
    expect(await (form.get("report") as File).text()).toBe("<p>ok</p>");
    expect((form.get("order") as File).name).toBe("order-jlcpcb.zip");
    expect(answer.headers.get("cache-control")).toBe("no-store");
  });

  it("knows the manufacturers and its own site", () => {
    expect(manufacturerFrom("pcbway")).toBe("pcbway");
    expect(manufacturerFrom("../x")).toBe("jlcpcb");
    const from = (origin?: string) =>
      sameOrigin(
        new Request("https://boardreadyops.com/api/try", {
          method: "POST",
          headers: { host: "boardreadyops.com", ...(origin ? { origin } : {}) },
        }),
      );
    expect(from("https://boardreadyops.com")).toBe(true);
    expect(from("https://example.com")).toBe(false);
    expect(from("null")).toBe(false);
    expect(from()).toBe(false);
  });

  it("lets a caller start a few checks and then asks to wait", () => {
    for (let index = 0; index < 6; index += 1) expect(takeCheckSlot("a", 6, 1000)).toBeUndefined();
    expect(takeCheckSlot("a", 6, 1000)).toBe(600);
    expect(takeCheckSlot("b", 6, 1000)).toBeUndefined();
    expect(takeCheckSlot("a", 6, 700_000)).toBeUndefined();
  });
});

describe("the browser side", () => {
  it("opens a single ZIP, and filters a folder to its KiCad files", async () => {
    const archive = new File([new Uint8Array(zip([{ name: "a.kicad_pcb", data: "x" }]))], "p.zip");
    await expect(projectFiles(pickedFrom([archive]))).resolves.toHaveLength(1);
    const folder = [new File(["x"], "a.kicad_pcb"), new File(["secret"], "notes.txt")];
    const files = await projectFiles(pickedFrom(folder));
    expect(files.map((entry) => entry.path)).toEqual(["a.kicad_pcb"]);
  });

  it("walks a dropped folder, batch by batch", async () => {
    const fileEntry = (name: string) => ({
      isFile: true,
      name,
      file: (done: (value: File) => void) => done(new File(["x"], name)),
    });
    const batches = [[fileEntry("a.kicad_pcb")], [fileEntry("b.kicad_sch")], []];
    const folder = {
      isFile: false,
      name: "project",
      createReader: () => ({ readEntries: (done: (value: unknown[]) => void) => done(batches.shift() ?? []) }),
    };
    const data = { items: [{ webkitGetAsEntry: () => folder }], files: [] } as unknown as DataTransfer;
    const picked = await pickedFromDrop(data);
    expect(picked.map((entry) => entry.path)).toEqual(["project/a.kicad_pcb", "project/b.kicad_sch"]);
    const plain = { items: [], files: [new File(["x"], "c.kicad_pcb")] } as unknown as DataTransfer;
    await expect(pickedFromDrop(plain)).resolves.toHaveLength(1);
  });

  it("sends the project compressed and reads the answer back", async () => {
    const packed = await compressedProject([file("a.kicad_pcb", "x")]);
    expect(unpackProject(gunzipSync(Buffer.from(await packed.arrayBuffer())))).toHaveLength(1);
    vi.stubGlobal("fetch", async () =>
      boardCheckResponse({ report: Buffer.from("<p>r</p>"), order: Buffer.from("PK") }, "generic"),
    );
    const answer = await requestCheck("/api/try", packed);
    expect(answer.report).toBe("<p>r</p>");
    expect(answer.order?.name).toBe("order-generic.zip");
  });

  it("shows the server's own words when a check is refused", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ error: "Too many." }, { status: 429 }));
    await expect(requestCheck("/api/try")).rejects.toThrow("Too many.");
    vi.stubGlobal("fetch", async () => new Response("oops", { status: 500 }));
    await expect(requestCheck("/api/try")).rejects.toThrow("could not be checked");
  });
});
