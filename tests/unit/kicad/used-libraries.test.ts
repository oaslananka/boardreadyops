import fs from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { detectKicadCli, runKicadReport } from "../../../src/kicad/cli.js";
import { createUsedLibrariesConfig } from "../../../src/kicad/used-libraries.js";
import { createRunScope } from "../../../src/util/run-scope.js";
import { writeFixture } from "../rules/helpers.js";
import { writeExecutable } from "./fake-cli.js";

const ROW = (name: string) => `(lib (name "${name}")(type "KiCad")(uri "\${LIBS}/${name}")(options "")(descr ""))`;
const TABLE = (head: string, ...rows: string[]) => `(${head}\n  (version 7)\n  ${rows.join("\n  ")}\n)\n`;

const SCHEMATIC = `(kicad_sch (symbol (lib_id "Device:R") (property "Footprint" "Resistor_SMD:R_0402"))
  (sheet (property "Sheetname" "power") (property "Sheetfile" "sheets/power.kicad_sch")))`;
const POWER_SHEET = `(kicad_sch (symbol (lib_id "Regulator:LDO")))`;
const BOARD = `(kicad_pcb (footprint "Resistor_SMD:R_0402") (module Old_Parts:DIP (layer F.Cu)))`;

let settings: string;

beforeEach(async () => {
  settings = await writeFixture({
    "10.0/kicad_common.json": `{"environment":{"vars":{"LIBS":"/libs"}}}`,
    "10.0/sym-lib-table": TABLE("sym_lib_table", ROW("Device"), ROW("Regulator"), ROW("Unused")),
    "10.0/fp-lib-table": TABLE("fp_lib_table", ROW("Resistor_SMD"), ROW("Old_Parts"), ROW("Unused")),
  });
  vi.stubEnv("KICAD_CONFIG_HOME", settings);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function project(files: Record<string, string> = {}): Promise<string> {
  return writeFixture({
    "main.kicad_sch": SCHEMATIC,
    "sheets/power.kicad_sch": POWER_SHEET,
    "main.kicad_pcb": BOARD,
    ...files,
  });
}

async function configFor(files: Record<string, string> = {}, design = "main.kicad_pcb") {
  return createUsedLibrariesConfig(path.join(await project(files), design), "10.0.9");
}

async function writeSettings(name: string, text: string): Promise<void> {
  await fs.writeFile(path.join(settings, "10.0", name), text, "utf8");
}

describe("createUsedLibrariesConfig", () => {
  it("keeps only the libraries that the board, the schematic and its sheets name", async () => {
    const config = await configFor();
    const read = (name: string) => fs.readFile(path.join(config?.home ?? "", "10.0", name), "utf8");
    expect(await read("sym-lib-table")).toBe(
      `(sym_lib_table\n  (version 7)\n${ROW("Device")}\n${ROW("Regulator")}\n)\n`,
    );
    expect(await read("fp-lib-table")).toBe(
      `(fp_lib_table\n  (version 7)\n${ROW("Resistor_SMD")}\n${ROW("Old_Parts")}\n)\n`,
    );
    expect(await read("kicad_common.json")).toContain(`"LIBS":"/libs"`);

    await config?.remove();
    await expect(fs.access(config?.home ?? "")).rejects.toThrow();
  });

  it("follows tables that include another table", async () => {
    const nested = path.join(settings, "nested-table");
    await fs.writeFile(nested, TABLE("sym_lib_table", ROW("Device"), ROW("Unused")), "utf8");
    const uri = nested.replaceAll("\\", "/");
    await writeSettings("sym-lib-table", TABLE("sym_lib_table", `(lib (name "KiCad")(type "Table")(uri "${uri}"))`));
    const config = await configFor();
    const table = await fs.readFile(path.join(config?.home ?? "", "10.0", "sym-lib-table"), "utf8");
    expect(table).toContain(ROW("Device"));
    expect(table).not.toContain("Unused");
    await config?.remove();
  });

  it("works for a project without a schematic", async () => {
    const root = await writeFixture({ "main.kicad_pcb": BOARD });
    const config = await createUsedLibrariesConfig(path.join(root, "main.kicad_pcb"), "10.0.9");
    expect(config).toBeDefined();
    await config?.remove();
  });

  it.each([
    ["an unknown version", () => createUsedLibrariesConfig("main.kicad_pcb", undefined)],
    ["a file of another kind", () => createUsedLibrariesConfig("main.kicad_wks", "10.0.9")],
    ["a version without settings", async () => createUsedLibrariesConfig(await project(), "11.0.0")],
    ["a missing sheet", () => configFor({ "main.kicad_sch": SCHEMATIC.replace("sheets/power", "gone") })],
    [
      "a sheet with a variable in its path",
      () => configFor({ "main.kicad_sch": SCHEMATIC.replace("sheets", "$" + "{DIR}") }),
    ],
    ["a library name with a replaced character", () => configFor({ "main.kicad_pcb": `(footprint "a{slash}b:R")` })],
  ])("leaves the usual settings for %s", async (_, create) => {
    expect(await create()).toBeUndefined();
  });

  it.each([
    ["is broken", `(sym_lib_table (lib (name "Device")`],
    ["has no rows", "(sym_lib_table (version 7))"],
    ["has a row without an address", `(sym_lib_table (lib (name "Device")))`],
    [
      "includes a table through a variable",
      `(sym_lib_table (lib (name "K")(type "Table")(uri "\${DIR}/sym-lib-table")))`,
    ],
    ["includes a missing table", `(sym_lib_table (lib (name "K")(type "Table")(uri "/no/such/sym-lib-table")))`],
  ])("leaves the usual settings when the global table %s", async (_, table) => {
    await writeSettings("sym-lib-table", table);
    expect(await configFor()).toBeUndefined();
  });

  it("does not follow a table that includes itself for ever", async () => {
    const own = path.join(settings, "10.0", "sym-lib-table").replaceAll("\\", "/");
    await writeSettings("sym-lib-table", TABLE("sym_lib_table", `(lib (name "K")(type "Table")(uri "${own}"))`));
    expect(await configFor()).toBeUndefined();
  });
});

describe("KiCad calls of one run", () => {
  it("looks for kicad-cli once and gives each check its own settings", async () => {
    const root = await project();
    const log = path.join(root, "calls.txt");
    const cli = await writeExecutable(root, "cli", [
      `import fs from "node:fs";`,
      `fs.appendFileSync(${JSON.stringify(log)}, args.slice(0, 2).join(" ") + "|" + process.env.KICAD_CONFIG_HOME + "\\n");`,
      `if (args[0] === "version") { process.stdout.write("10.0.9\\n"); process.exit(0); }`,
      `fs.writeFileSync(args[args.indexOf("--output") + 1], args[1] === "drc" ? '{"violations":[]}' : '{"sheets":[]}');`,
    ]);
    const check = async (kind: "drc" | "erc", file: string) => {
      const found = await detectKicadCli(cli);
      const options = found.version ? { version: found.version } : {};
      return runKicadReport(cli, kind, path.join(root, file), options);
    };
    const [drc, erc] = await createRunScope(vi.fn()).run(() =>
      Promise.all([check("drc", "main.kicad_pcb"), check("erc", "main.kicad_sch")]),
    );
    expect([drc.status, erc.status]).toEqual(["passed", "passed"]);

    const calls = (await fs.readFile(log, "utf8")).trim().split("\n");
    expect(calls.map((line) => line.split("|")[0]).toSorted()).toEqual(["pcb drc", "sch erc", "version"]);
    const homes = calls.filter((line) => !line.startsWith("version")).map((line) => line.split("|")[1] ?? "");
    expect(new Set([...homes, settings]).size).toBe(3);
    for (const home of homes) await expect(fs.access(home)).rejects.toThrow();
  });
});
