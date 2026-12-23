import path from "node:path";
import { describe, expect, it } from "vitest";
import { runPipeline } from "../../../src/core/pipeline.js";
import { clearRulesForTests, type Rule, registerRule } from "../../../src/core/rule-registry.js";
import { buildReleasePrepareSummary, releasePrepareExitCode } from "../../../src/release/prepare.js";
import { formatHtml } from "../../../src/report/html.js";
import { formatJson } from "../../../src/report/json.js";
import { formatJunit } from "../../../src/report/junit.js";
import { formatMarkdown } from "../../../src/report/markdown.js";
import { formatSarif } from "../../../src/report/sarif.js";

const fixtureDir = path.resolve(process.cwd(), "tests/fixtures/projects/jlcpcb-complete");

describe("pipeline not-checked rules", () => {
  it("keeps findings from other rules and marks the crashed rule as not checked", async () => {
    clearRulesForTests();
    const goodRule: Rule = {
      meta: {
        id: "custom.good-rule",
        title: "Good Rule",
        description: "Produces a finding",
        rationale: "Proves other rules still run",
        defaultSeverity: "high",
        appliesTo: ["pcb"],
        configKeys: [],
        kicadVersions: ["9", "10"],
        tags: ["test"],
        category: "unclassified",
        evidenceType: "unclassified",
        fixability: "unclassified",
        vendorDependence: "unclassified",
      },
      run: async (context) => [
        {
          ruleId: "custom.good-rule",
          severity: "high",
          message: "Expected finding from a healthy rule.",
          project: context.projects[0]?.projectFile,
          resource: { path: context.projects[0]?.projectFile ?? "project.kicad_pro", kind: "project" },
          fingerprint: "good-rule-finding",
        },
      ],
    };
    const badRule: Rule = {
      meta: {
        id: "custom.bad-rule",
        title: "Bad Rule",
        description: "Throws during execution",
        rationale: "Proves not-checked handling",
        defaultSeverity: "high",
        appliesTo: ["pcb"],
        configKeys: [],
        kicadVersions: ["9", "10"],
        tags: ["test"],
        category: "unclassified",
        evidenceType: "unclassified",
        fixability: "unclassified",
        vendorDependence: "unclassified",
      },
      run: async () => {
        throw new Error(
          `Boom at C:\\Users\\alice\\secret\\board.kicad_pcb\n` +
            `    at run (C:\\Users\\alice\\secret\\rule.ts:1:1)\n` +
            `file:///home/runner/private/stack.ts:2:3`,
        );
      },
    };

    registerRule(goodRule);
    registerRule(badRule);

    try {
      const result = await runPipeline({
        path: fixtureDir,
        rules: ["custom.good-rule", "custom.bad-rule"],
        failOn: "never",
      });

      expect(result.findings.some((finding) => finding.ruleId === "custom.good-rule")).toBe(true);
      expect(result.notChecked).toHaveLength(1);
      expect(result.notChecked?.[0]).toMatchObject({
        ruleId: "custom.bad-rule",
      });
      expect(result.notChecked?.[0]?.project).not.toMatch(/^[A-Za-z]:\\/);
      expect(result.notChecked?.[0]?.project).not.toContain("\\");
      expect(result.notChecked?.[0]?.project).not.toMatch(/^\/(Users|home|tmp)\//);

      const message = result.notChecked?.[0]?.message ?? "";
      expect(message).toBeTruthy();
      expect(message).not.toContain("/Users/");
      expect(message).not.toContain("/home/");
      expect(message).not.toContain("C:\\");
      expect(message).not.toContain("file://");
      expect(message).not.toContain("\n");
      expect(message).not.toContain("    at ");

      // Never a pass/readiness-ready when a rule could not run.
      expect(result.summary.failed).toBe(true);
      expect(result.readiness?.status).toBe("blocked");
      expect(result.readiness?.warnings.join("\n")).toContain("custom.bad-rule");

      // Release prepare uses the summary/result decision and must fail.
      const release = buildReleasePrepareSummary({
        generate: { status: "skipped", reason: "test" },
        validate: { status: result.summary.failed ? "failed" : "passed", summary: result.summary },
      });
      expect(release.decision.status).toBe("fail");
      expect(releasePrepareExitCode(release)).toBe(1);

      // Action/check conclusion is driven by summary.failed.
      expect(result.summary.failed).toBe(true);

      // Reports show Not checked and do not leak paths/stacks.
      const markdown = formatMarkdown(result);
      const html = formatHtml(result);
      const sarif = formatSarif(result);
      const junit = formatJunit(result);
      const json = formatJson(result);
      for (const rendered of [markdown, html, sarif, junit, json]) {
        expect(rendered).toContain("custom.bad-rule");
        expect(rendered).not.toContain("C:\\Users\\alice");
        expect(rendered).not.toContain("/home/runner/private");
        expect(rendered).not.toContain("file:///home/runner/private/stack.ts");
        expect(rendered).not.toContain("at run (C:\\Users\\alice");
      }
      expect(json).toContain('"notChecked"');
    } finally {
      clearRulesForTests();
    }
  });

  it("does not pass summarizeFindings when notChecked exists in the result summary path", async () => {
    clearRulesForTests();
    const badRule: Rule = {
      meta: {
        id: "custom.only-bad",
        title: "Only bad rule",
        description: "Throws",
        rationale: "test",
        defaultSeverity: "low",
        appliesTo: ["pcb"],
        configKeys: [],
        kicadVersions: ["9", "10"],
        tags: ["test"],
        category: "unclassified",
        evidenceType: "unclassified",
        fixability: "unclassified",
        vendorDependence: "unclassified",
      },
      run: async () => {
        throw new Error("boom");
      },
    };
    registerRule(badRule);
    try {
      const result = await runPipeline({ path: fixtureDir, rules: ["custom.only-bad"], failOn: "never" });
      expect(result.findings).toEqual([]);
      expect(result.notChecked).toHaveLength(1);
      expect(result.summary.total).toBe(0);
      expect(result.summary.failed).toBe(true);
      expect(result.readiness?.status).toBe("blocked");
    } finally {
      clearRulesForTests();
    }
  });
});
