import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runPipeline } from "../../../src/core/pipeline.js";
import { explainKicadFinding, kicadHelp } from "../../../src/rules/kicad-help.js";
import { writeFixture } from "./helpers.js";

async function writeExecutable(root: string, basename: string, bodyLines: string[]): Promise<string> {
  const js = path.join(root, `${basename}.mjs`);
  const script = path.join(root, process.platform === "win32" ? `${basename}.cmd` : basename);
  await fs.writeFile(
    js,
    `import fs from "node:fs";\nconst args = process.argv.slice(2);\n${bodyLines.join("\n")}\n`,
    "utf8",
  );
  if (process.platform === "win32") {
    await fs.writeFile(script, `@echo off\r\n"${process.execPath}" "${js}" %*\r\n`, "utf8");
  } else {
    await fs.writeFile(script, `#!/bin/sh\n"${process.execPath}" "${js}" "$@"\n`, "utf8");
    await fs.chmod(script, 0o755);
  }
  return script;
}

// Captured from KiCad 10.0.9: rule_severities of a newly created .kicad_pro,
// ignored_checks and violation types of real DRC/ERC JSON reports, plus the
// internal item types that the same reports can emit.
const kicadKeys = JSON.parse(
  await fs.readFile(new URL("../../fixtures/kicad/kicad-10-keys.json", import.meta.url), "utf8"),
) as { kicadVersion: string; severities: string[]; drc: string[]; erc: string[] };

const allKeys = [...kicadKeys.drc, ...kicadKeys.erc];

describe("kicad help", () => {
  it("covers every KiCad 10 DRC and ERC key with a short title, consequence and concrete steps", () => {
    expect(kicadKeys.kicadVersion).toBe("10.0.9");
    expect(kicadKeys.severities).toEqual(["error", "warning", "ignore", "exclusion"]);
    expect(new Set(Object.keys(kicadHelp))).toEqual(new Set(allKeys));

    for (const key of allKeys) {
      const entry = kicadHelp[key];
      expect(entry, `missing help for ${key}`).toBeDefined();
      expect(entry?.title.length, `title too long for ${key}`).toBeLessThanOrEqual(60);
      expect(entry?.title.endsWith("."), `title should not end with a period for ${key}`).toBe(false);
      expect(entry?.consequence.endsWith("."), `consequence must be one sentence for ${key}`).toBe(true);
      expect(entry?.consequence, `consequence has multiple sentences for ${key}`).not.toMatch(/\.\s+[A-Z]/);
      expect(entry?.steps.length, `steps out of range for ${key}`).toBeGreaterThanOrEqual(1);
      expect(entry?.steps.length, `steps out of range for ${key}`).toBeLessThanOrEqual(3);
      for (const step of entry?.steps ?? []) {
        expect(step).not.toContain("Review the affected file");
        expect(step).not.toContain("Update the project evidence");
        expect(step).not.toContain("Run BoardReadyOps again");
      }
    }
  });

  it("returns nothing for unknown or missing keys", () => {
    expect(explainKicadFinding(undefined, "Board edge clearance violation")).toBeUndefined();
    expect(explainKicadFinding("not_a_kicad_check", "Some KiCad message")).toBeUndefined();
    expect(explainKicadFinding("drc", "Some KiCad message")).toBeUndefined();
  });

  it("returns nothing for inherited object property names", () => {
    expect(explainKicadFinding("constructor", "Some KiCad message")).toBeUndefined();
    expect(explainKicadFinding("toString", "Some KiCad message")).toBeUndefined();
    expect(explainKicadFinding("__proto__", "Some KiCad message")).toBeUndefined();
  });

  it("explains copper_edge_clearance with required and actual values", () => {
    const help = explainKicadFinding(
      "copper_edge_clearance",
      "Board edge clearance violation (board setup constraints edge clearance 0.5000 mm; actual 0.0000 mm)",
    );
    expect(help?.description).toContain("Copper too close to the board edge");
    expect(help?.description).toContain("required 0.5000 mm, actual 0.0000 mm");
    expect(help?.steps?.[0]).toContain("Inspect → Design Rules Checker");
  });

  it("fills in required and actual values for a board edge clearance message", () => {
    const help = explainKicadFinding(
      "copper_edge_clearance",
      "Board edge clearance violation (required 0.5000 mm, actual 0.0000 mm)",
    );
    expect(help?.description).toContain("required 0.5000 mm, actual 0.0000 mm");
  });

  it("keeps copper_edge_clearance readable without values", () => {
    const help = explainKicadFinding("copper_edge_clearance", "Board edge clearance violation");
    expect(help?.description).toBe(
      "Copper too close to the board edge. Routing can nick the copper or leave it exposed at the cut edge, which may cause opens or shorts.",
    );
    expect(help?.description).not.toContain("required");
    expect(help?.description).not.toContain("actual");
  });

  it("handles a long message quickly and ignores values beyond the first 1000 characters", () => {
    const started = performance.now();
    const help = explainKicadFinding("clearance", "1.".repeat(40000));
    const elapsed = performance.now() - started;
    expect(help?.description).toBe(
      "Copper closer than the net clearance. Too little gap between nets can cause solder bridges or leakage on the finished board.",
    );
    expect(elapsed).toBeLessThan(1000);
  });

  it("fills in nets, references and required values when the message contains them", () => {
    expect(explainKicadFinding("shorting_items", "Items shorting two nets (nets N1 and N2)")?.description).toContain(
      "nets N1 and N2",
    );
    expect(
      explainKicadFinding("clearance", "Clearance violation (netclass 'Default' clearance 0.2000 mm; actual 0.0500 mm)")
        ?.description,
    ).toContain("required 0.2000 mm, actual 0.0500 mm");
    expect(explainKicadFinding("unconnected_items", "Unconnected item Footprint R1")?.description).toContain(
      "reference R1",
    );
    expect(explainKicadFinding("pin_not_connected", "Pin U1:3 not connected")?.description).toContain("reference U1");
    expect(explainKicadFinding("clearance", "Clearance violation (required 0.2000 mm)")?.description).toContain(
      "required 0.2000 mm",
    );
    expect(
      explainKicadFinding("shorting_items", "Items shorting two nets (net 'VCC' and 'GND')")?.description,
    ).toContain("nets VCC and GND");
    expect(explainKicadFinding("clearance", "Clearance violation (net 'GND')")?.description).toContain("net 'GND'");
    expect(explainKicadFinding("pin_not_connected", "Symbol pin 3 not connected")?.description).not.toContain(
      "reference",
    );
  });

  it("keeps the KiCad message for an unknown key in a report finding without inventing an explanation", async () => {
    const message = "Unrecognised future KiCad check (actual 0.1000 mm)";
    const dir = await writeFixture({
      "demo.kicad_pro": "{}",
      "demo.kicad_pcb": "(kicad_pcb (version 20241229) (general (thickness 1.6)))",
      "demo.kicad_sch": "(kicad_sch (version 20260306))",
      "boardreadyops.yml": "version: 1\nfail-on: never\n",
    });
    const cli = await writeExecutable(dir, "fake-kicad-cli", [
      `if (args[0] === "version") { console.log("10.0.9"); process.exit(0); }`,
      `const output = args[args.indexOf("--output") + 1];`,
      `fs.writeFileSync(output, JSON.stringify({ violations: [{ type: "future_kicad_check", severity: "error", description: ${JSON.stringify(message)} }] }));`,
      `process.exit(1);`,
    ]);

    const result = await runPipeline({ path: dir, kicadCli: cli, rules: ["drc.kicad"], failOn: "never" });
    const finding = result.findings.find((item) => item.ruleId === "drc.future_kicad_check");
    expect(finding?.message).toBe(message);
    expect(finding?.fix?.description).toBe(message);
    expect(finding?.fix?.steps).toBeUndefined();
  });

  it("uses the help description and steps for a known key in a report finding", async () => {
    const message =
      "Board edge clearance violation (board setup constraints edge clearance 0.5000 mm; actual 0.0000 mm)";
    const dir = await writeFixture({
      "demo.kicad_pro": "{}",
      "demo.kicad_pcb": "(kicad_pcb (version 20241229) (general (thickness 1.6)))",
      "demo.kicad_sch": "(kicad_sch (version 20260306))",
      "boardreadyops.yml": "version: 1\nfail-on: never\n",
    });
    const cli = await writeExecutable(dir, "fake-kicad-cli", [
      `if (args[0] === "version") { console.log("10.0.9"); process.exit(0); }`,
      `const output = args[args.indexOf("--output") + 1];`,
      `fs.writeFileSync(output, JSON.stringify({ violations: [{ type: "copper_edge_clearance", severity: "error", description: ${JSON.stringify(message)} }] }));`,
      `process.exit(1);`,
    ]);

    const result = await runPipeline({ path: dir, kicadCli: cli, rules: ["drc.kicad"], failOn: "never" });
    const finding = result.findings.find((item) => item.ruleId === "drc.copper_edge_clearance");
    expect(finding?.message).toBe(message);
    expect(finding?.fix?.description).toContain(
      "Copper too close to the board edge (required 0.5000 mm, actual 0.0000 mm)",
    );
    expect(finding?.fix?.steps).toEqual(kicadHelp.copper_edge_clearance?.steps);
  });
});
