import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runPipeline } from "../../../../src/core/pipeline.js";
import { copyFixture, emptyFailingKicadCli, expectRule, fakeKicadCli, rulelessKicadCli } from "../helpers.js";

describe("drc.kicad", () => {
  it("normalizes KiCad DRC diagnostics into stable findings", async () => {
    const fixture = await copyFixture("safe-basic", true);
    const cli = await fakeKicadCli(fixture);
    const result = await runPipeline({ path: fixture, kicadCli: cli, rules: ["drc.kicad"], failOn: "never" });
    const findings = expectRule(result, "drc.track_too_close", 1);
    expect(findings[0]?.resource.kind).toBe("pcb");
    expect(findings[0]?.severity).toBe("high");
  });

  it("applies KiCad DRC severity overrides and reports command failures without diagnostics", async () => {
    const fixture = await copyFixture("safe-basic", true);
    await import("node:fs/promises").then((fs) =>
      fs.writeFile(
        `${fixture}/boardreadyops.yml`,
        "version: 1\nrules:\n  drc:\n    severity-overrides:\n      track_too_close: critical\n",
        "utf8",
      ),
    );
    const cli = await fakeKicadCli(fixture);
    const overridden = await runPipeline({ path: fixture, kicadCli: cli, rules: ["drc.kicad"], failOn: "never" });
    expectRule(overridden, "drc.track_too_close", 1);
    expect(overridden.findings.find((finding) => finding.ruleId === "drc.track_too_close")?.severity).toBe("critical");

    const emptyCli = await emptyFailingKicadCli(fixture);
    const failed = await runPipeline({ path: fixture, kicadCli: emptyCli, rules: ["drc.kicad"], failOn: "never" });
    expectRule(failed, "drc.kicad", 1);
  });

  it("reports DRC unavailable as high severity when requireKicad is true", async () => {
    const fixture = await copyFixture("safe-basic", true);
    const result = await runPipeline({
      path: fixture,
      rules: ["drc.kicad"],
      kicadCli: "nonexistent-cli",
      requireKicad: true,
      failOn: "never",
    });
    const findings = expectRule(result, "drc.kicad-cli-unavailable", 1);
    expect(findings[0]?.severity).toBe("high");
  });

  it("gives an actionable fix when the board was saved by a newer KiCad", async () => {
    const fixture = await copyFixture("safe-basic", true);
    const js = path.join(fixture, "newer-file-kicad.mjs");
    const script = path.join(fixture, process.platform === "win32" ? "newer-file-kicad.cmd" : "newer-file-kicad");
    await fs.writeFile(
      js,
      `const args = process.argv.slice(2);
if (args[0] === "version" || args[0] === "--version") {
  process.stdout.write("10.0.9\\n");
  process.exit(0);
}
process.stderr.write("KiCad was unable to open this file because it was created with a more recent version than the one you are running. To open it you will need to upgrade KiCad to version 11.0 or later.\\n");
process.exit(3);
`,
      "utf8",
    );
    if (process.platform === "win32") {
      await fs.writeFile(script, `@echo off\r\n"${process.execPath}" "${js}" %*\r\n`, "utf8");
    } else {
      await fs.writeFile(script, `#!/bin/sh\nexec "${process.execPath}" "${js}" "$@"\n`, "utf8");
      await fs.chmod(script, 0o755);
    }

    const result = await runPipeline({ path: fixture, kicadCli: script, rules: ["drc.kicad"], failOn: "never" });
    const findings = expectRule(result, "drc.kicad", 1);
    expect(findings[0]?.message).toBe("safe-basic.kicad_pcb requires KiCad 11.0 or later; installed KiCad is 10.0.9.");
    expect(findings[0]?.message).not.toContain(fixture);
    expect(findings[0]?.resource.path).toBe("safe-basic.kicad_pcb");
    expect(findings[0]?.fix).toMatchObject({
      description: "Use the KiCad version that saved this file.",
      steps: [
        "Install KiCad 11.0 or later.",
        "If several versions are installed, select it with --kicad-cli or the kicad-cli input of the Action.",
      ],
    });
  });

  it("uses variant option when running DRC", async () => {
    const fixture = await copyFixture("safe-basic", true);
    const cli = await fakeKicadCli(fixture);
    const result = await runPipeline({
      path: fixture,
      kicadCli: cli,
      rules: ["drc.kicad"],
      variant: "revB",
      failOn: "never",
    });
    const findings = expectRule(result, "drc.track_too_close", 1);
    expect(findings[0]?.resource.kind).toBe("pcb");
  });

  it("handles DRC diagnostics without a ruleId", async () => {
    const fixture = await copyFixture("safe-basic", true);
    const cli = await rulelessKicadCli(fixture);
    const result = await runPipeline({ path: fixture, kicadCli: cli, rules: ["drc.kicad"], failOn: "never" });
    const findings = expectRule(result, "drc.drc", 1);
    expect(findings[0]?.severity).toBe("high");
  });

  it("applies invalid DRC severity overrides as the configured default", async () => {
    const fixture = await copyFixture("safe-basic", true);
    await import("node:fs/promises").then((fs) =>
      fs.writeFile(
        `${fixture}/boardreadyops.yml`,
        "version: 1\nrules:\n  drc:\n    severity-overrides:\n      track_too_close: not-a-severity\n",
        "utf8",
      ),
    );
    const cli = await fakeKicadCli(fixture);
    const result = await runPipeline({ path: fixture, kicadCli: cli, rules: ["drc.kicad"], failOn: "never" });
    const findings = expectRule(result, "drc.track_too_close", 1);
    expect(findings[0]?.severity).toBe("high");
  });
});
