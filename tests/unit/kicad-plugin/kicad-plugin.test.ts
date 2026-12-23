import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { boardReadyVersion } from "../../../src/generated/version.js";

const python = process.env.BOARDREADYOPS_PYTHON ?? (process.platform === "win32" ? "python" : "python3");

describe("KiCad plugin", () => {
  it("passes its own tests", { timeout: 120_000 }, () => {
    const run = spawnSync(python, ["-X", "utf8", "-m", "unittest", "discover", "packages/kicad-plugin/tests"], {
      encoding: "utf8",
      timeout: 110_000,
    });
    expect(run.status, run.stderr).toBe(0);
    expect(run.stderr).toMatch(/Ran \d{2,} tests/u);
  });

  it("has the version of this release", () => {
    const source = fs.readFileSync("packages/kicad-plugin/plugins/project_check.py", "utf8");
    expect(source).toContain(`VERSION = "${boardReadyVersion}"`);
  });
});
