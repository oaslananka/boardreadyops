import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runPipeline } from "../../../src/core/pipeline.js";
import { boardPageData } from "../../../src/report/board/data.js";
import { waiverLines } from "../../../src/report/board/waiver-lines.js";
import { writeFixture } from "../rules/helpers.js";

const PROJECT = {
  "board.kicad_pro": "{}",
  "board.kicad_sch": "(kicad_sch)",
  "board.kicad_pcb": '(kicad_pcb (gr_rect (start 0 0) (end 10 10) (layer "Edge.Cuts")))',
};

const run = (root: string) => runPipeline({ path: root, failOn: "never" });

describe("accepting a finding from the report", () => {
  it("gives settings that accept exactly that finding", async () => {
    const root = await writeFixture(PROJECT);
    const before = await run(root);
    const [first] = before.findings;
    if (!first) throw new Error("the fixture has no finding");

    await fs.writeFile(
      path.join(root, "boardreadyops.yml"),
      waiverLines({
        rule: first.ruleId,
        fingerprint: first.fingerprint,
        owner: 'Ayşe "A" Kaya',
        reason: "intended: see note #4",
        newFile: true,
      }),
    );
    const after = await run(root);

    expect(after.findings.filter((finding) => finding.suppressed).map((finding) => finding.fingerprint)).toEqual([
      first.fingerprint,
    ]);
    expect(after.waivers?.active).toContainEqual(
      expect.objectContaining({ owner: 'Ayşe "A" Kaya', reason: "intended: see note #4", matched: 1 }),
    );
  });

  it("does not switch on the strict checks by accepting something", async () => {
    const root = await writeFixture({ ...PROJECT, "bom.csv": "Reference,Value,MPN\nR1,10k,\n" });
    const before = await run(root);
    const [first] = before.findings;
    if (!first) throw new Error("the fixture has no finding");

    await fs.writeFile(
      path.join(root, "boardreadyops.yml"),
      waiverLines({ rule: first.ruleId, fingerprint: first.fingerprint, owner: "o", reason: "r", newFile: true }),
    );
    const after = await run(root);

    const open = (result: typeof before) =>
      result.findings
        .filter((finding) => !finding.suppressed)
        .map((finding) => `${finding.severity} ${finding.ruleId}`);
    expect(open(after)).toEqual(open(before).toSpliced(0, 1));
    expect(after.ruleProfile).toEqual({ id: "first-run", name: "First-run (chosen in settings)" });
    expect(boardPageData({ result: after }).unconfigured).toBeUndefined();
  });

  it("stays strict when the settings name a release mode", async () => {
    const root = await writeFixture({
      ...PROJECT,
      "boardreadyops.yml": "version: 1\nruleProfile: first-run\nreleaseMode: production\n",
    });

    expect((await run(root)).ruleProfile?.id).toBe("standard");
  });

  it("leaves out the version when the project already has settings", () => {
    const lines = waiverLines({ rule: "a.b", fingerprint: "f".repeat(64), owner: "o", reason: "r", newFile: false });

    expect(lines).not.toContain("version:");
    expect(lines).toContain('  - rule: "a.b"');
  });

  it("tells the page when the project has no settings file yet", async () => {
    const root = await writeFixture(PROJECT);
    expect(boardPageData({ result: await run(root) }).unconfigured).toBe(true);
    await fs.writeFile(path.join(root, "boardreadyops.yml"), "version: 1\n");
    expect(boardPageData({ result: await run(root) }).unconfigured).toBeUndefined();
  });
});
