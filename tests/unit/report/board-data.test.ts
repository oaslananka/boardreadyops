import { describe, expect, it } from "vitest";
import type { RuleCheck } from "../../../src/core/context.js";
import type { FabricationDiff } from "../../../src/core/diff/fabrication.js";
import { createFinding, type FindingInput, summarizeFindings } from "../../../src/core/findings.js";
import type { RunResult } from "../../../src/core/result.js";
import { listRules } from "../../../src/core/rule-registry.js";
import { checkName } from "../../../src/report/board/check-names.js";
import { boardPageData, type DrawnBoard, projectToDraw } from "../../../src/report/board/data.js";
import { splitExplanation } from "../../../src/report/board/data-findings.js";
import { registerBuiltInRules } from "../../../src/rules/_index.js";
import { explainKicadFinding, kicadHelp } from "../../../src/rules/kicad-help.js";

registerBuiltInRules();

const PROJECT = "hw/main.kicad_pro";

function project(projectFile: string, boardFiles: string[] = [projectFile.replace("_pro", "_pcb")]) {
  return { projectFile, root: ".", schematicFiles: [], boardFiles, jobsetFiles: [] };
}

function finding(input: Partial<FindingInput> & { ruleId: string }) {
  return createFinding({
    severity: "high",
    message: `${input.ruleId} message`,
    project: PROJECT,
    resource: { path: "hw/main.kicad_pcb", kind: "pcb" },
    ...input,
  });
}

function run(findings: ReturnType<typeof finding>[], rest: Partial<RunResult> = {}): RunResult {
  return {
    schemaVersion: 1,
    tool: { name: "boardreadyops", version: "1.75.0" },
    summary: summarizeFindings(findings, "high"),
    projects: [project(PROJECT)],
    findings,
    fabrication: { bom: [], outputs: [] },
    generatedAt: "2026-12-23T11:15:42.000Z",
    ...rest,
  };
}

const BOARD: DrawnBoard = {
  project: PROJECT,
  outline: "M0 0H10V10H0Z",
  photos: {},
  layers: {},
  box: [0, 0, 10, 10],
  region: [-7, -4, 24, 18],
  revision: "C",
  kicad: "10.0.9",
  copper: 4,
  parts: [{ ref: "J3", fp: "Conn:USB_C", dnp: false, x: 4, y: 5, side: "back" }],
  reasons: [],
};

function clearance(rest: Partial<FindingInput> = {}) {
  return finding({
    ruleId: "drc.copper_edge_clearance",
    location: { boardCoordinates: { x: 1.5, y: 2, layer: "B.Cu", units: "mm" } },
    affectedItems: [{ kind: "track", x: 1.5, y: 2, layers: ["B.Cu"] }],
    details: {
      items: [{ description: "Segment on Edge.Cuts" }, { description: "Track [GND] on B.Cu, length 1.5150 mm" }],
    },
    fix: {
      description:
        "Copper too close to the board edge (required 0.2540 mm, actual 0.1850 mm, nets GND). The cutter can expose this copper.",
      steps: ["Move the copper."],
      references: ["https://docs.kicad.org/"],
    },
    ...rest,
  });
}

describe("board page problems", () => {
  it("puts results of one rule together and explains them once", () => {
    const data = boardPageData({ result: run([clearance(), clearance({ message: "second" })]), board: BOARD });
    expect(data.groups).toHaveLength(1);
    expect(data.groups[0]).toMatchObject({
      key: "drc.copper_edge_clearance",
      level: "block",
      title: "Copper too close to the board edge",
      why: "The cutter can expose this copper.",
      steps: ["Move the copper."],
      link: "https://docs.kicad.org/",
    });
    expect(data.groups[0]?.places).toHaveLength(2);
    expect(data.groups[0]?.places[0]).toMatchObject({
      text: "Track [GND] and the board edge",
      value: "required 0.2540 mm, actual 0.1850 mm",
      x: 1.5,
      y: 2,
      side: "back",
      layer: "B.Cu",
    });
    expect(data.groups[0]?.places[0]?.facts).toContainEqual(["Severity", "high"]);
  });

  it("sorts by level first and by the number of places second", () => {
    const data = boardPageData({
      result: run([
        finding({ ruleId: "a.note", severity: "info" }),
        finding({ ruleId: "a.look", severity: "medium" }),
        finding({ ruleId: "a.look-often", severity: "medium" }),
        finding({ ruleId: "a.look-often", severity: "medium", message: "other" }),
        finding({ ruleId: "a.block", severity: "critical" }),
        finding({ ruleId: "a.accepted", suppressed: true }),
      ]),
    });
    expect(data.groups.map((group) => [group.key, group.level])).toEqual([
      ["a.block", "block"],
      ["a.look-often", "look"],
      ["a.look", "look"],
      ["a.accepted", "note"],
      ["a.note", "note"],
    ]);
    expect(data.groups[3]?.places[0]?.text).toBe("a.accepted message (accepted for this project)");
  });

  it("follows a gate that also blocks medium problems", () => {
    const readiness = {
      score: 50,
      status: "blocked" as const,
      blocking: 2,
      nonBlocking: 1,
      evidence: [],
      missingRequired: [],
      missingRecommended: [],
      warnings: [],
    };
    const findings = [
      finding({ ruleId: "a.high" }),
      finding({ ruleId: "a.medium", severity: "medium" }),
      finding({ ruleId: "a.low", severity: "low" }),
    ];
    const levels = boardPageData({ result: run(findings, { readiness }) }).groups.map((group) => group.level);
    expect(levels).toEqual(["block", "block", "note"]);
  });

  it("uses the words of the rule and leaves out advice that says nothing", () => {
    const data = boardPageData({ result: run([finding({ ruleId: "bom.missing-mpn", severity: "medium" })]) });
    const rule = listRules().find((entry) => entry.meta.id === "bom.missing-mpn");
    expect(data.groups[0]).toMatchObject({ title: rule?.meta.title, why: rule?.meta.rationale, steps: [] });
  });

  it("names no file for a finding about the whole project folder", () => {
    const whole = finding({ ruleId: "manufacturing.package-completeness", resource: { path: ".", kind: "project" } });
    const place = boardPageData({ result: run([whole]) }).groups[0]?.places[0];
    expect(place).not.toHaveProperty("file");
    expect(place?.facts.map(([name]) => name)).not.toContain("File");
  });

  it("finds the position of a named part, and none on another board or for schematic coordinates", () => {
    const named = finding({ ruleId: "a.part", details: { reference: "J3" } });
    const sheet = finding({
      ruleId: "erc.pin_not_driven",
      location: { sheet: "/power/" },
      affectedItems: [{ kind: "pin", x: 100, y: 200 }],
    });
    const other = clearance({ project: "other.kicad_pro" });
    const result = run([named, sheet, other], { projects: [project(PROJECT), project("other.kicad_pro")] });
    const places = new Map(boardPageData({ result, board: BOARD }).groups.map((g) => [g.key, g.places[0]]));
    expect(places.get("a.part")).toMatchObject({ x: 4, y: 5, side: "back" });
    expect(places.get("erc.pin_not_driven")).toMatchObject({ sheet: "/power/" });
    expect(places.get("erc.pin_not_driven")).not.toHaveProperty("x");
    expect(places.get("drc.copper_edge_clearance")).toMatchObject({ file: "hw/main.kicad_pcb" });
    expect(places.get("drc.copper_edge_clearance")).not.toHaveProperty("x");
  });

  it("knows on which side something is", () => {
    const at = { x: 1.5, y: 2 };
    const side = (item: { kind: string; layers?: string[]; reference?: string }, layer?: string) =>
      boardPageData({
        result: run([
          clearance({
            affectedItems: [{ ...at, ...item }],
            location: { boardCoordinates: { ...at, units: "mm", ...(layer ? { layer } : {}) } },
          }),
        ]),
        board: BOARD,
      }).groups[0]?.places[0]?.side;
    expect(side({ kind: "track", layers: ["F.Cu"] })).toBe("front");
    expect(side({ kind: "via", layers: ["F.Cu", "B.Cu"] })).toBe("both");
    expect(side({ kind: "track", layers: ["In1.Cu"] })).toBe("both");
    expect(side({ kind: "pad" }, "B.Mask")).toBe("back");
    expect(side({ kind: "pad" })).toBe("both");
    expect(side({ kind: "footprint", reference: "J3" })).toBe("back");
    expect(side({ kind: "footprint", reference: "X9" })).toBe("both");
  });

  it("shortens long lists of items", () => {
    const items = ["Pad 1 of U1 on F.Cu", "Pad 2 of U1 on F.Cu", "Pad 3 of U1 on F.Cu", 7].map((description) => ({
      description,
    }));
    const data = boardPageData({ result: run([clearance({ details: { items } })]) });
    expect(data.groups[0]?.places[0]?.text).toBe("Pad 1 of U1 and Pad 2 of U1 and 1 more");
  });

  it("says in which file and line a problem is", () => {
    const facts = (location: NonNullable<FindingInput["location"]>) =>
      new Map(boardPageData({ result: run([finding({ ruleId: "a.b", location })]) }).groups[0]?.places[0]?.facts).get(
        "File",
      );
    expect(facts({ line: 3 })).toBe("hw/main.kicad_pcb, line 3");
    expect(facts({ line: 3, column: 7 })).toBe("hw/main.kicad_pcb, line 3, column 7");
    expect(facts({ region: { startLine: 1, endLine: 4 } })).toBe("hw/main.kicad_pcb, lines 1 to 4");
  });

  it("takes explanations apart, also with brackets in the consequence", () => {
    expect(splitExplanation("Title (a, b (c)). Why (really). End")).toEqual({
      title: "Title",
      values: "a, b (c)",
      why: "Why (really). End",
    });
    expect(splitExplanation("Title. Why (really). End")).toEqual({ title: "Title", why: "Why (really). End" });
    expect(splitExplanation("Only a title")).toBeUndefined();
  });

  it.each(Object.keys(kicadHelp))("reads the explanation of %s back", (key) => {
    const help = kicadHelp[key];
    const plain = explainKicadFinding(key, "Something");
    const measured = explainKicadFinding(key, "Clearance violation (rule clearance 0.2540 mm; actual 0.1850 mm)");
    for (const fix of [plain, measured]) {
      expect(splitExplanation(fix?.description ?? "")).toMatchObject({ title: help?.title, why: help?.consequence });
    }
  });

  it("names an unknown rule by its message, or by its id when messages differ", () => {
    const steps = { description: "Resolve the acme.track-width finding before fabrication.", steps: ["x"] };
    const one = boardPageData({ result: run([finding({ ruleId: "acme.track-width", fix: steps })]) });
    expect(one.groups[0]).toMatchObject({ title: "acme.track-width message", why: "", steps: [] });
    const two = boardPageData({
      result: run([finding({ ruleId: "acme.track-width" }), finding({ ruleId: "acme.track-width", message: "b" })]),
    });
    expect(two.groups[0]?.title).toBe("Track width");
  });
});

describe("board page checks", () => {
  const check = (ruleId: string, state: RuleCheck["state"], file = PROJECT): RuleCheck => ({
    ruleId,
    state,
    project: file,
  });

  it("has a plain name for every rule", () => {
    for (const rule of listRules()) expect(checkName(rule.meta.id), rule.meta.id).not.toBe("");
    const names = listRules().map((rule) => checkName(rule.meta.id));
    expect(new Set(names).size).toBe(names.length);
    expect(checkName("acme.track-width_check")).toBe("Track width check");
  });

  it("lists what ran with its results and what did not run with the reason", () => {
    const data = boardPageData({
      result: run([clearance(), clearance({ message: "b" }), finding({ ruleId: "bom.missing-mpn" })]),
      checks: [
        check("drc.kicad", "ran"),
        check("bom.missing-mpn", "ran"),
        check("design.board-outline", "ran"),
        check("bom.lifecycle", "off"),
        check("bom.lifecycle", "ran", "other.kicad_pro"),
        check("bom.eol-detection", "off"),
        check("manufacturing.fiducials", "opt-in"),
        check("release.changelog-present", "not-selected"),
      ],
      board: BOARD,
    });
    expect(data.checked_list).toEqual([
      ["KiCad design rules", "2 findings"],
      ["Manufacturer part numbers", "1 finding"],
      ["Board outline", "Nothing found"],
      ["Lifecycle of parts", "Nothing found"],
    ]);
    expect(data.not_checked).toEqual([
      ["Discontinued parts", "Switched off in the settings"],
      ["Fiducials", "Runs only when the settings switch it on"],
      ["Changelog", "Left out of this run"],
    ]);
    expect(data.missing).toEqual([]);
  });

  it("names checks that could not run once, whatever the number of projects", () => {
    const unavailable = finding({
      ruleId: "drc.kicad-cli-unavailable",
      severity: "info",
      message: "KiCad was not found.",
    });
    const skipped = finding({
      ruleId: "bom.lifecycle",
      severity: "info",
      details: { skipped: true, reason: "No parts list" },
    });
    const crash = (file: string) => ({ ruleId: "design.board-outline", project: file, message: "Rule crashed" });
    const data = boardPageData({
      result: run([unavailable, skipped], { notChecked: [crash("a.kicad_pro"), crash("b.kicad_pro")] }),
      checks: [check("drc.kicad", "ran"), check("design.board-outline", "ran"), check("erc.kicad", "ran")],
    });
    expect(data.missing).toEqual(["Board outline", "KiCad design rules", "Lifecycle of parts"]);
    expect(data.not_checked.slice(0, 3)).toEqual([
      ["Board outline", "Rule crashed"],
      ["KiCad design rules", "KiCad was not found."],
      ["Lifecycle of parts", "No parts list"],
    ]);
    expect(data.checked_list).toEqual([["KiCad electrical rules", "Nothing found"]]);
    expect(data.groups).toEqual([]);
  });

  it("keeps a missing KiCad among the problems when the run requires it", () => {
    const data = boardPageData({ result: run([finding({ ruleId: "drc.kicad-cli-unavailable" })]) });
    expect(data.groups.map((group) => group.level)).toEqual(["block"]);
    expect(data.missing).toEqual(["KiCad design rules"]);
  });
});

describe("board page board and parts", () => {
  it("describes the board and the time of the run", () => {
    const data = boardPageData({ result: run([]), board: BOARD });
    expect(data).toMatchObject({
      project: "main",
      checked: "2026-12-23 11:15 UTC",
      revision: "C",
      kicad: "10.0.9",
      tool: "1.75.0",
      copper: 4,
      size: [10, 10],
      box: [0, 0, 10, 10],
    });
  });

  it("works without a board and without a project", () => {
    const data = boardPageData({ result: run([], { projects: [] }) });
    expect(data).toMatchObject({ project: "Hardware project", outline: "", photos: {}, layers: {}, parts: [] });
    expect(data).not.toHaveProperty("box");
    expect(data.not_checked).toEqual([]);
    expect(data.evidence.at(0)).toEqual({ title: "Board drawing", rows: [["Missing", "No board file was found"]] });
  });

  it("says why the drawing is incomplete and which boards are not drawn", () => {
    const data = boardPageData({
      result: run([], { projects: [project(PROJECT), project("antenna.kicad_pro")] }),
      board: { ...BOARD, reasons: ["KiCad not found", "KiCad not found"] },
    });
    expect(data.not_checked).toEqual([]);
    expect(data.evidence.at(0)).toEqual({
      title: "Board drawing",
      rows: [
        ["Missing", "KiCad not found"],
        ["Not shown", "antenna.kicad_pro. Run with --project to see one of them."],
      ],
    });
  });

  it("joins the parts list with the positions on the board", () => {
    const components = [
      { reference: "J3, J4", value: "USB", footprint: "Conn:USB_C", mpn: "X1" },
      { reference: "R1", dnp: true },
    ];
    const data = boardPageData({ result: run([], { boms: [{ project: PROJECT, components }] }), board: BOARD });
    expect(data.parts).toEqual([
      { ref: "J3", value: "USB", fp: "USB_C", mpn: "X1", dnp: false, x: 4, y: 5, side: "back" },
      { ref: "J4", value: "USB", fp: "USB_C", mpn: "X1", dnp: false },
      { ref: "R1", value: "", fp: "", mpn: "", dnp: true },
    ]);
  });

  it("lists the parts by reference, numbers in their order", () => {
    const components = [{ reference: "U8" }, { reference: "R10, R2" }, { reference: "C1" }];
    const data = boardPageData({ result: run([], { boms: [{ project: PROJECT, components }] }), board: BOARD });
    expect(data.parts.map((part) => part.ref)).toEqual(["C1", "R2", "R10", "U8"]);
  });

  it("takes the parts from the board when there is no parts list", () => {
    expect(boardPageData({ result: run([]), board: BOARD }).parts).toEqual([
      { ref: "J3", value: "", fp: "USB_C", mpn: "", dnp: false, x: 4, y: 5, side: "back" },
    ]);
  });

  it("draws the board with the most problems that have a position", () => {
    const projects = [project("none.kicad_pro", []), project("a.kicad_pro"), project(PROJECT)];
    expect(projectToDraw(run([], { projects }))?.projectFile).toBe("a.kicad_pro");
    expect(projectToDraw(run([clearance()], { projects }))?.projectFile).toBe(PROJECT);
    expect(projectToDraw(run([], { projects: [] }))).toBeUndefined();
  });
});

describe("board page evidence", () => {
  const section = (data: ReturnType<typeof boardPageData>, title: string) =>
    data.evidence.find((entry) => entry.title === title);

  it("keeps the outcome of the run and of the policy", () => {
    const data = boardPageData({
      result: run([clearance(), finding({ ruleId: "a.b", severity: "low" })], {
        policy: {
          status: "fail",
          enforced: true,
          rules: [{ id: "no-high", type: "max-severity", status: "fail", message: "1 at or above high." }],
        },
        ruleProfile: { id: "first-run" } as RunResult["ruleProfile"],
      }),
    });
    const rows = new Map(section(data, "This run")?.rows);
    expect(rows.get("Problems")).toBe("2: 1 high, 1 low");
    expect(rows.get("Limit for this run")).toBe("Not met");
    expect(rows.get("Release policy")).toBe("Not met");
    expect(rows.get("Policy no-high")).toBe("1 at or above high.");
    expect(rows.get("Settings")).toBeTruthy();
    const quiet = boardPageData({ result: run([], { policy: { status: "pass", enforced: false, rules: [] } }) });
    expect(quiet.evidence.slice(1)).toEqual([
      {
        title: "This run",
        rows: [
          ["Problems", "0"],
          ["Limit for this run", "Met"],
          ["Release policy", "Met"],
        ],
      },
    ]);
  });

  it("counts the problems of each project", () => {
    const data = boardPageData({
      result: run([clearance(), finding({ ruleId: "a.b", project: undefined })], {
        projects: [project(PROJECT), project("b.kicad_pro")],
      }),
    });
    expect(section(data, "Problems in each project")?.rows).toEqual([
      [PROJECT, "1: 1 high"],
      ["b.kicad_pro", "0"],
      ["No project", "1: 1 high"],
    ]);
  });

  it("keeps readiness without a score", () => {
    const readiness = {
      score: 47,
      status: "at-risk" as const,
      profile: { id: "jlcpcb", name: "JLCPCB" },
      blocking: 1,
      nonBlocking: 2,
      evidence: [
        { output: "drill", importance: "required" as const, present: false },
        { output: "bom", importance: "recommended" as const, present: true },
      ],
      missingRequired: ["drill"],
      missingRecommended: [],
      warnings: ["Required output drill is missing."],
    };
    const rows = section(
      boardPageData({ result: run([], { readiness: readiness as unknown as RunResult["readiness"] }) }),
      "Release readiness",
    )?.rows;
    expect(rows).toEqual([
      ["State", "At risk"],
      ["Manufacturer profile", "JLCPCB (jlcpcb)"],
      ["Problems that block a release", "1"],
      ["Other problems", "2"],
      ["Output drill, required", "Missing"],
      ["Output bom, recommended", "Found"],
      ["Note", "Required output drill is missing."],
    ]);
    expect(JSON.stringify(rows)).not.toContain("47");
  });

  it("keeps every fact of accepted problems", () => {
    const waiver = { rule: "a.b", owner: "alice", reason: "Known", expired: false, stale: false, matched: 1 };
    const full = { ...waiver, approvedBy: "bob", evidence: "ECO-7", expires: "2026-01-01", expired: true };
    const data = boardPageData({
      result: run([], { waivers: { active: [waiver, { ...waiver, stale: true }], expired: [full] } }),
    });
    expect(section(data, "Accepted problems")?.rows).toEqual([
      ["a.b", "Known\nOwner: alice\nState: active"],
      ["a.b", "Known\nOwner: alice\nState: no longer matches anything"],
      ["a.b", "Known\nOwner: alice\nApproved by: bob\nEvidence: ECO-7\nExpires: 2026-01-01\nState: expired"],
    ]);
  });

  it("lists the changes since the previous release and the other files", () => {
    const added = Array.from({ length: 12 }, (_, index) => finding({ ruleId: "a.b", message: `new ${index}` }));
    const changes: FabricationDiff = {
      bom: {
        rows: [
          { reference: "R1", previous: "", current: "10k", status: "added" },
          { reference: "R2", previous: "1k", current: "2k", status: "changed" },
        ],
        truncated: true,
        addedCount: 1,
        removedCount: 0,
        changedCount: 1,
      },
      outputs: [
        { kind: "gerber", status: "changed", changed: 2, added: 1, removed: 0 },
        { kind: "drill", status: "removed", changed: 0, added: 0, removed: 1 },
      ],
      findings: { added, removed: [], unchanged: [], worsened: [], improved: [] },
    } as unknown as FabricationDiff;
    const data = boardPageData({
      result: run([]),
      changes,
      artifacts: [{ label: "JSON report", href: "report.json" }],
    });
    expect(section(data, "Parts changed since the previous release")?.rows).toEqual([
      ["R1", "added: nothing → 10k"],
      ["R2", "changed: 1k → 2k"],
      ["More", "Further parts changed; the list is shortened"],
    ]);
    expect(section(data, "Files changed since the previous release")?.rows).toEqual([
      ["gerber", "changed: 2 changed, 1 added"],
      ["drill", "removed"],
    ]);
    const news = section(data, "New problems since the previous release")?.rows ?? [];
    expect(news).toHaveLength(11);
    expect(news[0]).toEqual(["a.b", "high: new 0"]);
    expect(news.at(-1)).toEqual(["More", "2 further new problems are in the list"]);
    expect(section(data, "Other files of this run")?.links).toEqual([["JSON report", "report.json"]]);
  });

  it("says when no part changed since the previous release", () => {
    const changes = {
      bom: { rows: [], truncated: false, addedCount: 0, removedCount: 0, changedCount: 0 },
      outputs: [],
      findings: { added: [], removed: [], unchanged: [], worsened: [], improved: [] },
    } as unknown as FabricationDiff;
    const data = boardPageData({ result: run([]), changes });
    expect(section(data, "Parts changed since the previous release")?.rows).toEqual([["Parts list", "No changes"]]);
    expect(section(data, "New problems since the previous release")).toBeUndefined();
  });
});
