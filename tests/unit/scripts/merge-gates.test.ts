import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import * as yaml from "js-yaml";
import { describe, expect, it } from "vitest";

const ci = readFileSync(".github/workflows/ci.yml", "utf8");
const mainRuleset = JSON.parse(readFileSync(".github/rulesets/main.json", "utf8")) as {
  rules: Array<{
    type: string;
    parameters?: {
      required_status_checks?: Array<{ context: string }>;
      strict_required_status_checks_policy?: boolean;
    };
  }>;
};

const stableRequiredChecks =
  mainRuleset.rules
    .find((rule) => rule.type === "required_status_checks")
    ?.parameters?.required_status_checks?.map(({ context }) => context) ?? [];

describe("merge gates", () => {
  it("merges green pull requests through GitHub auto-merge without a merge bot", () => {
    const renovate = JSON.parse(readFileSync("renovate.json", "utf8")) as {
      automerge?: boolean;
      automergeType?: string;
      platformAutomerge?: boolean;
      automergeStrategy?: string;
      packageRules: Array<{
        description?: string;
        automerge?: boolean;
        dependencyDashboardApproval?: boolean;
        matchUpdateTypes?: string[];
      }>;
    };
    expect(existsSync(".mergify.yml")).toBe(false);
    expect(renovate.automerge).toBe(true);
    expect(renovate.automergeType).toBe("pr");
    expect(renovate.platformAutomerge).toBe(true);
    expect(renovate.automergeStrategy).toBe("squash");
    const reviewDescriptions = [
      "Require dashboard approval for major replacements of audited transitive compatibility overrides.",
      "Review Puppeteer major changes together with the audited Pa11y browser stack.",
    ];
    const reviewedRules = renovate.packageRules.filter((rule) => rule.dependencyDashboardApproval === true);
    expect(reviewedRules.map((rule) => rule.description)).toEqual(reviewDescriptions);
    for (const rule of renovate.packageRules) {
      expect(rule.automerge).not.toBe(false);
      if (reviewedRules.includes(rule)) {
        expect(rule.matchUpdateTypes).toEqual(["major"]);
      } else {
        expect(rule.dependencyDashboardApproval).toBeUndefined();
      }
    }
  });

  it("requires the optional OS/Node matrix through a stable gate", () => {
    const workflow = yaml.load(ci) as {
      jobs: Record<
        string,
        {
          name?: string;
          needs?: string[];
          if?: string;
          steps?: Array<{ env?: Record<string, string>; run?: string }>;
        }
      >;
    };
    const gate = workflow.jobs["unit-matrix-gate"];
    expect(gate?.name).toBe("ci / unit-matrix-gate");
    expect(gate?.needs).toEqual(["risk-profile", "test-unit-matrix"]);
    expect(gate?.if).toContain("always()");
    const enforcement = gate?.steps?.[0];
    expect(enforcement?.env?.MATRIX_REQUIRED).toContain("needs.risk-profile.outputs.needs_unit_matrix");
    expect(enforcement?.env?.MATRIX_RESULT).toContain("needs.test-unit-matrix.result");
    expect(enforcement?.run).toContain('"$MATRIX_RESULT" != "success"');
    expect(enforcement?.run).toContain('"$MATRIX_RESULT" != "skipped"');
    expect(enforcement?.run).toContain('"$PROFILE_RESULT" != "success"');
  });

  it.skipIf(process.platform === "win32")("fails closed on broken or unexpected CI matrix outcomes", () => {
    const workflow = yaml.load(ci) as {
      jobs: Record<string, { steps?: Array<{ run?: string }> }>;
    };
    const script = workflow.jobs["unit-matrix-gate"]?.steps?.[0]?.run;
    expect(script).toBeTruthy();
    const run = (profile: string, required: string, result: string) => {
      execFileSync("bash", ["-c", script ?? "exit 2"], {
        env: {
          ...process.env,
          PROFILE_RESULT: profile,
          MATRIX_REQUIRED: required,
          MATRIX_RESULT: result,
        },
        stdio: "pipe",
      });
    };
    expect(() => run("success", "true", "success")).not.toThrow();
    expect(() => run("success", "false", "skipped")).not.toThrow();
    const rejectedCases: Array<[string, string, string]> = [
      ["success", "true", "failure"],
      ["success", "true", "skipped"],
      ["success", "true", "cancelled"],
      ["success", "false", "success"],
      ["success", "false", "failure"],
      ["success", "", "skipped"],
      ["failure", "false", "skipped"],
    ];
    for (const [profile, required, result] of rejectedCases) {
      expect(() => run(profile, required, result)).toThrow();
    }
  });

  it("keeps GitHub rulesets authoritative for merge gates", () => {
    expect(stableRequiredChecks.length).toBeGreaterThan(0);
    const statusChecksRule = mainRuleset.rules.find((rule) => rule.type === "required_status_checks");
    expect(statusChecksRule?.parameters?.strict_required_status_checks_policy).toBe(true);
    expect(stableRequiredChecks).toContain("ci / unit-matrix-gate");
  });

  it("keeps unit-test failures visible in logs while preserving JUnit reports", () => {
    const observableUnitCommand = "pnpm run test:unit --reporter=default --reporter=junit --outputFile.junit=junit.xml";
    expect(
      ci.match(new RegExp(observableUnitCommand.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"), "gu")) ?? [],
    ).toHaveLength(2);
    expect(ci).not.toContain("pnpm run test:unit --reporter=junit --outputFile=junit.xml");
  });

  it("keeps test failures authoritative after continue-on-error test steps", () => {
    expect(ci).toContain("steps.tests.outcome != 'success'");
    expect(ci.toLowerCase()).not.toContain("mergify");
  });
});
