import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import * as yaml from "js-yaml";
import { describe, expect, it } from "vitest";

const repositoryRoot = process.cwd();

async function repositoryFile(path: string): Promise<string> {
  return await readFile(join(repositoryRoot, path), "utf8");
}

/** Compare dotted releases. Every pin in this repository is a plain release, no prerelease tags. */
function compareVersions(left: string, right: string): number {
  const parse = (value: string): number[] => value.split(".").map((part) => Number.parseInt(part, 10) || 0);
  const [a, b] = [parse(left), parse(right)];
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/**
 * The package an override key selects.
 *
 * A key reads [parent>]*name[@range], and both halves can contain the other's delimiter --
 * 'archiver>readdir-glob' selects through a parent, 'fast-uri@>=3 <3.1.9' carries a range with
 * its own > inside. So the range comes off first, or the last > lands in the middle of it. A
 * range always opens with an @ following the name; the only other @ is a scope marker, which
 * sits at the start or straight after a > separator.
 */
function overridePackage(key: string): string {
  let range = -1;
  for (let index = 1; index < key.length; index += 1) {
    if (key[index] === "@" && key[index - 1] !== ">") {
      range = index;
      break;
    }
  }
  const named = range === -1 ? key : key.slice(0, range);
  return named.includes(">") ? named.slice(named.lastIndexOf(">") + 1) : named;
}

/**
 * The first release an override key treats as safe. 'hono@<4.12.34' is vulnerable below
 * 4.12.34, so 4.12.34 itself is safe; 'esbuild@<=0.24.2' covers 0.24.2 as well, so nothing at
 * or below it is. A key with no upper bound is a straight pin and has nothing to compare.
 */
function firstSafeRelease(key: string): { version: string; inclusive: boolean } | undefined {
  const bound = /<(=?)\s*(\d[\w.]*)/u.exec(key);
  return bound?.[2] ? { version: bound[2], inclusive: bound[1] !== "=" } : undefined;
}

type PinManager = {
  matchStrings?: string[];
  autoReplaceStringTemplate?: string;
};

/**
 * Structural consistency of the Fedora pin with its Renovate custom manager, independent
 * of the pinned version/digest values: the manager regex must capture exactly the
 * annotation value and FROM digest in the Dockerfile, and rendering the manager's
 * autoReplace template with those captured values must reproduce both lines verbatim.
 * A missing annotation, a tag@digest or floating reference, or a template that would
 * rewrite the pin to different values is rejected.
 */
function fedoraPinErrors(dockerfile: string, manager: PinManager): string[] {
  const errors: string[] = [];
  const annotations = [...dockerfile.matchAll(/^# renovate: datasource=docker depName=fedora currentValue=(\d+)$/gmu)];
  if (annotations.length !== 1) {
    errors.push(`expected exactly one Fedora Renovate annotation, found ${annotations.length}`);
  }
  const fromLines = [...dockerfile.matchAll(/^FROM fedora[^\n]*$/gmu)];
  if (fromLines.length !== 1) {
    errors.push(`expected exactly one Fedora FROM line, found ${fromLines.length}`);
  } else if (!/^FROM fedora@sha256:[a-f0-9]{64}$/u.test(fromLines[0]?.[0] ?? "")) {
    errors.push("Fedora FROM line must pin an immutable sha256 digest without a tag");
  }
  if (/^FROM [^\n]+:[^\s]+@sha256:/mu.test(dockerfile)) {
    errors.push("Fedora FROM line must not use tag@digest syntax");
  }

  const pattern = manager.matchStrings?.[0];
  if (!pattern) {
    errors.push("missing Fedora Renovate manager matchString");
    return errors;
  }
  const groups = new RegExp(pattern, "u").exec(dockerfile)?.groups;
  if (!groups?.currentValue || !groups.currentDigest) {
    errors.push("Fedora Renovate manager does not match the Dockerfile pin");
    return errors;
  }
  if (!/^\d+$/u.test(groups.currentValue)) {
    errors.push(`Fedora manager currentValue ${groups.currentValue} is not an exact release`);
  }
  if (!/^sha256:[a-f0-9]{64}$/u.test(groups.currentDigest)) {
    errors.push(`Fedora manager currentDigest ${groups.currentDigest} is not an immutable sha256 digest`);
  }
  const annotation = annotations[0];
  const fromLine = fromLines[0]?.[0];
  if (annotation && groups.currentValue !== annotation[1]) {
    errors.push("Fedora annotation currentValue does not match the manager currentValue");
  }
  if (fromLine && groups.currentDigest !== fromLine.replace(/^FROM fedora@/u, "")) {
    errors.push("Fedora FROM digest does not match the manager currentDigest");
  }
  const template = manager.autoReplaceStringTemplate;
  if (!template) {
    errors.push("missing Fedora autoReplaceStringTemplate");
  } else if (annotation && fromLine && fromLines.length === 1) {
    const rendered = template
      .replaceAll("{{{newValue}}}", groups.currentValue)
      .replaceAll("{{{newDigest}}}", groups.currentDigest);
    if (rendered !== `${annotation[0]}\n${fromLine}`) {
      errors.push("Fedora autoReplaceStringTemplate does not reproduce the pinned annotation and FROM lines");
    }
  }
  return errors;
}

/**
 * Structural consistency of the self-hosted Renovate validator pin with its Renovate
 * custom manager, independent of the pinned version/digest values: exactly one
 * `renovate/renovate:<tag>@<digest>` reference, an exact release tag (never floating),
 * an immutable sha256 digest, and manager captures identical to that reference.
 */
function renovateValidatorPinErrors(validator: string, manager: PinManager): string[] {
  const errors: string[] = [];
  const references = [...validator.matchAll(/renovate\/renovate:([^\s"']+)/gu)].map((match) => match[1] ?? "");
  if (references.length !== 1) {
    errors.push(`expected exactly one Renovate validator image reference, found ${references.length}`);
  }
  if (new Set(references).size > 1) {
    errors.push("multiple divergent Renovate validator image references");
  }
  const reference = references[0] ?? "";
  const parts = reference.split("@");
  const [tag, digest] = parts;
  if (parts.length !== 2) {
    errors.push("Renovate validator reference must be exactly <tag>@<digest> with one @ separator");
  }
  if (!tag || !/^\d+\.\d+\.\d+$/u.test(tag)) {
    errors.push("Renovate validator must use an exact release tag, not a floating or partial tag");
  }
  if (!digest || !/^sha256:[a-f0-9]{64}$/u.test(digest)) {
    errors.push("Renovate validator must pin an immutable sha256 digest");
  }

  const pattern = manager.matchStrings?.[0];
  if (!pattern) {
    errors.push("missing Renovate validator manager matchString");
    return errors;
  }
  const groups = new RegExp(pattern, "u").exec(validator)?.groups;
  if (!groups?.currentValue || !groups.currentDigest) {
    errors.push("Renovate validator manager does not match the validator image pin");
    return errors;
  }
  if (tag && groups.currentValue !== tag) {
    errors.push("Renovate validator manager currentValue does not match the validator image tag");
  }
  if (digest && groups.currentDigest !== digest) {
    errors.push("Renovate validator manager currentDigest does not match the validator image digest");
  }
  return errors;
}

/** The lowest release a resolution can land on: '>=9.2.2' and '9.2.2' both floor at 9.2.2. */
function lowestResolved(value: string): string {
  return value.replace(/^[>=~^\s]+/u, "").trim();
}

type RenovateRule = {
  description?: string;
  matchManagers?: string[];
  matchDatasources?: string[];
  matchDepTypes?: string[];
  matchDepNames?: string[];
  matchUpdateTypes?: string[];
  matchFileNames?: string[];
  matchPackageNames?: string[];
  matchPackagePatterns?: string[];
  groupName?: string;
  addLabels?: string[];
  automerge?: boolean;
  dependencyDashboardApproval?: boolean;
  enabled?: boolean;
  minimumReleaseAge?: string | false;
  prPriority?: number;
};

describe("dependency and security automation configuration", () => {
  it("verifies NOTICE compliance without mutating the CI checkout", async () => {
    const workflow = await repositoryFile(".github/workflows/ci.yml");
    const packageJson = JSON.parse(await repositoryFile("package.json")) as {
      scripts?: Record<string, string>;
    };

    expect(packageJson.scripts?.security).toContain("notice:check");
    expect(workflow).not.toContain("- run: pnpm run notice\n");
    expect(workflow).toContain("- run: pnpm run security");
    expect(workflow).toContain(
      "- name: Assert compliance checks did not mutate the checkout\n        run: git diff --exit-code",
    );
  });
  it("executes each protected CI job and gates all expensive steps on verified risk routing", async () => {
    const ci = yaml.load(await repositoryFile(".github/workflows/ci.yml")) as {
      jobs: Record<
        string,
        {
          name: string;
          if?: string;
          steps: Array<{ name?: string; uses?: string; if?: string; env?: Record<string, string>; run?: string }>;
        }
      >;
    };
    const jobs = [
      ["typecheck", "needs_typecheck"],
      ["test-unit", "needs_unit"],
      ["build", "needs_build"],
      ["verify-dist", "needs_dist"],
      ["coverage-gate", "needs_coverage"],
    ] as const;
    for (const [id, flag] of jobs) {
      const job = ci.jobs[id];
      if (!job) throw new Error(`Missing required CI job ${id}`);
      const [checkout, route, ...expensiveSteps] = job.steps;
      if (!checkout || !route) throw new Error(`Missing required CI routing/checkout steps in ${id}`);
      expect(job.name).toBe(`ci / ${id}`);
      expect(job.if).toBe("$" + "{{ !cancelled() }}");
      expect(checkout.uses).toBe("actions/checkout@9c091bb21b7c1c1d1991bb908d89e4e9dddfe3e0");
      expect(checkout.if).toBeUndefined();
      expect(route).toMatchObject({
        name: "Verify required CI route",
        run: "node scripts/required-ci-route.mjs",
      });
      expect(route.env?.CLASSIFIER_RESULT).toBe("$" + "{{ needs.risk-profile.result }}");
      expect(route.env?.NEEDS_WORK).toBe(`\${{ needs.risk-profile.outputs.${flag} }}`);
      for (const step of expensiveSteps) {
        expect(step.if, `${id}: ${step.name ?? "unnamed"} must respect risk classification`).toContain(
          `needs.risk-profile.outputs.${flag} == 'true'`,
        );
      }
    }
    expect(ci.jobs["verify-dist"]?.steps[1]?.env?.BUILD_RESULT).toBe("$" + "{{ needs.build.result }}");
  });
  it("emits one stable aggregate security gate for every pull request", async () => {
    const workflow = await repositoryFile(".github/workflows/security.yml");
    const ruleset = JSON.parse(await repositoryFile(".github/rulesets/main.json")) as {
      rules: Array<{
        type: string;
        parameters?: { required_status_checks?: Array<{ context: string }> };
      }>;
    };
    const required =
      ruleset.rules
        .find((rule) => rule.type === "required_status_checks")
        ?.parameters?.required_status_checks?.map(({ context }) => context) ?? [];

    expect(workflow).toContain("name: security / gate");
    expect(workflow).toContain("node scripts/security-gate.mjs");
    // A successful CodeQL analysis can still create failing native PR alert checks.
    // Fail closed through the existing required aggregate gate; no new check name.
    expect(workflow).toMatch(
      /codeql:[\s\S]*checks: read[\s\S]*name: Verify native CodeQL pull request alert decision/u,
    );
    expect(workflow).toContain("run: node scripts/verify-native-codeql.mjs");
    expect(workflow).toContain("CODEQL_PR_HEAD_SHA: $" + "{{ github.event.pull_request.head.sha }}");
    expect(workflow).toContain("if: github.event_name == 'pull_request'");

    expect(workflow).toContain("pnpm install --frozen-lockfile --ignore-scripts");
    expect(workflow).not.toContain("pnpm install --frozen-lockfile\n");
    expect(workflow).toContain("if: always()");
    expect(workflow).toContain("name: security / osv pull request");
    expect(workflow).toContain(
      "upload-sarif: $" + "{{ github.event.pull_request.head.repo.full_name == github.repository }}",
    );
    expect(workflow).toMatch(/osv-pull-request:[\s\S]*security-events: write/u);
    expect(workflow).toContain("github.event.pull_request.head.repo.full_name == github.repository");
    expect(workflow).not.toMatch(/pull_request:\n\s+paths-ignore:/u);
    expect(required).toContain("security / gate");
    expect(required).not.toContain("security / osv pull request / osv-scan");
    expect(required).not.toContain("ci / security");
    expect(required).not.toContain("dependency-review");
  });

  it("bounds Actions evidence while durable binaries stay in GitHub Releases", async () => {
    const binary = await repositoryFile(".github/workflows/binary-build.yml");
    const binaryPublisher = await repositoryFile("scripts/publish-binary-release-assets.mjs");
    const ci = await repositoryFile(".github/workflows/ci.yml");
    const benchmark = await repositoryFile(".github/workflows/benchmark.yml");
    const container = await repositoryFile(".github/workflows/container-build.yml");
    const mutation = await repositoryFile(".github/workflows/mutation-nightly.yml");
    const publishNpm = await repositoryFile(".github/workflows/publish-npm.yml");
    const security = await repositoryFile(".github/workflows/security.yml");
    const selfValidation = await repositoryFile(".github/workflows/self-validation.yml");

    expect(binary.match(/retention-days: 1/gu) ?? []).toHaveLength(2);
    expect(binary).toContain("name: Checkout current release publisher");
    expect(binary).toContain("path: .release-publisher");
    expect(binary).toContain("node .release-publisher/scripts/publish-binary-release-assets.mjs");
    expect(binaryPublisher).toMatch(/"release",\s*"upload"/u);
    expect(binaryPublisher).toMatch(/"release",\s*"create"/u);
    expect(binaryPublisher).toContain('"--clobber"');
    expect(ci).toContain("Upload bounded coverage evidence");
    expect(ci).toContain(
      "needs.risk-profile.outputs.needs_coverage == 'true' && (failure() || (github.event_name == 'push' && github.ref == 'refs/heads/main'))",
    );
    expect(ci.match(/retention-days: 7/gu) ?? []).toHaveLength(4);
    expect(benchmark).toContain("retention-days: 7");
    expect(container).toMatch(
      /name: boardreadyops-full-cyclonedx\n\s+path: boardreadyops-full\.cyclonedx\.json\n\s+retention-days: 30/u,
    );
    expect(mutation).toContain("retention-days: 7");
    expect(publishNpm).toMatch(/name: sbom\n\s+path: sbom\.cyclonedx\.json\n\s+retention-days: 7/u);
    expect(security.match(/retention-days: 7/gu) ?? []).toHaveLength(2);
    expect(selfValidation).toContain("retention-days: 7");
    expect(selfValidation).not.toContain("retention-days: 30");
  });

  it("keeps Renovate project-scoped, scheduled, and supply-chain hardened", async () => {
    const renovate = JSON.parse(await repositoryFile("renovate.json")) as Record<string, unknown>;
    const packageJson = JSON.parse(await repositoryFile("package.json")) as {
      scripts?: Record<string, string>;
    };
    const webPackageJson = JSON.parse(await repositoryFile("apps/web/package.json")) as {
      dependencies?: Record<string, string>;
    };
    const renovateWorkflow = yaml.load(await repositoryFile(".github/workflows/renovate.yml")) as {
      jobs?: { renovate?: { env?: Record<string, string> }; validate?: object };
    };

    expect(webPackageJson.dependencies?.["@octokit/auth-app"]).toBe("8.2.0");
    expect(webPackageJson.dependencies?.["@octokit/auth-app"]).not.toBe("latest");
    expect(renovate.extends).toEqual(
      expect.arrayContaining([
        "config:best-practices",
        ":dependencyDashboard",
        ":semanticCommits",
        "security:openssf-scorecard",
        "group:allNonMajor",
      ]),
    );
    expect(renovate.extends).not.toEqual(expect.arrayContaining([":separatePatchReleases"]));
    expect(renovate.extends).not.toEqual(expect.arrayContaining(["github>oaslananka/.github:renovate-config"]));
    expect(renovate.timezone).toBe("Europe/Istanbul");
    expect(renovate.prHourlyLimit).toBe(2);
    expect(renovate.prConcurrentLimit).toBe(3);
    expect(renovate.branchConcurrentLimit).toBeUndefined();
    expect(renovate.minimumReleaseAge).toBe("7 days");
    expect(renovate.internalChecksFilter).toBe("strict");
    expect(renovate.pinDigests).toBe(true);
    expect(renovate.prCreation).toBeUndefined();
    expect(renovate.enabledManagers).toEqual(
      expect.arrayContaining(["npm", "github-actions", "dockerfile", "docker-compose", "custom.regex"]),
    );
    expect(renovate.schedule).toEqual(["* 3-6 * * 1"]);
    expect(renovate.automerge).toBe(true);
    expect(renovate.platformAutomerge).toBe(true);
    // renovate-generated pushes NOTICE/dist with GH_AUTH_TOKEN; Renovate must keep rebasing that branch.
    expect(renovate.gitIgnoredAuthors).toEqual(["oaslananka@users.noreply.github.com"]);
    expect(renovate.postUpdateOptions).toContain("pnpmDedupe");
    // Bulk lockfile refreshes skip per-transitive minimumReleaseAge and generated
    // a native-CodeQL-blocked Action bundle (#1039). Keep targeted updates active.
    expect(renovate.lockFileMaintenance).toEqual({ enabled: false });
    expect(renovate.vulnerabilityAlerts).toMatchObject({
      enabled: true,
      dependencyDashboardApproval: false,
      minimumReleaseAge: null,
      schedule: [],
      prCreation: "immediate",
      vulnerabilityFixStrategy: "lowest",
    });
    expect(renovate.osvVulnerabilityAlerts).toBe(true);
    expect(renovate.customManagers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          customType: "regex",
          managerFilePatterns: ["/^scripts\\/validate-renovate-config\\.mjs$/"],
          depNameTemplate: "renovate/renovate",
          datasourceTemplate: "docker",
        }),
      ]),
    );
    const validatorManager = (
      renovate.customManagers as Array<{
        description?: string;
        matchStrings?: string[];
      }>
    ).find(({ description }) => description === "Track the immutable self-hosted Renovate validator image.");
    const validatorImage = await repositoryFile("scripts/validate-renovate-config.mjs");
    const validatorMatch = new RegExp(validatorManager?.matchStrings?.[0] ?? "(?!)", "u").exec(validatorImage);
    // Version/digest come from the validator script itself: a Renovate bump updates that
    // one pinned reference, and this checks the manager captures exactly those values.
    expect(renovateValidatorPinErrors(validatorImage, validatorManager ?? {})).toEqual([]);
    expect(validatorMatch?.groups?.currentValue).toMatch(/^\d+\.\d+\.\d+$/u);
    expect(validatorMatch?.groups?.currentDigest).toMatch(/^sha256:[a-f0-9]{64}$/u);
    const fedoraManager = (
      renovate.customManagers as Array<{
        description?: string;
        managerFilePatterns?: string[];
        matchStrings?: string[];
        autoReplaceStringTemplate?: string;
      }>
    ).find(
      ({ description }) =>
        description ===
        "Track the Fedora container action image by version and immutable digest without tag@digest syntax.",
    );
    expect(fedoraManager?.managerFilePatterns).toEqual(["/^apps\\/container\\/Dockerfile$/"]);
    const actionDockerfilePin = await repositoryFile("apps/container/Dockerfile");
    const fedoraMatch = new RegExp(fedoraManager?.matchStrings?.[0] ?? "(?!)", "u").exec(actionDockerfilePin);
    // Version/digest come from the Dockerfile itself: a Renovate bump updates that one
    // pinned pair, and this checks the manager captures and reproduces exactly it.
    expect(fedoraPinErrors(actionDockerfilePin, fedoraManager ?? {})).toEqual([]);
    expect(fedoraMatch?.groups?.currentValue).toMatch(/^\d+$/u);
    expect(fedoraMatch?.groups?.currentDigest).toMatch(/^sha256:[a-f0-9]{64}$/u);
    expect(fedoraManager?.autoReplaceStringTemplate).toBe(
      "# renovate: datasource=docker depName=fedora currentValue={{{newValue}}}\nFROM fedora@{{{newDigest}}}",
    );
    expect(
      (
        fedoraManager?.autoReplaceStringTemplate
          ?.replaceAll("{{{newValue}}}", fedoraMatch?.groups?.currentValue ?? "")
          .replaceAll("{{{newDigest}}}", fedoraMatch?.groups?.currentDigest ?? "") ?? ""
      ).split("\n"),
    ).toEqual([
      `# renovate: datasource=docker depName=fedora currentValue=${fedoraMatch?.groups?.currentValue ?? ""}`,
      `FROM fedora@${fedoraMatch?.groups?.currentDigest ?? ""}`,
    ]);
    expect(packageJson.scripts?.["deps:install-renovate"]).toBeUndefined();
    expect(packageJson.scripts?.["renovate:post-upgrade"]).toBe("node scripts/renovate-post-upgrade.mjs");
    expect(renovateWorkflow.jobs?.validate).toBeDefined();
    expect(renovateWorkflow.jobs?.renovate).toBeUndefined();
    expect(renovate.postUpgradeTasks).toBeUndefined();
    expect(renovate.ignorePaths).toEqual(
      expect.arrayContaining(["**/.next/**", "**/dist/**", "**/coverage/**", "tests/fixtures/**"]),
    );

    const rules = (renovate.packageRules ?? []) as RenovateRule[];
    const byDescription = (description: string) => rules.find((rule) => rule.description === description);
    expect(byDescription("Require dashboard approval for every major replacement of a transitive override.")).toEqual({
      description: "Require dashboard approval for every major replacement of a transitive override.",
      matchManagers: ["npm"],
      matchDepTypes: ["pnpm-workspace.overrides"],
      matchFileNames: ["/^pnpm-workspace\\.yaml$/"],
      matchUpdateTypes: ["major"],
      minimumReleaseAge: "14 days",
      dependencyDashboardApproval: true,
    });
    expect(byDescription("Review Puppeteer major changes together with the audited Pa11y browser stack.")).toEqual({
      description: "Review Puppeteer major changes together with the audited Pa11y browser stack.",
      matchManagers: ["npm"],
      matchDepTypes: ["devDependencies"],
      matchFileNames: ["/^package\\.json$/"],
      matchDepNames: ["puppeteer"],
      matchUpdateTypes: ["major"],
      minimumReleaseAge: "14 days",
      dependencyDashboardApproval: true,
    });
    expect(
      byDescription("Prevent duplicate native Dockerfile updates for the digest-only Fedora container action image."),
    ).toMatchObject({
      matchManagers: ["dockerfile"],
      matchFileNames: ["apps/container/Dockerfile"],
      enabled: false,
    });
    expect(
      byDescription("Label the Fedora container action image custom digest updates as supply-chain changes."),
    ).toMatchObject({
      matchManagers: ["custom.regex"],
      matchFileNames: ["apps/container/Dockerfile"],
      addLabels: ["supply-chain"],
    });

    expect(
      byDescription(
        "Enforce the seven-day quarantine for npm even though config:best-practices includes a shorter npm minimum age.",
      ),
    ).toMatchObject({
      matchDatasources: ["npm"],
      minimumReleaseAge: "7 days",
    });
    expect(
      byDescription(
        "Batch major upgrades once a month after a 14-day quarantine; they auto-merge only when every required check passes.",
      ),
    ).toMatchObject({
      matchUpdateTypes: ["major"],
      schedule: ["* 3-6 1 * *"],
      minimumReleaseAge: "14 days",
      prPriority: -5,
      addLabels: ["breaking-change"],
    });
    expect(byDescription("Leave Node.js and pnpm major upgrades to the reviewed toolchain.json policy.")).toMatchObject(
      {
        matchPackageNames: ["node", "@types/node", "pnpm"],
        matchUpdateTypes: ["major"],
        enabled: false,
      },
    );
    expect(byDescription("Group self-hosted Renovate validator image updates.")).toMatchObject({
      matchPackageNames: ["ghcr.io/renovatebot/renovate", "renovate/renovate"],
      groupName: "self-hosted Renovate",
      addLabels: ["supply-chain"],
    });
    for (const rule of rules) {
      expect(rule.automerge, rule.description).not.toBe(false);
      const reviewedMajorRule =
        rule === byDescription("Require dashboard approval for every major replacement of a transitive override.") ||
        rule === byDescription("Review Puppeteer major changes together with the audited Pa11y browser stack.");
      expect(rule.dependencyDashboardApproval, rule.description).toBe(reviewedMajorRule ? true : undefined);
      expect(rule.addLabels ?? [], rule.description).not.toContain("manual-review");
    }
  });

  it("gives Renovate enough Node heap to finish pnpm lockfile updates", async () => {
    const renovate = JSON.parse(await repositoryFile("renovate.json")) as {
      toolSettings?: { nodeMaxMemory?: number };
    };

    // Hosted jobs ran out of memory near Node's default limit and left update
    // branches with a manifest change but a stale lockfile. The value also has
    // to leave room for Renovate itself inside the 3 GB Community job.
    expect(renovate.toolSettings).toEqual({ nodeMaxMemory: 2048 });
  });

  it("validates Renovate with an immutable network-isolated container", async () => {
    const packageJson = JSON.parse(await repositoryFile("package.json")) as {
      scripts?: Record<string, string>;
    };
    const validator = await repositoryFile("scripts/validate-renovate-config.mjs").catch(() => "");
    const workflow = await repositoryFile(".github/workflows/renovate.yml");

    expect(workflow.match(/- scripts\/validate-renovate-config\.mjs/gu) ?? []).toHaveLength(2);
    expect(packageJson.scripts?.["renovate:validate"]).toBe("node scripts/validate-renovate-config.mjs");
    expect(packageJson.scripts?.["renovate:validate"]).not.toContain("dlx");
    // Exactly one immutable tag@digest reference; its values are whatever the validator
    // script pins (checked against the Renovate manager in the test above), never a
    // floating tag and never a digest-less reference.
    const validatorManager = (
      JSON.parse(await repositoryFile("renovate.json")) as {
        customManagers?: Array<{ description?: string; matchStrings?: string[] }>;
      }
    ).customManagers?.find(
      ({ description }) => description === "Track the immutable self-hosted Renovate validator image.",
    );
    expect(renovateValidatorPinErrors(validator, validatorManager ?? {})).toEqual([]);
    expect(validator).toContain('"--network=none"');
    expect(validator).toContain("readonly");
    expect(validator).toContain('"--entrypoint"');
    expect(validator).toContain('"renovate-config-validator"');
    expect(validator).toContain('spawn("/usr/bin/docker"');
  });

  it("accepts updated Fedora and Renovate validator pins but rejects mismatched or weak ones", async () => {
    const renovate = JSON.parse(await repositoryFile("renovate.json")) as {
      customManagers?: Array<{ description?: string; matchStrings?: string[]; autoReplaceStringTemplate?: string }>;
    };
    const managers = renovate.customManagers ?? [];
    const fedoraManager = managers.find(
      ({ description }) =>
        description ===
        "Track the Fedora container action image by version and immutable digest without tag@digest syntax.",
    );
    const validatorManager = managers.find(
      ({ description }) => description === "Track the immutable self-hosted Renovate validator image.",
    );
    expect(fedoraManager).toBeDefined();
    expect(validatorManager).toBeDefined();

    const fedoraDigest = `sha256:${"a".repeat(64)}`;
    const validFedora = `# renovate: datasource=docker depName=fedora currentValue=99\nFROM fedora@${fedoraDigest}\n`;
    const validValidator = `const RENOVATE_VALIDATOR_IMAGE =\n  "renovate/renovate:99.0.0@sha256:${"b".repeat(64)}";\n`;

    // A newer pinned release+digest pair is a valid update, not a failure.
    expect(fedoraPinErrors(validFedora, fedoraManager ?? {})).toEqual([]);
    expect(renovateValidatorPinErrors(validValidator, validatorManager ?? {})).toEqual([]);

    // Fedora: missing annotation, tag@digest, floating/partial digest, and a template
    // that would rewrite the pin to a mismatched tag@digest form are all rejected.
    expect(fedoraPinErrors(validFedora.replace(/^# renovate:[^\n]*\n/mu, ""), fedoraManager ?? {})).not.toEqual([]);
    expect(fedoraPinErrors(validFedora.replace("fedora@", "fedora:99@"), fedoraManager ?? {})).not.toEqual([]);
    expect(fedoraPinErrors(validFedora.replace(`@${fedoraDigest}`, ":99"), fedoraManager ?? {})).not.toEqual([]);
    expect(
      fedoraPinErrors(validFedora.replace(fedoraDigest, `sha256:${"a".repeat(63)}`), fedoraManager ?? {}),
    ).not.toEqual([]);
    expect(
      fedoraPinErrors(validFedora, {
        ...fedoraManager,
        autoReplaceStringTemplate:
          "# renovate: datasource=docker depName=fedora currentValue={{{newValue}}}\nFROM fedora:{{{newValue}}}@{{{newDigest}}}",
      }),
    ).not.toEqual([]);

    // Renovate validator: floating tag, missing/short digest, a malformed extra segment
    // after the digest, divergent duplicate references, and a manager that captures a
    // different tag/digest are all rejected.
    expect(renovateValidatorPinErrors(validValidator.replace("99.0.0", "latest"), validatorManager ?? {})).not.toEqual(
      [],
    );
    expect(renovateValidatorPinErrors(validValidator.replace("99.0.0", "99"), validatorManager ?? {})).not.toEqual([]);
    expect(
      renovateValidatorPinErrors(validValidator.replace(`@sha256:${"b".repeat(64)}`, ""), validatorManager ?? {}),
    ).not.toEqual([]);
    expect(
      renovateValidatorPinErrors(
        validValidator.replace(`sha256:${"b".repeat(64)}`, `sha256:${"b".repeat(63)}`),
        validatorManager ?? {},
      ),
    ).not.toEqual([]);
    expect(
      renovateValidatorPinErrors(
        validValidator.replace(`@sha256:${"b".repeat(64)}"`, `@sha256:${"b".repeat(64)}@extra"`),
        validatorManager ?? {},
      ),
    ).not.toEqual([]);
    expect(
      renovateValidatorPinErrors(
        `${validValidator}const OTHER = "renovate/renovate:98.0.0@sha256:${"c".repeat(64)}";\n`,
        validatorManager ?? {},
      ),
    ).not.toEqual([]);
    expect(
      renovateValidatorPinErrors(validValidator, {
        matchStrings: ['renovate/renovate:(?<currentValue>[^@"\\s]+)@(?<currentDigest>sha256:[a-f0-9]{63})'],
      }),
    ).not.toEqual([]);
  });

  it("enforces package-manager release quarantine and dependency trust policies", async () => {
    const npmrc = await repositoryFile(".npmrc");
    const workspace = yaml.load(await repositoryFile("pnpm-workspace.yaml")) as {
      minimumReleaseAge?: number;
      trustPolicy?: string;
      blockExoticSubdeps?: boolean;
      minimumReleaseAgeExclude?: string[];
      trustPolicyExclude?: string[];
      overrides?: Record<string, string>;
    };
    const renovate = JSON.parse(await repositoryFile("renovate.json")) as {
      packageRules?: RenovateRule[];
      vulnerabilityAlerts?: {
        enabled?: boolean;
        labels?: string[];
        minimumReleaseAge?: string | null;
        schedule?: string[];
        prCreation?: string;
        automerge?: boolean;
        vulnerabilityFixStrategy?: string;
      };
    };

    expect(npmrc).toMatch(/^min-release-age=7$/mu);
    expect(workspace.minimumReleaseAge).toBe(10_080);
    expect(workspace.trustPolicy).toBe("no-downgrade");
    expect(workspace.blockExoticSubdeps).toBe(true);
    expect(workspace.minimumReleaseAgeExclude).not.toEqual(
      expect.arrayContaining([
        "@hono/node-server@2.0.10",
        "brace-expansion@5.0.8",
        "fast-uri@3.1.4",
        "hono@4.12.27",
        "ip-address@10.2.0",
        "postcss@8.5.18",
        "undici@8.5.0",
      ]),
    );
    expect(workspace.trustPolicyExclude).toEqual(["@yarnpkg/libzip@3.2.2", "semver@6.3.1"]);

    const overrides = workspace.overrides ?? {};

    // Which packages are protected, named rather than versioned. Dropping a protection still
    // fails here; raising one does not.
    expect([...new Set(Object.keys(overrides).map(overridePackage))].sort()).toEqual([
      "@babel/core",
      "@hono/node-server",
      "@modelcontextprotocol/sdk",
      "@octokit/plugin-paginate-rest",
      "@octokit/request",
      "@octokit/request-error",
      "body-parser",
      "brace-expansion",
      "browserslist",
      "cross-spawn",
      "deepmerge-ts",
      "diff",
      "effect",
      "es-toolkit",
      "esbuild",
      "fast-uri",
      "fast-xml-parser",
      "glob",
      "hono",
      "ip-address",
      "js-yaml",
      "json-with-bigint",
      "linkify-it",
      "markdown-it",
      "minimatch",
      "mysql2",
      "nanoid",
      "next",
      "postcss",
      "proxy-addr",
      "puppeteer",
      "qs",
      "readdir-glob",
      "semver",
      "sharp",
      "smol-toml",
      "source-map-js",
      "terser",
      "undici",
      "valibot",
      "vite",
      "ws",
      "zod",
    ]);

    // The guarantee the exact-version pins used to stand in for: no override may resolve below
    // the release its own key declares safe. This holds through any bump and fails the moment a
    // protection is weakened -- which is what the pins were really protecting, at the cost of
    // needing a human edit for every raise. Renovate cannot make that edit, and it force-pushes
    // its branches, so it could not live on the branch that needed it either.
    const weakened = Object.entries(overrides).flatMap(([key, value]) => {
      const safe = firstSafeRelease(key);
      if (!safe) return [];
      const comparison = compareVersions(lowestResolved(String(value)), safe.version);
      const holds = safe.inclusive ? comparison >= 0 : comparison > 0;
      return holds ? [] : [`${key} resolves to ${value}, below the ${safe.version} it calls safe`];
    });

    expect(weakened).toEqual([]);

    // And nothing may be waved past the release quarantine that the overrides call vulnerable.
    const safeReleases = new Map(
      Object.entries(overrides).flatMap(([key]) => {
        const safe = firstSafeRelease(key);
        return safe ? [[overridePackage(key), safe] as const] : [];
      }),
    );
    const unsafeAdmissions = (workspace.minimumReleaseAgeExclude ?? []).flatMap((entry) => {
      const name = overridePackage(entry);
      const safe = safeReleases.get(name);
      if (!safe) return [];
      return entry
        .slice(name.length + 1)
        .split("||")
        .map((part) => part.trim())
        .filter((version) => {
          const comparison = compareVersions(version, safe.version);
          return !(safe.inclusive ? comparison >= 0 : comparison > 0);
        })
        .map((version) => `${name}@${version} is admitted below the ${safe.version} it calls safe`);
    });

    expect(unsafeAdmissions).toEqual([]);
    expect(workspace.minimumReleaseAgeExclude?.length).toBeGreaterThan(0);
    expect(workspace.overrides).not.toHaveProperty("@hono/node-server");
    expect(workspace.overrides).not.toHaveProperty("postcss");
    expect(workspace.overrides).not.toHaveProperty("undici@<6.23.0");
    expect(workspace.overrides).not.toHaveProperty("undici@<6.24.0");
    expect(workspace.overrides).not.toHaveProperty("brace-expansion@>=2 <2.1.2");
    expect(renovate.vulnerabilityAlerts).toMatchObject({
      enabled: true,
      minimumReleaseAge: null,
      schedule: [],
      prCreation: "immediate",
      automerge: true,
      vulnerabilityFixStrategy: "lowest",
    });
    expect(renovate.vulnerabilityAlerts?.labels).toEqual(["security", "dependencies"]);
    expect(renovate.packageRules).not.toHaveLength(0);
    const packageSelectorRules = (renovate.packageRules ?? []).filter(
      (rule) => rule.enabled !== false && (rule.matchDepTypes || rule.matchPackageNames || rule.matchPackagePatterns),
    );
    expect(packageSelectorRules).not.toHaveLength(0);
    for (const rule of packageSelectorRules) {
      // The two exact dashboard-only major rules repeat the existing global
      // 14-day major quarantine; neither may reduce it with a selector override.
      if (rule.dependencyDashboardApproval === true) {
        expect(rule.matchUpdateTypes).toEqual(["major"]);
        expect(rule.minimumReleaseAge).toBe("14 days");
      } else {
        expect(rule.minimumReleaseAge).toBe("7 days");
      }
    }
  });

  it("runs the cloud image as non-root and documents the GitHub action exception", async () => {
    const webDockerfile = await repositoryFile("apps/web/Dockerfile");
    const actionDockerfile = await repositoryFile("apps/container/Dockerfile");

    expect(webDockerfile).toContain("USER node");
    expect(webDockerfile).toContain("COPY --chown=node:node --from=build");
    expect(webDockerfile).toContain("COPY apps/web/docker-entrypoint.sh /usr/local/bin/boardreadyops-entrypoint");
    expect(webDockerfile).not.toContain(
      "COPY --chown=node:node apps/web/docker-entrypoint.sh /usr/local/bin/boardreadyops-entrypoint",
    );
    expect(actionDockerfile).not.toContain("\nUSER ");
    expect(actionDockerfile).toContain(
      "# nosemgrep: dockerfile.security.missing-user-entrypoint.missing-user-entrypoint",
    );
    expect(actionDockerfile).toContain("GitHub Docker actions require the default root user");
  });

  it("uses only the Mend-hosted Renovate App as a dependency update writer", async () => {
    const validation = await repositoryFile(".github/workflows/renovate.yml");
    const generator = await repositoryFile(".github/workflows/renovate-generated.yml");
    expect(validation).toContain("pnpm run renovate:validate");
    expect(validation).not.toContain("renovatebot/github-action@");
    expect(validation).not.toContain("workflow_dispatch:");
    expect(validation).not.toContain("schedule:");
    expect(validation).not.toContain("GH_AUTH_TOKEN");
    expect(validation).not.toContain("pull_request_target");
    expect(generator).toContain("github.event.pull_request.user.login == 'renovate[bot]'");
    expect(generator).toContain("persist-credentials: false");
    expect(generator).toContain("corepack pnpm run renovate:post-upgrade");
    expect(generator).toContain("contents: read");
    expect(generator).not.toContain("workflow_dispatch:");
    expect(generator).toContain("needs: generate");
    expect(generator).toContain("scripts/renovate-generated-artifacts.mjs authorize");
    expect(generator).toContain("scripts/renovate-generated-artifacts.mjs apply");
    expect(generator).toContain("secrets.GH_AUTH_TOKEN");
    expect(generator).toContain("force-with-lease");
    expect(generator).not.toContain("pull_request_target");
    expect(generator).not.toContain("workflow_run:");
    expect(generator).not.toContain("contents: write");
  });

  it("runs pinned Semgrep rules in the actual Husky pre-commit chain and CI", async () => {
    const preCommit = await repositoryFile(".pre-commit-config.yaml");
    const huskyPreCommit = await repositoryFile(".husky/pre-commit");
    const rules = await repositoryFile(".semgrep.yml");
    const securityWorkflow = await repositoryFile(".github/workflows/security.yml");

    expect(preCommit).toContain("repo: https://github.com/semgrep/semgrep");
    expect(preCommit).toContain("rev: v1.170.0");
    expect(preCommit).toContain("entry: semgrep scan");
    expect(preCommit).toContain("--config=.semgrep.yml");
    expect(huskyPreCommit).toContain("pre-commit run --hook-stage pre-commit");
    expect(rules).toContain("id: boardreadyops-no-node-shell-exec");
    expect(rules).toContain("tests/**");
    expect(securityWorkflow).toContain("semgrep==1.170.0");
    expect(securityWorkflow).toContain("--config .semgrep.yml");
    expect(securityWorkflow).toContain("--config p/github-actions");
    expect(securityWorkflow).toContain("semgrep.sarif");
  });

  it("pins actionlint and zizmor consistently in local hooks and CI", async () => {
    const preCommit = await repositoryFile(".pre-commit-config.yaml");
    const ciWorkflow = await repositoryFile(".github/workflows/ci.yml");
    const securityDocs = await repositoryFile("docs/security-automation.md");

    expect(preCommit).toContain("repo: https://github.com/rhysd/actionlint");
    expect(preCommit).toContain("rev: v1.7.12");
    expect(preCommit).toContain("id: actionlint");
    expect(preCommit).toContain("repo: https://github.com/zizmorcore/zizmor-pre-commit");
    expect(preCommit).toContain("rev: v1.27.0");
    expect(preCommit).toContain("--min-severity=medium");

    expect(ciWorkflow.match(/uvx --no-build --from pre-commit==4\.6\.0/gu) ?? []).toHaveLength(2);
    expect(ciWorkflow).toContain("pre-commit run actionlint --all-files");
    expect(ciWorkflow).toContain("pre-commit run zizmor --all-files");
    expect(ciWorkflow).not.toContain("zizmor==1.25.2");
    expect(securityDocs).toContain("actionlint v1.7.12");
    expect(securityDocs).toContain("zizmor v1.27.0");
    expect(securityDocs).not.toContain("intentionally pre-push");
  });

  it("recognizes only the exact GA Ubuntu 26.04 label pending actionlint support", async () => {
    const config = yaml.load(await repositoryFile(".github/actionlint.yaml"));
    expect(config).toEqual({
      "self-hosted-runner": { labels: ["ubuntu-26.04"] },
      paths: {
        ".github/workflows/synthetic-target-repository-canary.yml": {
          ignore: ["workflow_repository", "workflow_sha"],
        },
      },
    });
  });

  it("uses OSV-Scanner as the tokenless dependency vulnerability gate", async () => {
    const packageJson = JSON.parse(await repositoryFile("package.json")) as {
      devDependencies?: Record<string, string>;
    };
    const preCommit = await repositoryFile(".pre-commit-config.yaml");
    const huskyPrePush = await repositoryFile(".husky/pre-push");
    const securityWorkflow = await repositoryFile(".github/workflows/security.yml");
    const osvWorkflow = await repositoryFile(".github/workflows/osv.yml");
    const securityDocs = await repositoryFile("docs/security-automation.md");
    const workspace = await repositoryFile("pnpm-workspace.yaml");

    // The direct devDependency is pinned exactly and must remain at or above the latest
    // advisory-safe v5 floor. Transitive v4 consumers stay on their separately patched 4.3.2
    // override until they can move major versions safely.
    const jsYaml = packageJson.devDependencies?.["js-yaml"] ?? "";
    expect(jsYaml).toMatch(/^\d+\.\d+\.\d+$/u);
    expect(compareVersions(jsYaml, "5.4.1")).toBeGreaterThanOrEqual(0);

    expect(workspace).not.toContain("brace-expansion@>=2 <2.1.2: 2.1.2");
    for (const override of [
      "'archiver>readdir-glob':",
      "'brace-expansion@>=5 <5.0.12':",
      "'fast-uri@>=3 <3.1.9':",
      "'ip-address@<10.7.4':",
      "'next@<16.4.5':",
      "'undici@>=8.0.0 <8.11.0':",
      "'qs@>=6.7.0 <6.16.1':",
      "js-yaml@>=4 <4.3.2:",
      "linkify-it@>=5 <5.0.2:",
      "minimatch@>=10.0.0 <11.0.25:",
      "'cross-spawn@>=7.0.0 <7.1.1':",
      "'semver@>=7.0.0 <7.8.6':",
      "vite@^8.0.0:",
      "terser@>=5 <5.51.3:",
      "ws@>=7 <7.5.16:",
      "ws@>=8 <8.23.4:",
    ]) {
      expect(workspace).toContain(override);
    }

    expect(preCommit).toContain("repo: https://github.com/google/osv-scanner");
    expect(preCommit).toContain("rev: v2.5.1");
    expect(preCommit).toContain("id: osv-scanner");
    expect(preCommit).toContain("stages: [manual]");
    expect(huskyPrePush).toContain("pre-commit run --hook-stage pre-push --all-files");

    expect(securityWorkflow).not.toContain("security-events: write\n    env:");
    expect(securityWorkflow).toContain(
      "google/osv-scanner-action/.github/workflows/osv-scanner-reusable-pr.yml@6e4298ebc4db23e847df9b2e2de2939d6f066c67",
    );
    expect(securityWorkflow).toContain(
      "google/osv-scanner-action/.github/workflows/osv-scanner-reusable.yml@6e4298ebc4db23e847df9b2e2de2939d6f066c67",
    );
    expect(securityWorkflow).toContain("github.event_name == 'push' || github.event_name == 'workflow_dispatch'");
    expect(osvWorkflow).not.toContain("pull_request:");
    expect(osvWorkflow).not.toContain("push:");
    expect(osvWorkflow).toContain("schedule:");
    expect(osvWorkflow).toContain("workflow_dispatch:");
    expect(osvWorkflow).toContain("security-events: write");
    expect(osvWorkflow).not.toContain("osv-scanner-reusable-pr.yml");
    expect(osvWorkflow).toContain(
      "google/osv-scanner-action/.github/workflows/osv-scanner-reusable.yml@6e4298ebc4db23e847df9b2e2de2939d6f066c67",
    );
    expect(osvWorkflow).toContain("fail-on-vuln: true");
    expect(osvWorkflow).not.toContain("secrets.");

    expect(securityDocs).toContain("OSV-Scanner v2.5.1");
    expect(securityDocs).toContain("No account, API token, or hosted scan quota is required");
    expect(securityDocs).toContain("does not run on pull requests or pushes");
  });

  it("keeps SonarQube Cloud in Automatic Analysis mode without a competing CI scanner", async () => {
    const sonar = await repositoryFile(".sonarcloud.properties");
    const workflowNames = [
      "benchmark.yml",
      "binary-build.yml",
      "ci.yml",
      "compatibility-drift.yml",
      "container-build.yml",
      "dependency-review.yml",
      "dist-check.yml",
      "docs.yml",
      "mutation-nightly.yml",
      "osv.yml",
      "provenance.yml",
      "publish-npm.yml",
      "readiness-runner.yml",
      "release-please.yml",
      "renovate.yml",
      "security.yml",
      "self-smoke.yml",
      "self-validation.yml",
      "stale.yml",
      "trivy.yml",
    ];
    const workflows = await Promise.all(workflowNames.map((name) => repositoryFile(`.github/workflows/${name}`)));

    expect(sonar).toContain("Automatic Analysis");
    expect(sonar).toContain("Do not add a CI scanner while Automatic Analysis is enabled");
    expect(workflows.join("\n")).not.toContain("SonarSource/sonarqube-scan-action");
  });

  it("does not keep fixed repository owner guards in CI configuration or examples", async () => {
    const workflowDirectory = join(repositoryRoot, ".github/workflows");
    const workflowNames = (await readdir(workflowDirectory)).filter(
      (name) => name.endsWith(".yml") || name.endsWith(".yaml"),
    );
    const candidatePaths = [
      ...workflowNames.map((name) => `.github/workflows/${name}`),
      "tests/unit/scripts/verify-clean-tree.test.ts",
    ];
    const guardedFiles: string[] = [];

    for (const path of candidatePaths) {
      const content = await repositoryFile(path);
      if (content.includes("github.repository_owner ==")) guardedFiles.push(path);
    }

    expect(guardedFiles).toEqual([]);
  });
});
