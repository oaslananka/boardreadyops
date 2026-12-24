import { describe, expect, it } from "vitest";
import { discoverProjects } from "../../../src/core/discovery.js";
import { runPipeline } from "../../../src/core/pipeline.js";
import { writeFixture } from "../rules/helpers.js";

const BOARD = "(kicad_pcb (version 20171130) (host pcbnew 5.1))\n";
const SCHEMATIC = '(kicad_sch (version 20250114) (generator "eeschema"))\n';

describe("repositories without a .kicad_pro file", () => {
  it("takes each board as a project of its own", async () => {
    const root = await writeFixture({
      "old/old.kicad_pcb": BOARD,
      "old/old.pro": "update=1\n",
      "old/old.sch": "EESchema Schematic File Version 4\n",
      "new/new.kicad_pcb": BOARD,
      "new/new.kicad_sch": SCHEMATIC,
    });

    const projects = await discoverProjects(root);

    expect(projects.map((project) => [project.projectFile, project.boardFiles, project.schematicFiles])).toEqual([
      ["new/new.kicad_pcb", ["new/new.kicad_pcb"], ["new/new.kicad_sch"]],
      ["old/old.kicad_pcb", ["old/old.kicad_pcb"], []],
    ]);
    expect(await discoverProjects(root, "old")).toHaveLength(1);
  });

  it("leaves boards alone when the repository has a project file", async () => {
    const root = await writeFixture({
      "main/main.kicad_pro": "{}",
      "main/main.kicad_pcb": BOARD,
      "panel/panel.kicad_pcb": BOARD,
    });

    const projects = await discoverProjects(root);

    expect(projects.map((project) => project.projectFile)).toEqual(["main/main.kicad_pro"]);
  });

  it("says once that old schematics were not checked, without blocking", async () => {
    const root = await writeFixture({
      "a/a.kicad_pcb": BOARD,
      "a/a.sch": "EESchema Schematic File Version 4\n",
      "b/b.kicad_pcb": BOARD,
    });

    const result = await runPipeline({ path: root, rules: ["manifest.project-discovery"], failOn: "high" });

    expect(result.findings.map((finding) => [finding.ruleId, finding.severity])).toEqual([
      ["manifest.project-discovery", "medium"],
    ]);
    expect(result.findings[0]?.message).toContain("2 boards have no KiCad schematic");
  });
});
