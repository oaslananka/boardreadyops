import { describe, expect, it } from "vitest";
import type { HardwareImpactV1 } from "../../../src/core/diff/hardware-impact.js";
import { createFinding, type FindingInput, summarizeFindings } from "../../../src/core/findings.js";
import type { RunResult } from "../../../src/core/result.js";
import { boardPageData, type DrawnBoard } from "../../../src/report/board/data.js";
import { formatReviewComment, type ReviewComment } from "../../../src/report/review-comment.js";

const BASE = "a".repeat(40);

function finding(message: string, input: Partial<FindingInput> = {}) {
  return createFinding({
    ruleId: "drc.clearance",
    severity: "high",
    message,
    project: "main.kicad_pro",
    resource: { path: "main.kicad_pcb", kind: "pcb" },
    fix: { description: `${input.ruleId ?? "Clearance"} is too small. It can short.`, steps: ["Move the track."] },
    ...input,
  });
}

function run(findings: ReturnType<typeof finding>[], rest: Partial<RunResult> = {}): RunResult {
  return {
    schemaVersion: 1,
    tool: { name: "boardreadyops", version: "1.75.0" },
    summary: summarizeFindings(findings, "high"),
    projects: [],
    findings,
    fabrication: { bom: [], outputs: [] },
    generatedAt: "2026-12-23T11:15:42.000Z",
    ...rest,
  };
}

function comment(result: RunResult, before?: RunResult, rest: Partial<ReviewComment> = {}, board?: DrawnBoard): string {
  const data = boardPageData({
    result,
    board,
    ...(before ? { base: { result: before, name: `commit ${BASE}` } } : {}),
  });
  return formatReviewComment({ result, data, base: before ? { sha: BASE } : undefined, ...rest });
}

const lines = (body: string) => body.split("\n").filter(Boolean);

describe("pull request comment", () => {
  it("starts with the marker and the answer", () => {
    const body = lines(comment(run([finding("one"), finding("two", { ruleId: "drc.hole" })])));
    expect(body.slice(0, 2)).toEqual(["<!-- boardreadyops:sticky:v1 -->", "### 2 problems to fix before you order"]);
    expect(lines(comment(run([]))).at(1)).toBe("### Nothing found that blocks an order");
  });

  it("says what is new, fixed and unchanged, before the problems", () => {
    const body = comment(run([finding("old"), finding("new")]), run([finding("old"), finding("gone")]));
    expect(body).toContain("Compared with aaaaaaa: 1 new, 1 fixed, 1 unchanged.");
    expect(body.indexOf("1 new, 1 fixed")).toBeLessThan(body.indexOf("**Clearance is too small**"));
    expect(body).toContain(
      "1. **Clearance is too small** in 2 places, 1 new\\\n   new, main.kicad&#95;pcb\\\n   To fix: Move the track.",
    );
    expect(body).toContain("<summary>1 fixed</summary>\n\n- Clearance is too small: gone, main.kicad&#95;pcb");
  });

  it("starts with the problems that are new", () => {
    const old = finding("old", { ruleId: "drc.old" });
    const body = comment(run([old, finding("second", { ruleId: "drc.second" })]), run([old]));
    expect(body).toMatch(/1\. \*\*drc\.second.*2\. \*\*drc\.old/su);
  });

  it("gives no numbers without an earlier result, and says how to get one", () => {
    const missing = comment(run([finding("a")]), undefined, { base: { sha: BASE, missing: "not-found" } });
    expect(missing).toContain("There is no earlier result for aaaaaaa, so this comment cannot say what is new.");
    expect(missing).toContain("Run this workflow on pushes to the base branch too.");
    expect(missing).not.toMatch(/\d+ (new|fixed|unchanged)/u);
    const unreadable = comment(run([]), undefined, { base: { sha: BASE, missing: "invalid-artifact" } });
    expect(unreadable).toContain(
      "The earlier result for aaaaaaa could not be read, so this comment cannot say what is new.",
    );
    const unknown = comment(run([]), undefined, { base: { missing: "failed" } });
    expect(unknown).toContain("The earlier result could not be loaded, so this comment cannot say what is new.");
    expect(comment(run([]))).not.toContain("earlier result");
  });

  it("says what could not be compared", () => {
    const notChecked = [{ ruleId: "drc.kicad", project: "main.kicad_pro", message: "KiCad was not found" }];
    const lost = comment(run([], { notChecked }), run([finding("before")]));
    expect(lost).toContain("0 new, 0 fixed, 0 unchanged.");
    expect(lost).toContain(
      "Not compared: 1 earlier problem, because its check did not run this time: KiCad design rules.",
    );
  });

  it("shows five problems with place and first step and folds the rest", () => {
    const findings = Array.from({ length: 7 }, (_, index) => finding(`at ${index}`, { ruleId: `drc.kind_${index}` }));
    findings.push(finding("look", { ruleId: "drc.look", severity: "medium" }));
    findings.push(finding("note", { ruleId: "drc.note", severity: "info" }));
    const body = comment(run(findings));
    expect(body.match(/^\d\. /gmu)).toHaveLength(5);
    expect(body).toContain("<summary>2 more to fix, 1 to look at, 1 good to know</summary>");
    expect(body).toContain("- drc.kind\\_5 is too small: 1 place".replace("\\_", "&#95;"));
    const many = Array.from({ length: 60 }, (_, index) => finding("x", { ruleId: `drc.kind_${index}` }));
    expect(comment(run(many))).toContain("- 25 more in the board report");
  });

  it("shows a new place first, with its position on the drawn board", () => {
    const at = (x: number): Partial<FindingInput> => ({
      location: { boardCoordinates: { x, y: 60, layer: "F.Cu", units: "mm" } },
      affectedItems: [{ kind: "track", x, y: 60, layers: ["F.Cu"] }],
    });
    const board: DrawnBoard = {
      project: "main.kicad_pro",
      outline: "",
      photos: {},
      layers: {},
      parts: [],
      reasons: [],
      box: [100, 50, 60, 40],
      region: [93, 46, 74, 48],
    };
    const body = comment(
      run([finding("old", at(110)), finding("new", at(120))]),
      run([finding("old", at(110))]),
      {},
      board,
    );
    expect(body).toContain("new, Front, 20.00 × 10.00 mm");
  });

  it("joins a message that ends with a full stop and its place", () => {
    expect(comment(run([finding("C1 has no part number.")]))).toContain("C1 has no part number, main.kicad&#95;pcb");
  });

  it("links the report that was uploaded, and only then", () => {
    const url = "https://github.com/octo/board/actions/runs/1/artifacts/2";
    expect(comment(run([]), undefined, { reportUrl: url })).toContain(`[Open the board report](${url})`);
    expect(comment(run([]))).not.toContain("](");
    expect(comment(run([]), undefined, { runUrl: "https://github.com/octo/board/actions/runs/1" })).toContain(
      "[See all results of this run](https://github.com/octo/board/actions/runs/1)",
    );
  });

  it("puts checks with the same reason in one line", () => {
    const notChecked = ["drc.kicad", "erc.kicad"].map((ruleId) => ({
      ruleId,
      project: "main.kicad_pro",
      message: "KiCad was not found",
    }));
    const body = comment(run([], { notChecked }));
    expect(body).toContain("### Not fully checked");
    expect(body).toContain("- KiCad design rules, KiCad electrical rules: KiCad was not found");
  });

  it("does not let text of a design ping, link, or change the comment", () => {
    const evil =
      "@octocat #12 GH-3 [x](https://evil.test) www.evil.test <img src=x> `c` **b** $m$ a|b\n\n# head </details>";
    const body = comment(run([finding(evil, { fix: { description: `${evil}. why`, steps: [evil] } })]));
    const text = body.replaceAll("<!-- boardreadyops:sticky:v1 -->", "");
    expect(text).not.toMatch(/@\w|(?<!&)#\d|GH-\d|:\/\/|www\.|<img|`c`|\*\*b\*\*|\$m|^# |<\/details>/mu);
    expect(text).not.toContain("[x]");
  });

  it("keeps very long texts and many reasons short enough for GitHub", () => {
    const long = "x".repeat(5000);
    const findings = Array.from({ length: 200 }, (_, index) =>
      finding(`${long}${index}`, {
        ruleId: `drc.kind_${index}`,
        fix: { description: `${long}${index}. why`, steps: [long] },
      }),
    );
    const notChecked = findings.map((entry) => ({ ruleId: entry.ruleId, project: "p", message: entry.message }));
    const body = comment(
      run(findings, { notChecked }),
      run(findings.map((entry) => ({ ...entry, fingerprint: `${entry.fingerprint}0` }))),
    );
    expect(body.length).toBeLessThan(65_536);
    expect(body).toContain("…");
  });

  it("names a failed policy and the note about missing settings", () => {
    const failed = comment(run([], { policy: { status: "fail", enforced: true, rules: [] } }));
    expect(lines(failed).at(1)).toBe("### The policy of this project is not met");
    const first = comment(run([], { ruleProfile: { id: "first-run", name: "First-run default" } }));
    expect(first).toContain("No configuration file found.");
  });

  it("names changed parts and manufacturing files when the base is known", () => {
    const facts = {
      readiness: {
        previousScore: 1,
        currentScore: 1,
        scoreDelta: 0,
        previousStatus: null,
        currentStatus: null,
        statusChanged: false,
      },
      findings: { added: 0, resolved: 0, addedBlocking: 0, resolvedBlocking: 0 },
      bom: { added: 1, removed: 0, changed: 2, truncated: false },
      manufacturing: { outputsAdded: 0, outputsRemoved: 0, outputsChanged: 1 },
    };
    const impact: HardwareImpactV1 = {
      version: 1,
      baseline: { status: "available", sha: BASE },
      candidate: { sha: "b".repeat(40) },
      facts,
      assessment: { materialChange: true, riskDirection: "unchanged", affectedDomains: ["bom"] },
      evidence: [],
    };
    const text = (hardwareImpact: HardwareImpactV1) => comment(run([], { hardwareImpact }), run([]));
    expect(text(impact)).toContain("Also changed: 3 rows of the parts list, 1 manufacturing output.");
    const none = {
      ...facts,
      bom: { ...facts.bom, added: 0, changed: 0 },
      manufacturing: { ...facts.manufacturing, outputsChanged: 0 },
    };
    expect(text({ ...impact, facts: none })).not.toContain("Also changed");
    expect(text({ ...impact, baseline: { status: "unavailable", sha: BASE, reason: "not-found" } })).not.toContain(
      "Also changed",
    );
  });
});

describe("pull request comment with a picture, parts and an order package", () => {
  const PICTURE = "https://github.com/o/r/blob/abc/pull-1.png?raw=true";

  it("puts the picture under the answer and links it to the report", () => {
    const placed = finding("one", { location: { boardCoordinates: { x: 10, y: 10, units: "mm" } } });
    const body = comment(run([placed]), undefined, { pictureUrl: PICTURE, reportUrl: "https://x/report" });
    expect(lines(body).slice(2, 4)).toEqual([
      `[![The board with its problems ringed](${PICTURE})](https://x/report)`,
      "<sub>Each red ring has the number of its problem in the list below. Two rings mean new in this change.</sub>",
    ]);
  });

  it("shows the step that changes the design, not the one that finds the place", () => {
    const fix = {
      description: "Clearance is too small. It can short.",
      steps: [
        "In PCB Editor, select Inspect → Design Rules Checker and click the violation to highlight it.",
        "Move the copper.",
      ],
    };
    const body = comment(run([finding("one", { fix })]));
    expect(body).toContain("To fix: Move the copper.");
    expect(body).not.toContain("click the violation");
  });

  it("lists the parts that changed, as plain text", () => {
    const body = comment(run([]), undefined, {
      parts: {
        truncated: false,
        addedCount: 1,
        removedCount: 1,
        changedCount: 1,
        rows: [
          { reference: "R5", previous: "10k | 0402", current: "4k7 | 0402", status: "changed" },
          { reference: "C9", previous: "", current: "100n @team", status: "added" },
          { reference: "D1", previous: "LED", current: "", status: "removed" },
          { reference: "U1", previous: "MCU", current: "MCU", status: "unchanged" },
        ],
      },
    });
    expect(body).toContain("<summary>3 parts changed</summary>");
    expect(body).toContain("- R5: 10k &#124; 0402 → 4k7 &#124; 0402");
    expect(body).toContain("- C9 added: 100n @&#8203;team");
    expect(body).toContain("- D1 removed: LED");
    expect(body).not.toContain("U1");
  });

  it("links the order package", () => {
    const body = comment(run([]), undefined, { orderUrl: "https://x/order.zip", runUrl: "https://x/run" });
    expect(body).toContain(
      "[Download the order package](https://x/order.zip) · [See all results of this run](https://x/run)",
    );
  });
});
