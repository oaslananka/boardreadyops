import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as yaml from "js-yaml";
import { afterEach, describe, expect, it } from "vitest";

const script = fs.readFileSync(path.resolve("scripts/install-playwright-ci.sh"), "utf8");
const tempRoots: string[] = [];

afterEach(() => {
  for (const dir of tempRoots.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function runInstall(source: string, options: { failure?: boolean; probe?: boolean; launchFailure?: boolean } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bro-playwright-apt-"));
  tempRoots.push(root);
  const fakeSource = path.join(root, "microsoft-prod.list");
  const stubBin = path.join(root, "bin");
  fs.mkdirSync(stubBin);
  fs.writeFileSync(fakeSource, source);
  const fakeScript = path.join(root, "install.sh");
  fs.writeFileSync(
    fakeScript,
    script.replace(
      "source_list=/etc/apt/sources.list.d/microsoft-prod.list",
      `source_list=${JSON.stringify(fakeSource)}`,
    ),
  );
  fs.writeFileSync(path.join(stubBin, "sudo"), '#!/bin/sh\nexec "$@"\n', { mode: 0o755 });
  fs.writeFileSync(
    path.join(stubBin, "corepack"),
    '#!/bin/sh\nprintf "%s\\n" "$*"\nif [ "$EXPECT_MASK" = yes ] && [ -e "$FAKE_SOURCE" ]; then exit 38; fi\nif [ "$FAIL_INSTALL" = yes ]; then exit 27; fi\n',
    { mode: 0o755 },
  );
  fs.writeFileSync(
    path.join(stubBin, "node"),
    '#!/bin/sh\nprintf "node-preflight:%s\\n" "$*"\nif [ "$FAIL_LAUNCH" = yes ]; then exit 39; fi\n',
    { mode: 0o755 },
  );
  const result = spawnSync("bash", [fakeScript, "chromium"], {
    encoding: "utf8",
    timeout: 10_000,
    env: {
      ...process.env,
      RUNNER_OS: "Linux",
      RUNNER_TEMP: root,
      PATH: `${stubBin}:${process.env.PATH ?? ""}`,
      FAKE_SOURCE: fakeSource,
      EXPECT_MASK: source.includes("packages.microsoft.com/ubuntu/24.04/prod") ? "yes" : "no",
      FAIL_INSTALL: options.failure ? "yes" : "no",
      BOARDREADYOPS_CI_PROBE_CHROMIUM: options.probe ? "1" : "0",
      FAIL_LAUNCH: options.launchFailure ? "yes" : "no",
    },
  });
  return { result, restored: fs.readFileSync(fakeSource, "utf8"), source };
}

describe("CI Playwright APT source isolation", () => {
  it("isolates only the unrelated Microsoft source during Chromium setup, then restores it", () => {
    const execution = runInstall("deb https://packages.microsoft.com/ubuntu/24.04/prod noble main\n");
    expect(execution.result.status, execution.result.stderr).toBe(0);
    expect(execution.result.stdout).toContain("pnpm exec playwright install --with-deps chromium");
    expect(execution.restored).toBe(execution.source);
  });

  it("preserves the source list even when browser installation fails", () => {
    const execution = runInstall("deb https://packages.microsoft.com/ubuntu/24.04/prod noble main\n", {
      failure: true,
    });
    expect(execution.result.status).toBe(27);
    expect(execution.restored).toBe(execution.source);
  });

  it("does not alter unrelated apt sources", () => {
    const execution = runInstall("deb https://example.test/ubuntu noble main\n");
    expect(execution.result.status, execution.result.stderr).toBe(0);
    expect(execution.result.stdout).not.toContain("Isolated unrelated Microsoft");
    expect(execution.restored).toBe(execution.source);
  });
  it("allows only opted-in Linux Chromium smoke to avoid redundant APT when a real browser launches", () => {
    const execution = runInstall("deb https://example.test/ubuntu noble main\\n", { probe: true });
    expect(execution.result.status, execution.result.stderr).toBe(0);
    expect(execution.result.stdout).toContain("pnpm exec playwright install --only-shell chromium");
    expect(execution.result.stdout).toContain("node-preflight:");
    expect(execution.result.stdout).toContain("Chromium launched and rendered a real page");
    expect(execution.result.stdout).not.toContain("install --with-deps chromium");
    expect(execution.restored).toBe(execution.source);
  });

  it("fails closed into the normal APT installation if Chromium cannot launch", () => {
    const execution = runInstall("deb https://example.test/ubuntu noble main\\n", {
      probe: true,
      launchFailure: true,
    });
    expect(execution.result.status, execution.result.stderr).toBe(0);
    expect(execution.result.stdout).toContain("runtime preflight failed");
    expect(execution.result.stdout).toContain("pnpm exec playwright install --with-deps chromium");
  });

  it("preserves the original install error when browser probe and fallback both fail", () => {
    const execution = runInstall("deb https://example.test/ubuntu noble main\\n", {
      probe: true,
      launchFailure: true,
      failure: true,
    });
    expect(execution.result.status).toBe(27);
  });
});

describe("Playwright renderer runner compatibility", () => {
  it("keeps every pinned Playwright 1.55.1 QA/visual and baseline-generation job on Ubuntu 24.04", () => {
    const pkg = JSON.parse(fs.readFileSync("package.json", "utf8")) as { devDependencies: Record<string, string> };
    expect(pkg.devDependencies["@playwright/test"]).toBe("1.55.1");
    const workflowDirectory = ".github/workflows";
    const rendererJobs: Record<string, string> = {};
    for (const file of fs.readdirSync(workflowDirectory).filter((name) => /\.ya?ml$/u.test(name))) {
      const workflow = yaml.load(fs.readFileSync(path.join(workflowDirectory, file), "utf8")) as {
        jobs: Record<string, { "runs-on"?: string; steps?: Array<{ run?: string }> }>;
      };
      for (const [jobName, job] of Object.entries(workflow.jobs)) {
        if (job.steps?.some((step) => step.run?.includes("scripts/install-playwright-ci.sh"))) {
          rendererJobs[`${file}:${jobName}`] = job["runs-on"] ?? "";
        }
      }
    }
    // Playwright 1.55.1 cannot install browsers on Ubuntu 26.04; keep the
    // baseline generation and comparison renderers identical until a reviewed
    // browser/OS migration establishes new compatibility.
    expect(rendererJobs).toEqual({
      "ci.yml:qa-e2e": "ubuntu-24.04",
      "ci.yml:visual": "ubuntu-24.04",
      "qa-nightly.yml:full-audit": "ubuntu-24.04",
      "qa-nightly.yml:visual": "ubuntu-24.04",
      "qa-visual-baselines.yml:baselines": "ubuntu-24.04",
    });
  });
});
