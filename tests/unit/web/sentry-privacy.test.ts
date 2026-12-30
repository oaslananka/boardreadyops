import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

describe("Sentry error-only telemetry privacy", () => {
  const fixture = fileURLToPath(new URL("../../fixtures/web/sentry-privacy-envelope.mjs", import.meta.url));

  // Separate SDK instances exercise the actual conditional exports without
  // loading a production DSN or leaking state between runtimes.
  it.each(["node", "edge", "browser"])(
    "scrubs %s SDK transport envelopes",
    (runtime) => {
      const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^_?sentry/i.test(name)));
      const result = spawnSync(process.execPath, [`--conditions=${runtime}`, fixture, runtime], {
        env,
        encoding: "utf8",
        timeout: 20_000,
      });
      expect(result.error).toBeUndefined();
      expect(result.status, result.stderr).toBe(0);
      expect(result.stdout).toContain(`${runtime}: real SDK error envelope preserved`);
    },
    25_000,
  );
});

describe("Sentry source-map build configuration", () => {
  // Import actual Next config with the exact installed SDK entrypoint. This
  // does not execute webpack or an upload, even for synthetic complete inputs.
  const root = fileURLToPath(new URL("../../../apps/web/", import.meta.url));
  it.each([
    { org: "", project: "", token: "", wrapped: false },
    { org: "synthetic-org", project: "synthetic-project", token: " ", wrapped: false },
    { org: "", project: "synthetic-project", token: "synthetic-token", wrapped: false },
    { org: "synthetic-org", project: "", token: "synthetic-token", wrapped: false },
    { org: "synthetic-org", project: "synthetic-project", token: "synthetic-token", wrapped: true },
  ])("requires all three source-map settings (wrapped=$wrapped)", ({ org, project, token, wrapped }) => {
    const env = {
      ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^_?sentry/i.test(name))),
      SENTRY_ORG: org,
      SENTRY_PROJECT: project,
      SENTRY_AUTH_TOKEN: token,
    };
    const result = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        'globalThis.fetch = async () => { throw new Error("Unexpected external network request"); }; const { default: config } = await import("./next.config.mjs"); process.stdout.write(JSON.stringify({ output: config.output, wrapped: Object.hasOwn(config.env ?? {}, "_sentryRewriteFramesDistDir") }));',
      ],
      { cwd: root, env, encoding: "utf8", timeout: 10_000 },
    );
    expect(result.error).toBeUndefined();
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({ output: "standalone", wrapped });
  });
});
