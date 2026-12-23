import { describe, expect, it } from "vitest";
import { runPipeline } from "../../../src/core/pipeline.js";
import { findingGroups } from "../../../src/report/board/data-findings.js";
import { copyFixture, fakeKicadCli } from "./helpers.js";

/** KiCad marks a violation the designer excluded with `excluded` and still lists it. */
const drcReport = {
  $schema: "https://schemas.kicad.org/drc.v1.json",
  violations: [
    { type: "copper_edge_clearance", severity: "error", description: "Board edge clearance violation", excluded: true },
    { type: "track_too_close", severity: "error", description: "Clearance violation" },
  ],
};

const ercReport = {
  $schema: "https://schemas.kicad.org/erc.v1.json",
  sheets: [
    {
      path: "/",
      violations: [{ type: "pin_not_connected", severity: "error", description: "Pin not connected", excluded: true }],
    },
  ],
};

async function run(report: unknown, rules: string[], config?: string) {
  const fixture = await copyFixture("safe-basic", true);
  if (config) {
    const fs = await import("node:fs/promises");
    await fs.writeFile(`${fixture}/boardreadyops.yml`, config, "utf8");
  }
  const cli = await fakeKicadCli(fixture, report);
  return runPipeline({ path: fixture, kicadCli: cli, rules, failOn: "high" });
}

describe("violations excluded in KiCad", () => {
  it("lists an excluded DRC violation as information and says so", async () => {
    const result = await run(drcReport, ["drc.kicad"]);
    const excluded = result.findings.find((finding) => finding.ruleId === "drc.copper_edge_clearance");
    const other = result.findings.find((finding) => finding.ruleId === "drc.track_too_close");

    expect(excluded?.severity).toBe("info");
    expect(excluded?.message).toBe("Board edge clearance violation (excluded in KiCad)");
    expect(other?.severity).toBe("high");
    expect(other?.message).toBe("Clearance violation");
  });

  it("does not fail a run for an excluded violation", async () => {
    const report = { ...drcReport, violations: drcReport.violations.slice(0, 1) };
    const result = await run(report, ["drc.kicad"]);

    expect(result.findings).toHaveLength(1);
    expect(result.summary.failed).toBe(false);
  });

  it("treats an excluded ERC violation the same way", async () => {
    const result = await run(ercReport, ["erc.kicad"]);

    expect(result.findings[0]?.severity).toBe("info");
    expect(result.findings[0]?.message).toBe("Pin not connected (excluded in KiCad)");
    expect(result.summary.failed).toBe(false);
  });

  it("keeps it informational when the settings raise the severity of the rule", async () => {
    const config = "version: 1\nrules:\n  drc:\n    severity-overrides:\n      copper_edge_clearance: critical\n";
    const result = await run(drcReport, ["drc.kicad"], config);

    expect(result.findings.find((finding) => finding.ruleId === "drc.copper_edge_clearance")?.severity).toBe("info");
  });

  it("keeps the identity the finding had before, so that a baseline still matches", async () => {
    const excluded = await run(drcReport, ["drc.kicad"]);
    const finding = excluded.findings.find((entry) => entry.ruleId === "drc.copper_edge_clearance");
    const { fingerprintFor } = await import("../../../src/core/findings.js");
    if (!finding) throw new Error("no excluded finding");
    const { fingerprint, affectedItems: _items, location: _added, ...rest } = finding;

    expect(fingerprint).toBe(fingerprintFor({ ...rest, severity: "high", message: "Board edge clearance violation" }));
  });
});

describe("excluded violations in the board report", () => {
  it("says at the place that the designer excluded it", async () => {
    const report = {
      $schema: "https://schemas.kicad.org/drc.v1.json",
      violations: [
        {
          type: "copper_edge_clearance",
          severity: "error",
          description: "Edge",
          excluded: true,
          items: [{ description: "PTH pad 1 [GND] of J1" }],
        },
      ],
    };
    const result = await run(report, ["drc.kicad"]);
    const [group] = findingGroups(result.findings, {
      parts: new Map(),
      project: "",
      severalProjects: false,
      blockFrom: "high",
    });

    expect(group?.level).toBe("note");
    expect(group?.places[0]?.text).toContain("(excluded in KiCad)");
  });
});
