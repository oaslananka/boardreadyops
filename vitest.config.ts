import { fileURLToPath } from "node:url";
import { transform } from "esbuild";
import { defineConfig } from "vitest/config";
import { reportPageVitePlugin } from "./scripts/report-page-assets.mjs";

const PIPELINE_TEST_TIMEOUT_MS = 15_000;

export default defineConfig({
  plugins: [
    reportPageVitePlugin(),
    {
      name: "web-tsx-tests",
      enforce: "pre",
      async transform(code, id) {
        const normalizedId = id.replaceAll("\\", "/");
        if (!normalizedId.includes("/apps/web/") || !normalizedId.endsWith(".tsx")) return;
        return await transform(code, {
          loader: "tsx",
          jsx: "automatic",
          format: "esm",
          sourcemap: "inline",
          sourcefile: id,
        });
      },
    },
    {
      name: "raw-mustache",
      transform(code, id) {
        if (!id.endsWith(".mustache")) {
          return;
        }
        return {
          code: `export default ${JSON.stringify(code)};`,
          map: null,
        };
      },
    },
  ],
  resolve: {
    alias: {
      // Next replaces next/font/local loader calls at build time. A metadata/unit test
      // importing the root layout needs a minimal stub rather than an actual font loader.
      // fileURLToPath preserves correct paths across Linux and Windows.
      "next/font/local": fileURLToPath(new URL("tests/stubs/next-font-local.ts", import.meta.url)),
      // revalidatePath throws outside a request scope, so a Server Action cannot be called
      // directly in a test without this.
      "next/cache": fileURLToPath(new URL("tests/stubs/next-cache.ts", import.meta.url)),
      "next/headers": fileURLToPath(new URL("tests/stubs/next-headers.ts", import.meta.url)),
      "next/navigation": fileURLToPath(new URL("apps/web/node_modules/next/navigation.js", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup-env.ts"],
    testTimeout: PIPELINE_TEST_TIMEOUT_MS,
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: ["src/{core,rules,bom,pinmap,report,kicad,notifiers}/**/*.ts", "src/action/inputs.ts"],
      exclude: [
        "src/report/templates/**",
        "src/**/types.ts",
        "src/core/context.ts",
        "src/core/result.ts",
        "src/core/errors.ts",
      ],
      thresholds: {
        lines: 97,
        branches: 91,
        functions: 98,
        statements: 97,
        "src/core/**": {
          lines: 99,
          branches: 94,
          functions: 99,
          statements: 99,
        },
        "src/rules/**": {
          lines: 97,
          branches: 91,
          functions: 96,
          statements: 97,
        },
        "src/bom/**": {
          lines: 97,
          branches: 93,
          functions: 97,
          statements: 97,
        },
        "src/pinmap/**": {
          lines: 97,
          branches: 93,
          functions: 97,
          statements: 97,
        },
        "src/report/**": {
          lines: 97,
          branches: 93,
          functions: 97,
          statements: 97,
        },
        "src/kicad/**": {
          lines: 95,
          branches: 85,
          functions: 95,
          statements: 95,
        },
        "src/notifiers/**": {
          lines: 95,
          branches: 85,
          functions: 95,
          statements: 95,
        },
      },
    },
  },
});
