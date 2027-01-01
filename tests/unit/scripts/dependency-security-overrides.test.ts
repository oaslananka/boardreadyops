import { readFile } from "node:fs/promises";
import * as yaml from "js-yaml";
import { describe, expect, it } from "vitest";

type WorkspacePolicy = {
  minimumReleaseAge?: number;
  minimumReleaseAgeExclude?: string[];
  overrides?: Record<string, string>;
};

describe("dependency security overrides", () => {
  it.each([
    ["cross-spawn", "cross-spawn@>=7.0.0 <7.1.1", 7, 1, 1],
    ["glob", "glob@>=10.0.0 <15.0.14", 15, 0, 14],
    ["minimatch", "minimatch@>=10.0.0 <11.0.25", 11, 0, 25],
    ["semver", "semver@>=7.0.0 <7.8.6", 7, 8, 6],
    ["vite", "vite@^8.0.0", 8, 2, 5],
    ["fast-xml-parser", "fast-xml-parser@>=5 <5.12.1", 5, 12, 1],
    ["terser", "terser@>=5 <5.51.3", 5, 51, 3],
    ["ws", "ws@>=7 <7.5.16", 7, 5, 16],
    ["ws", "ws@>=8 <8.23.4", 8, 23, 4],
  ] as const)("keeps resolved %s on its patched version floor", async (name, selector, major, minor, patch) => {
    const workspace = yaml.load(await readFile("pnpm-workspace.yaml", "utf8")) as WorkspacePolicy;
    const lockfile = yaml.load(await readFile("pnpm-lock.yaml", "utf8")) as WorkspacePolicy & {
      packages?: Record<string, unknown>;
    };
    const resolved = workspace.overrides?.[selector];
    const meetsFloor = (version: string) => {
      expect(version).toMatch(/^\d+\.\d+\.\d+$/u);
      const [m = 0, n = 0, p = 0] = version.split(".").map(Number);
      expect(m === major && (n > minor || (n === minor && p >= patch))).toBe(true);
    };
    meetsFloor(resolved ?? "");
    expect(lockfile.overrides?.[selector]).toBe(resolved);
    const packages = Object.keys(lockfile.packages ?? {}).filter((key) =>
      key.startsWith(name === "ws" ? `${name}@${major}.` : `${name}@`),
    );
    expect(packages.length).toBeGreaterThan(0);
    for (const key of packages) meetsFloor(key.slice(name.length + 1));
  });

  it("keeps every resolved glob above the GHSA-w4g8-mp59-hhc3 floor without bypassing the release quarantine", async () => {
    const workspace = yaml.load(await readFile("pnpm-workspace.yaml", "utf8")) as WorkspacePolicy;
    const lockfileText = await readFile("pnpm-lock.yaml", "utf8");
    const lockfile = yaml.load(lockfileText) as WorkspacePolicy & { packages?: Record<string, unknown> };
    const renovate = JSON.parse(await readFile("renovate.json", "utf8")) as {
      packageRules?: { matchDepNames?: string[] }[];
    };
    const selector = "glob@>=10.0.0 <15.0.14";

    expect(workspace.overrides?.[selector]).toBe("15.0.14");
    expect(lockfile.overrides?.[selector]).toBe("15.0.14");
    expect(workspace.overrides).not.toHaveProperty("glob@>=10.0.0 <15.0.10");
    expect(lockfile.overrides).not.toHaveProperty("glob@>=10.0.0 <15.0.10");
    expect(renovate.packageRules?.some((rule) => rule.matchDepNames?.includes(selector))).toBe(true);
    expect(renovate.packageRules?.some((rule) => rule.matchDepNames?.includes("glob@>=10.0.0 <15.0.10"))).toBe(false);
    // glob@15.0.14 (2026-12-25T21:52:52.292Z) and minimatch@11.0.26
    // (2026-12-25T21:36:08.835Z) mature from the seven-day quarantine at
    // 2027-01-01T21:52:52Z. Do not admit either before then; a frozen install
    // under the ordinary policy must fail until that time.
    expect(workspace.minimumReleaseAge).toBe(10_080);
    expect(workspace.minimumReleaseAgeExclude).not.toContain("glob@15.0.14");
    expect(workspace.minimumReleaseAgeExclude).not.toContain("minimatch@11.0.26");
    expect(lockfile.packages).toHaveProperty("minimatch@11.0.26");

    const resolved = Object.keys(lockfile.packages ?? {}).filter((key) => key.startsWith("glob@"));
    expect(resolved).toContain("glob@15.0.14");
    for (const key of resolved) {
      const version = key.slice("glob@".length);
      expect(version).toMatch(/^15\.\d+\.\d+$/u);
      const [, minor = 0, patch = 0] = version.split(".").map(Number);
      expect(minor > 0 || (minor === 0 && patch >= 14)).toBe(true);
    }
    expect(lockfileText).not.toMatch(/^ {2}glob@15\.0\.1[0-3]:/mu);
  });

  it("requires dashboard approval before replacing the cross-spawn 7 security override with a major", async () => {
    const workspace = yaml.load(await readFile("pnpm-workspace.yaml", "utf8")) as WorkspacePolicy;
    const renovate = JSON.parse(await readFile("renovate.json", "utf8")) as {
      packageRules?: {
        matchManagers?: string[];
        matchDepTypes?: string[];
        matchDepNames?: string[];
        matchUpdateTypes?: string[];
        minimumReleaseAge?: string;
        dependencyDashboardApproval?: boolean;
      }[];
    };
    const selector = "cross-spawn@>=7.0.0 <7.1.1";

    // 7.1.1 is the first patched 7.x release. The 8.0.0 major is ESM-only with
    // breaking API changes, so a same-major patch must stay automatic while a
    // major replacement waits for dashboard approval like the other audited
    // transitive overrides.
    expect(workspace.overrides?.[selector]).toMatch(/^7\.\d+\.\d+$/u);
    const rule = renovate.packageRules?.find((candidate) => candidate.matchDepNames?.includes(selector));
    expect(rule).toMatchObject({
      matchManagers: ["npm"],
      matchDepTypes: ["pnpm-workspace.overrides"],
      matchUpdateTypes: ["major"],
      minimumReleaseAge: "14 days",
      dependencyDashboardApproval: true,
    });
  });

  it("keeps the signed archive importer on patched tar releases", async () => {
    const web = JSON.parse(await readFile("apps/web/package.json", "utf8")) as {
      dependencies?: Record<string, string>;
    };
    const workspace = yaml.load(await readFile("pnpm-workspace.yaml", "utf8")) as WorkspacePolicy;
    const lockfile = yaml.load(await readFile("pnpm-lock.yaml", "utf8")) as {
      packages?: Record<string, unknown>;
    };
    const meetsFloor = (version: string) => {
      expect(version).toMatch(/^8\.\d+\.\d+$/u);
      const [, minor = 0, patch = 0] = version.split(".").map(Number);
      // GHSA-q375-c72j-q2hj and GHSA-h4px-73qx-fmc4: 8.2.1 is not sufficient.
      expect(minor > 2 || (minor === 2 && patch >= 2)).toBe(true);
    };
    const declared = web.dependencies?.tar ?? "";
    meetsFloor(declared);
    const resolved = Object.keys(lockfile.packages ?? {}).filter((key) => key.startsWith("tar@"));
    expect(resolved).toContain(`tar@${declared}`);
    for (const key of resolved) meetsFloor(key.slice("tar@".length));
    for (const entry of workspace.minimumReleaseAgeExclude ?? []) {
      if (entry.startsWith("tar@")) meetsFloor(entry.slice("tar@".length));
    }
  });

  it("keeps all resolved Hono Node Server packages on the patched 2.1 line", async () => {
    const workspace = yaml.load(await readFile("pnpm-workspace.yaml", "utf8")) as WorkspacePolicy;
    const lockfile = yaml.load(await readFile("pnpm-lock.yaml", "utf8")) as WorkspacePolicy & {
      packages?: Record<string, unknown>;
    };
    const patched = workspace.overrides?.["@hono/node-server@<2.1.11"];
    expect(patched).toMatch(/^2\.\d+\.\d+$/u);
    const [, minor = 0, patch = 0] = (patched ?? "0.0.0").split(".").map(Number);
    expect(minor > 1 || (minor === 1 && patch >= 11)).toBe(true);
    expect(lockfile.overrides?.["@hono/node-server@<2.1.11"]).toBe(patched);
    const resolved = Object.keys(lockfile.packages ?? {}).filter((key) => key.startsWith("@hono/node-server@"));
    expect(resolved.length).toBeGreaterThan(0);
    for (const key of resolved) {
      expect(key).toMatch(/^@hono\/node-server@2\.\d+\.\d+$/u);
      const [, resolvedMinor = "0", resolvedPatch = "0"] = key.match(/@2\.(\d+)\.(\d+)$/u) ?? [];
      expect(Number(resolvedMinor) > 1 || (Number(resolvedMinor) === 1 && Number(resolvedPatch) >= 11)).toBe(true);
    }
  });
  it("keeps Pa11y on the audited Puppeteer 25 browser stack", async () => {
    const workspace = yaml.load(await readFile("pnpm-workspace.yaml", "utf8")) as WorkspacePolicy;
    const lockfile = await readFile("pnpm-lock.yaml", "utf8");

    expect(workspace.overrides?.["pa11y>puppeteer"]).toMatch(/^25\.\d+\.\d+$/u);
    expect(lockfile).not.toContain("extract-zip@2.0.1");
  });

  it("keeps the authenticated audit off the vulnerable esbuild 0.27 line", async () => {
    const workspace = yaml.load(await readFile("pnpm-workspace.yaml", "utf8")) as WorkspacePolicy;
    const lockfile = await readFile("pnpm-lock.yaml", "utf8");

    expect(workspace.overrides?.["fontless>esbuild"]).toBe("0.28.2");
    expect(lockfile).not.toContain("esbuild@0.27.7");
  });

  it("keeps the Action JSON BigInt parser on the bounded-regex security fix", async () => {
    const workspace = yaml.load(await readFile("pnpm-workspace.yaml", "utf8")) as WorkspacePolicy;
    const lockfile = await readFile("pnpm-lock.yaml", "utf8");
    const actionBundle = await readFile("dist/action/index.cjs", "utf8");

    const resolved = workspace.overrides?.["json-with-bigint"];
    expect(resolved).toMatch(/^\d+\.\d+\.\d+$/u);
    const version = (resolved ?? "0.0.0").split(".").map(Number);
    const major = version[0] ?? 0;
    const minor = version[1] ?? 0;
    const patch = version[2] ?? 0;
    expect(major > 3 || (major === 3 && (minor > 5 || (minor === 5 && patch >= 12)))).toBe(true);
    expect(lockfile).toContain(`json-with-bigint@${resolved}:`);
    expect(lockfile).not.toContain("json-with-bigint@3.5.8");
    // The library's 3.5.12 bounded quoted-string alternative replaces the
    // older exponential-backtracking pattern in the committed Action bundle.
    expect(actionBundle).toContain("var serializeBigInts = (text) => {");
    expect(actionBundle).toContain("var stringsOrLargeNumbers =");
    expect(actionBundle).not.toContain('(?:\\\\.|[^"])*');
  });

  it("keeps full OSV scans on patched dependency security floors", async () => {
    const workspace = yaml.load(await readFile("pnpm-workspace.yaml", "utf8")) as WorkspacePolicy;
    const lockfile = await readFile("pnpm-lock.yaml", "utf8");
    const actionBundle = await readFile("dist/action/index.cjs", "utf8");

    const patchedBraceExpansion = workspace.overrides?.["brace-expansion@>=5 <5.0.12"];
    expect(patchedBraceExpansion).toMatch(/^5\.\d+\.\d+$/u);
    const [, braceMinor = 0, bracePatch = 0] = (patchedBraceExpansion ?? "0.0.0").split(".").map(Number);
    expect(braceMinor > 0 || (braceMinor === 0 && bracePatch >= 12)).toBe(true);
    const lockedOverrides = (yaml.load(lockfile) as WorkspacePolicy).overrides;
    expect(lockedOverrides?.["brace-expansion@>=5 <5.0.12"]).toBe(patchedBraceExpansion);
    for (const match of lockfile.matchAll(/^ {2}brace-expansion@5\.(\d+)\.(\d+):/gmu)) {
      expect(Number(match[1]) > 0 || Number(match[2]) >= 12).toBe(true);
    }
    expect(workspace.overrides?.["fast-uri@>=3 <3.1.9"]).toBe("3.1.9");
    const patchedIpAddress = workspace.overrides?.["ip-address@<10.7.4"];
    expect(patchedIpAddress).toMatch(/^\d+\.\d+\.\d+$/u);
    const [major = 0, minor = 0, patch = 0] = (patchedIpAddress ?? "0.0.0").split(".").map(Number);
    expect(major > 10 || (major === 10 && (minor > 7 || (minor === 7 && patch >= 4)))).toBe(true);
    expect(lockfile).toContain(`ip-address@${patchedIpAddress}:`);
    const patchedUndici = workspace.overrides?.["undici@>=8.0.0 <8.11.0"];
    expect(patchedUndici).toMatch(/^\d+\.\d+\.\d+$/u);
    const [undiciMajor = 0, undiciMinor = 0, undiciPatch = 0] = (patchedUndici ?? "0.0.0").split(".").map(Number);
    expect(
      undiciMajor > 8 || (undiciMajor === 8 && (undiciMinor > 11 || (undiciMinor === 11 && undiciPatch >= 0))),
    ).toBe(true);
    expect(workspace.overrides?.["qs@>=6.7.0 <6.16.1"]).toBe("6.16.1");
    expect(workspace.minimumReleaseAgeExclude).toEqual(expect.arrayContaining(["fast-uri@3.1.9", "qs@6.16.1"]));
    expect(workspace.minimumReleaseAgeExclude).not.toContain("qs@6.16.0");
    expect(lockfile).toContain("qs@6.16.1:");
    expect(lockfile).not.toContain("qs@6.16.0:");
    expect(workspace.minimumReleaseAgeExclude).not.toContain("ip-address@10.7.1");
    expect(workspace.minimumReleaseAgeExclude).not.toContain("next@16.3.8");
    expect(workspace.overrides?.["next@<16.4.5"]).toBe("16.4.5");
    expect(lockfile).toContain("next@16.4.5:");
    expect(lockfile).not.toContain("next@16.4.1:");
    expect(lockfile).not.toContain("next@16.3.8:");
    expect(lockfile).not.toContain("ip-address@10.7.3:");
    const web = JSON.parse(await readFile("apps/web/package.json", "utf8")) as {
      dependencies?: Record<string, string>;
    };
    expect(web.dependencies?.next).toBe("16.4.5");
    expect(web.dependencies?.["@sentry/nextjs"]).toBe("^11.0.0");
    expect(lockfile).toContain("'@sentry/nextjs@11.29.0':");
    expect(workspace.minimumReleaseAgeExclude).not.toContain("brace-expansion@5.0.9");
    expect(workspace.minimumReleaseAgeExclude).not.toContain("brace-expansion@5.0.12");
    expect(workspace.minimumReleaseAgeExclude).not.toContain("undici@8.9.0");
    expect(workspace.minimumReleaseAgeExclude).not.toContain("undici@8.10.2");
    expect(workspace.minimumReleaseAgeExclude).not.toContain(`undici@${patchedUndici}`);
    expect(lockfile).not.toContain("brace-expansion@5.0.9");
    expect(lockfile).not.toContain("fast-uri@3.1.5");
    expect(lockfile).not.toContain("fast-uri@3.1.6");
    expect(lockfile).not.toContain("ip-address@10.3.1");
    expect(lockfile).not.toContain("js-yaml@5.3.0");
    expect(lockfile).not.toContain("undici@8.9.0");
    expect(lockfile).not.toContain("undici@8.10.2");
    // The vulnerable 8.x consumer is currently absent after the authenticated-audit dependency cleanup.
    // Keep the override above as a future floor, but do not require an otherwise-unused 8.x package in the graph.
    expect(actionBundle).not.toContain(
      "h2Options.maxConcurrentStreams != null && (!Number.isInteger(h2Options.connectionWindowSize)",
    );
    expect(actionBundle).toContain("node_modules/undici/lib/dispatcher/client.js");
    expect(actionBundle).toContain("maxConcurrentStreams must be a positive integer, greater than 0");
    expect(lockfile).not.toContain("qs@6.15.3");
    expect(lockfile).not.toContain("braces@3.0.3");
    expect(lockfile).not.toContain("http-cache-semantics@4.2.0");
  });
});
