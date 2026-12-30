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
