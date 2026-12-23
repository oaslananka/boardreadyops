import { describe, expect, it } from "vitest";
import {
  kicadCliVersionDecision,
  parseKicadMajor,
  parseKicadVersion,
  SUPPORTED_KICAD_CLI_VERSIONS,
} from "../../../src/kicad/version.js";

describe("KiCad CLI version support", () => {
  it.each([
    ["10.0.9", true, "10.0.9"],
    ["10.0.4-10.0.4-0~ubuntu24.04.1", true, "10.0.4-10.0.4-0~ubuntu24.04.1"],
    ["10.0.9-1.fc42", true, "10.0.9-1.fc42"],
    ["10.0.9+dfsg-1", true, "10.0.9+dfsg-1"],
    ["11.0.0", true, "11.0.0"],
    ["11.0.0-rc1", true, "11.0.0-rc1"],
    ["11.0.0-rc1-12-gabc1234def", true, "11.0.0-rc1-12-gabc1234def"],
  ])("accepts supported version %s and keeps the full version", (version, supported, fullVersion) => {
    expect(kicadCliVersionDecision(version)).toMatchObject({ supported, fullVersion });
  });

  it.each(["10.1.0", "12.0.0", "10.0.9.1", "10.0.1234567", "not a version", ""])(
    "refuses unsupported or unreadable version %s with supported versions named",
    (version) => {
      const decision = kicadCliVersionDecision(version);
      expect(decision.supported).toBe(false);
      if (decision.supported) return;
      expect(decision.message).toContain(SUPPORTED_KICAD_CLI_VERSIONS);
      expect(decision.message).toContain("10.0.x");
      expect(decision.message).toContain("11.x");
      if (version === "10.1.0" || version === "12.0.0") {
        expect(decision.reason).toBe("unsupported");
        expect(decision.message).toContain(version);
      } else {
        expect(decision.reason).toBe("unreadable");
      }
    },
  );

  it("parses structured version components without guessing", () => {
    expect(parseKicadVersion("11.0.0-rc1")).toEqual({ major: 11, minor: 0, patch: 0 });
    expect(parseKicadVersion("10.0.9")).toEqual({ major: 10, minor: 0, patch: 9 });
    expect(parseKicadVersion("10.0.4-10.0.4-0~ubuntu24.04.1")).toEqual({ major: 10, minor: 0, patch: 4 });
    expect(parseKicadVersion("11.0.0-rc1-12-gabc1234def")).toEqual({ major: 11, minor: 0, patch: 0 });
    expect(parseKicadVersion("10.0.9.1")).toBeUndefined();
    expect(parseKicadVersion("10.0.1234567")).toBeUndefined();
    expect(parseKicadVersion("not a version")).toBeUndefined();
    expect(parseKicadMajor("11.0.0-rc1")).toBe(11);
  });
});
