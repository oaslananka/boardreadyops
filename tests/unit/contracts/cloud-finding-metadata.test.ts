import { describe, expect, it } from "vitest";
import {
  cloudFindingEvidenceMetadata,
  cloudFindingMetadata,
  legacyLibraryFindingIdentityPayload,
} from "../../../packages/contracts/src/cloud-finding-metadata.js";

describe("cloudFindingMetadata", () => {
  it("returns message/path/project unchanged for non-library rules", () => {
    const message = "Something went wrong at /home/alice/secret.kicad_sch";
    const path = "/home/alice/secret.kicad_sch";
    const project = "/Users/alice/project.kicad_pro";

    expect(cloudFindingMetadata("erc.pin_not_connected", message, path, project)).toEqual({
      message,
      path,
      project,
    });
  });

  it("replaces the library-rule message with a fixed sanitized message", () => {
    const result = cloudFindingMetadata(
      "erc.lib_symbol_issues",
      "Library symbol issue at /home/alice/.local/share/kicad/7.0/symbols/Device.kicad_sym",
      "relative/path.kicad_sym",
      "relative/project.kicad_pro",
    );

    expect(result.message).toBe(
      "KiCad reported a symbol library issue. Review the local ERC report for library details.",
    );
    expect(result.message).not.toContain("/home/alice");
    expect(result.message).not.toContain("Device.kicad_sym");
  });

  it("preserves a safe relative path and project for library rules", () => {
    const result = cloudFindingMetadata(
      "erc.lib_symbol_issues",
      "ignored",
      "libs/custom.kicad_sym",
      "boards/main.kicad_pro",
    );

    expect(result).toEqual({
      message: "KiCad reported a symbol library issue. Review the local ERC report for library details.",
      path: "libs/custom.kicad_sym",
      project: "boards/main.kicad_pro",
    });
  });

  it("drops absolute POSIX paths so no user directory trace leaks", () => {
    const result = cloudFindingMetadata(
      "erc.lib_symbol_issues",
      "Library issue at /home/alice/private/libs/Device.kicad_sym",
      "/home/alice/private/libs/Device.kicad_sym",
      "/home/alice/private/project.kicad_pro",
    );

    expect(result.path).toBeUndefined();
    expect(result.project).toBeUndefined();
    expect(result.message).not.toContain("alice");
    expect(result.message).not.toContain("/home");
  });

  it("drops Windows and UNC paths", () => {
    const windowsDrive = cloudFindingMetadata(
      "erc.lib_symbol_issues",
      "m",
      "C:\\Users\\alice\\lib.kicad_sym",
      "C:/Users/alice/proj.kicad_pro",
    );
    expect(windowsDrive.path).toBeUndefined();
    expect(windowsDrive.project).toBeUndefined();

    const unc = cloudFindingMetadata(
      "erc.lib_symbol_issues",
      "m",
      "\\\\server\\share\\lib.kicad_sym",
      "//server/share/proj",
    );
    expect(unc.path).toBeUndefined();
    // //server/share/proj starts with empty segment when split by /, so also rejected
    expect(unc.project).toBeUndefined();
  });

  it("drops paths containing '.' or '..' segments or empty segments", () => {
    const cases = [
      "foo/../bar.kicad_sym",
      "../bar.kicad_sym",
      "foo/./bar.kicad_sym",
      "./bar.kicad_sym",
      "foo//bar.kicad_sym",
      "/leading/slash.kicad_sym",
      "trailing/slash/",
      "foo/..",
      ".",
      "..",
    ];

    for (const input of cases) {
      const result = cloudFindingMetadata("erc.lib_symbol_issues", "m", input, input);
      expect(result.path, `path should be rejected: ${input}`).toBeUndefined();
      expect(result.project, `project should be rejected: ${input}`).toBeUndefined();
    }
  });

  it("drops paths longer than 1024 characters and keeps 1024-character paths", () => {
    const ok = "a".repeat(1024);
    const tooLong = "a".repeat(1025);

    expect(cloudFindingMetadata("erc.lib_symbol_issues", "m", ok, ok).path).toBe(ok);
    expect(cloudFindingMetadata("erc.lib_symbol_issues", "m", tooLong, tooLong).path).toBeUndefined();
  });

  it("drops paths containing control characters", () => {
    const cases = [
      "foo\u0000bar.kicad_sym",
      "foo\nbar.kicad_sym",
      "foo\tbar.kicad_sym",
      "foo\u001fbar",
      "foo\u007fbar",
    ];

    for (const input of cases) {
      const result = cloudFindingMetadata("erc.lib_symbol_issues", "m", input, input);
      expect(result.path, `control char should be rejected: ${JSON.stringify(input)}`).toBeUndefined();
      expect(result.project).toBeUndefined();
    }
  });

  it("drops undefined or empty paths", () => {
    expect(cloudFindingMetadata("erc.lib_symbol_issues", "m", undefined, undefined)).toEqual({
      message: "KiCad reported a symbol library issue. Review the local ERC report for library details.",
      path: undefined,
      project: undefined,
    });
    expect(cloudFindingMetadata("erc.lib_symbol_issues", "m", "", "").path).toBeUndefined();
  });
});

describe("legacyLibraryFindingIdentityPayload", () => {
  it("returns undefined for non-library rules", () => {
    expect(legacyLibraryFindingIdentityPayload("erc.pin_not_connected", "error", "msg", "some/path")).toBeUndefined();
  });

  it("produces a legacy identity payload only for library rules with project set to empty string", () => {
    const payload = legacyLibraryFindingIdentityPayload(
      "erc.lib_symbol_issues",
      "warning",
      "Library symbol issue at /home/alice/libs/Device.kicad_sym",
      "/home/alice/libs/Device.kicad_sym",
    );

    expect(payload).toBeTypeOf("string");
    expect(JSON.parse(payload as string)).toEqual({
      ruleId: "erc.lib_symbol_issues",
      path: "/home/alice/libs/Device.kicad_sym",
      project: "",
      message: "Library symbol issue at /home/alice/libs/Device.kicad_sym",
      severity: "warning",
    });
  });

  it("normalizes a missing path to an empty string in the legacy payload", () => {
    const payload = legacyLibraryFindingIdentityPayload("erc.lib_symbol_issues", "error", "msg", undefined);
    expect(payload).toBeTypeOf("string");
    expect(JSON.parse(payload as string)).toMatchObject({ path: "", project: "" });
  });
});

describe("cloudFindingEvidenceMetadata", () => {
  it("returns the original evidence unchanged for non-library rules", () => {
    const evidence = {
      ruleId: "erc.pin_not_connected",
      label: "Added finding: pin not connected at /home/alice/secret.kicad_sch",
      path: "/home/alice/secret.kicad_sch",
      severity: "error" as const,
    };

    const result = cloudFindingEvidenceMetadata(evidence);
    expect(result).toBe(evidence);
    expect(result.label).toContain("/home/alice/secret.kicad_sch");
  });

  it("preserves the 'Added finding:' prefix while sanitizing the label body and path", () => {
    const result = cloudFindingEvidenceMetadata({
      ruleId: "erc.lib_symbol_issues",
      label: "Added finding: Library symbol issue at /home/alice/libs/Device.kicad_sym",
      path: "/home/alice/libs/Device.kicad_sym",
    });

    expect(result.label).toBe(
      "Added finding: KiCad reported a symbol library issue. Review the local ERC report for library details.",
    );
    expect(result.path).toBeUndefined();
    expect(result.label).not.toContain("alice");
  });

  it("preserves severity-change prefixes like 'Worsened finding (high → medium):'", () => {
    const result = cloudFindingEvidenceMetadata({
      ruleId: "erc.lib_symbol_issues",
      label: "Worsened finding (high → medium): Library symbol issue at C:\\Users\\alice\\libs\\Device.kicad_sym",
      path: "C:\\Users\\alice\\libs\\Device.kicad_sym",
    });

    expect(result.label).toBe(
      "Worsened finding (high → medium): KiCad reported a symbol library issue. Review the local ERC report for library details.",
    );
    expect(result.path).toBeUndefined();
    expect(result.label).not.toContain("alice");
  });

  it("preserves other recognized prefixes (Resolved/Improved)", () => {
    const resolved = cloudFindingEvidenceMetadata({
      ruleId: "erc.lib_symbol_issues",
      label: "Resolved finding: Library symbol issue at /home/alice/lib.kicad_sym",
      path: "libs/relative.kicad_sym",
    });
    expect(resolved.label).toBe(
      "Resolved finding: KiCad reported a symbol library issue. Review the local ERC report for library details.",
    );
    expect(resolved.path).toBe("libs/relative.kicad_sym");

    const improved = cloudFindingEvidenceMetadata({
      ruleId: "erc.lib_symbol_issues",
      label: "Improved finding (medium → low): old detail",
      path: "libs/relative.kicad_sym",
    });
    expect(improved.label).toBe(
      "Improved finding (medium → low): KiCad reported a symbol library issue. Review the local ERC report for library details.",
    );
  });

  it("uses only the sanitized message when the label has no recognized prefix", () => {
    const result = cloudFindingEvidenceMetadata({
      ruleId: "erc.lib_symbol_issues",
      label: "Library symbol issue at /home/alice/lib.kicad_sym",
      path: "/home/alice/lib.kicad_sym",
      note: "keep-me",
    });

    expect(result.label).toBe(
      "KiCad reported a symbol library issue. Review the local ERC report for library details.",
    );
    expect(result.path).toBeUndefined();
    expect(result.note).toBe("keep-me");
  });

  it("keeps a safe relative evidence path for library rules", () => {
    const result = cloudFindingEvidenceMetadata({
      ruleId: "erc.lib_symbol_issues",
      label: "Added finding: detail",
      path: "libs/custom.kicad_sym",
    });
    expect(result.path).toBe("libs/custom.kicad_sym");
  });
});
