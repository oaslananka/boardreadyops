import path from "node:path";
import { describe } from "vitest";
import { runPipeline } from "../../src/core/pipeline.js";
import { benchmarkCase } from "./benchmark-case.js";

describe("pipeline throughput", () => {
  benchmarkCase("safe-basic project, no kicad", async () => {
    await runPipeline({ path: path.resolve("tests/fixtures/projects/safe-basic"), requireKicad: false });
  });

  benchmarkCase("multiple projects, no kicad", async () => {
    await runPipeline({ path: path.resolve("tests/fixtures/projects/multiple-projects"), requireKicad: false });
  });
});
