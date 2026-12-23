import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { releasePrepareCommand } from "../../../src/cli/commands/release.js";
import { runPipeline, sanitizeRuleErrorMessage } from "../../../src/core/pipeline.js";
import { clearRulesForTests, type Rule, registerRule } from "../../../src/core/rule-registry.js";
import { boardPageData } from "../../../src/report/board/data.js";
import { boardPageHtml } from "../../../src/report/board/page.js";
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

      // Reports show Not checked and do not leak paths/stacks.
      const markdown = formatMarkdown(result);
      const html = boardPageHtml(boardPageData({ result }));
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
      expect(junit).toContain('errors="1"');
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

  it.each([
    ["bad (/home/alice/x.ts:3)", "bad ([path]"],
    ["path=/home/alice/x", "path=[path]"],
    ["read `C:\\Users\\alice\\x`", "read `[path]"],
    ["<file:///home/a>", "<[path]"],
    [
      "ENOENT: no such file or directory, open '/home/alice/x.kicad_sch'",
      "ENOENT: no such file or directory, open '[path]",
    ],
    ["R1/R2 and/or 5 V / 3 V N/A", "R1/R2 and/or 5 V / 3 V N/A"],
  ])("redacts paths in %s without touching ratios", async (raw, expected) => {
    clearRulesForTests();
    const rule: Rule = {
      meta: {
        id: "custom.table-path-rule",
        title: "Table path rule",
        description: "Throws a message with a path token",
        rationale: "Proves path token redaction",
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
        throw new Error(raw);
      },
    };
    registerRule(rule);
    try {
      const result = await runPipeline({ path: fixtureDir, rules: ["custom.table-path-rule"], failOn: "never" });
      expect(result.notChecked).toHaveLength(1);
      const message = result.notChecked?.[0]?.message ?? "";
      expect(message).toBe(expected);
      expect(message).not.toContain("alice");
    } finally {
      clearRulesForTests();
    }
  });

  it.each([
    ["C1 NEL", "bad\u0085/home/alice/secret"],
    ["C1 APC", "bad\u009f/home/alice/secret"],
    ["C0 BEL", "bad\u0007/home/alice/secret"],
    ["line separator", "bad\u2028/home/alice/secret"],
    ["paragraph separator", "bad\u2029C:\\Users\\alice\\secret"],
    ["C1 before file URL", "bad\u0085file:///home/alice/secret"],
  ])("redacts paths glued to control characters (%s)", async (_label, raw) => {
    clearRulesForTests();
    const rule: Rule = {
      meta: {
        id: "custom.control-path-rule",
        title: "Control path rule",
        description: "Throws a message with a control character glued to a path",
        rationale: "Proves control characters cannot hide absolute paths",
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
        throw new Error(raw);
      },
    };
    registerRule(rule);
    try {
      const result = await runPipeline({ path: fixtureDir, rules: ["custom.control-path-rule"], failOn: "never" });
      expect(result.notChecked).toHaveLength(1);
      const message = result.notChecked?.[0]?.message ?? "";
      expect(message).toContain("[path]");
      expect(message).not.toContain("alice");
      expect(/[\p{Cc}\u2028\u2029]/u.test(message)).toBe(false);
    } finally {
      clearRulesForTests();
    }
  });

  it("redacts an absolute run root that contains a space", async () => {
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), "boardreadyops sanitize "));
    await fs.writeFile(path.join(temp, "demo.kicad_pro"), "");
    const badRule: Rule = {
      meta: {
        id: "custom.root-path-rule",
        title: "Rule with a path-like message",
        description: "Throws an error whose message contains absolute paths",
        rationale: "Proves the message sanitizer",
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
      run: async (context) => {
        throw new Error(
          `boom ${context.root}/missing.kicad_pcb /usr/local/lib/node/missing file:///home/runner/private/stack.ts`,
        );
      },
    };
    registerRule(badRule);
    try {
      const result = await runPipeline({ path: temp, rules: ["custom.root-path-rule"], failOn: "never" });
      expect(result.notChecked).toHaveLength(1);
      const message = result.notChecked?.[0]?.message ?? "";
      expect(message).toContain("boom");
      expect(message).not.toContain(temp);
      expect(message).not.toContain("/usr/local/lib/node/missing");
      expect(message).not.toContain("file:///home/runner/private/stack.ts");
      expect(message).toContain("[path]");
      expect(message).not.toMatch(/(^|\s)\/[^\s]*/);
    } finally {
      await fs.rm(temp, { recursive: true, force: true });
      clearRulesForTests();
    }
  });

  describe("sanitizeRuleErrorMessage", () => {
    it.each([
      ["boom\u0085/home/alice/secret\u0007 end", "boom [path] end"],
      ["boom C:\\Users\\alice\\secret end", "boom [path] end"],
      ["boom file:///home/alice/secret end", "boom [path] end"],
    ])("separates control characters before redacting path tokens (%s)", (raw, expected) => {
      expect(sanitizeRuleErrorMessage(new Error(raw), "/")).toBe(expected);
    });

    it("falls back to a fixed message when nothing remains", () => {
      expect(sanitizeRuleErrorMessage(new Error("\u0007"), "/")).toBe("Rule execution failed.");
    });
  });

  describe("releasePrepareCommand with a throwing rule", () => {
    it("exits 1 with decision fail and records the not-checked rule on the validate stage", async () => {
      clearRulesForTests();
      const badRule: Rule = {
        meta: {
          id: "custom.prepare-bad",
          title: "Prepare Bad Rule",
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
      const temp = await fs.mkdtemp(path.join(os.tmpdir(), "boardreadyops prepare "));
      try {
        const projectDir = path.join(temp, "project");
        await fs.cp(fixtureDir, projectDir, { recursive: true });
        const streams = {
          stdout: {
            write(_chunk: string) {
              return true;
            },
          } as unknown as NodeJS.WritableStream,
          stderr: {
            write(_chunk: string) {
              return true;
            },
          } as unknown as NodeJS.WritableStream,
        };
        const code = await releasePrepareCommand(
          projectDir,
          { skipGenerate: true, rule: ["custom.prepare-bad"], quiet: true },
          streams,
        );
        expect(code).toBe(1);
        const summaryPath = path.join(projectDir, "build", "boardreadyops-release", "release-prepare.json");
        const summary = JSON.parse(await fs.readFile(summaryPath, "utf8")) as {
          decision: { status: string };
          stages: {
            validate: { status: string; notChecked?: Array<{ ruleId: string }> };
          };
        };
        expect(summary.decision.status).toBe("fail");
        expect(summary.stages.validate.status).toBe("failed");
        expect(summary.stages.validate.notChecked).toHaveLength(1);
        expect(summary.stages.validate.notChecked?.[0]?.ruleId).toBe("custom.prepare-bad");
      } finally {
        await fs.rm(temp, { recursive: true, force: true });
        clearRulesForTests();
      }
    });
  });
});
