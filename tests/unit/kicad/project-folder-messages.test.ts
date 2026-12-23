import path from "node:path";
import { describe, expect, it } from "vitest";
import { runKicadReport } from "../../../src/kicad/cli.js";
import { withoutProjectFolder } from "../../../src/kicad/project-folder.js";
import { writeFixture } from "../rules/helpers.js";
import { writeExecutable } from "./fake-cli.js";

async function ercIn(root: string) {
  const cli = await writeExecutable(root, "report-cli", [
    `const fs = await import("node:fs");`,
    `const path = await import("node:path");`,
    `const folder = path.dirname(args.at(-1));`,
    `const description = "The symbol library 'Own' was not found at '" + folder + "/lib/Own.kicad_sym'";`,
    `const nextDoor = "See '" + folder + "-old/lib/Own.kicad_sym'";`,
    `const violations = [description, nextDoor].map((text) => ({ type: "lib_symbol_issues", severity: "warning", description: text, items: [{ description: "In " + folder }] }));`,
    `fs.writeFileSync(args[args.indexOf("--output") + 1], JSON.stringify({ sheets: [{ path: "/", violations }] }));`,
    `process.exit(5);`,
  ]);
  return runKicadReport(cli, "erc", path.join(root, "board.kicad_sch"));
}

const plain = (message: string) => ({ message, raw: { message, items: [null, 1] } });

describe("messages of KiCad that name the folder of the project", () => {
  it("are the same on every computer and show no path of the user", async () => {
    const roots = [
      await writeFixture({ "board.kicad_sch": "(kicad_sch)" }),
      await writeFixture({ "board.kicad_sch": "(kicad_sch)" }),
    ] as const;
    const [first, second] = [await ercIn(roots[0]), await ercIn(roots[1])];

    expect(first.diagnostics[0]).toEqual(second.diagnostics[0]);
    const own = ["$", "{KIPRJMOD}/lib/Own.kicad_sym"].join("");
    expect(first.diagnostics[0]?.message).toBe(`The symbol library 'Own' was not found at '${own}'`);
    expect(JSON.stringify(first.diagnostics[0]?.raw)).not.toContain(path.basename(roots[0]));
  });

  it("keep the path of a folder with a longer name", async () => {
    const root = await writeFixture({ "board.kicad_sch": "(kicad_sch)" });
    expect((await ercIn(root)).diagnostics[1]?.message).toBe(`See '${root}-old/lib/Own.kicad_sym'`);
  });

  it("are left alone for a design in the topmost folder", () => {
    const top = path.parse(process.cwd()).root;
    const diagnostic = plain(`At '${top}lib'`);
    expect(withoutProjectFolder(diagnostic, path.join(top, "board.kicad_sch"))).toBe(diagnostic);
  });
});
