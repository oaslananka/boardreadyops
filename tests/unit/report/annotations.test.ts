import { describe, expect, it } from "vitest";
import { createFinding, type Severity } from "../../../src/core/findings.js";
import { emitAnnotations } from "../../../src/report/annotations.js";
import { registerBuiltInRules } from "../../../src/rules/_index.js";

registerBuiltInRules();

function emitted(findings: ReturnType<typeof finding>[]): string[] {
  let output = "";
  emitAnnotations(findings, {
    write(chunk: string) {
      output += chunk;
      return true;
    },
  } as NodeJS.WritableStream);
  return output.split("\n").filter(Boolean);
}

function finding(message: string, severity: Severity = "high", path = "board.kicad_sch") {
  return createFinding({
    ruleId: "design.unique-references",
    severity,
    message,
    resource: { path, kind: "schematic" },
  });
}

describe("annotations of one run", () => {
  it("writes one line per problem and file, named in words", () => {
    const lines = emitted([finding("R1 is used twice."), finding("R2 is used twice."), finding("R3 is used twice.")]);

    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("title=Duplicate reference designators");
    expect(lines[0]).not.toContain("title=design.unique-references");
    expect(lines[0]).toContain("R1 is used twice. There are 2 more like this.");
  });

  it("keeps files and severities apart", () => {
    const lines = emitted([
      finding("R1 is used twice."),
      finding("R2 is used twice.", "high", "other.kicad_sch"),
      finding("R3 is used twice.", "low"),
    ]);

    expect(lines).toHaveLength(3);
  });

  it("leaves out what the project has accepted", () => {
    expect(emitted([{ ...finding("R1 is used twice."), suppressed: true }])).toEqual([]);
  });
});
