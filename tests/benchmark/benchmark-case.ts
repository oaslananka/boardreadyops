import { test } from "vitest";

// Preserve the Tinybench 2.9 measurement budget used by Vitest 4.
// Vitest 5 uses Tinybench 6 with different defaults.
const measurement = { time: 500, iterations: 10, warmupTime: 100, warmupIterations: 5 } as const;

export function benchmarkCase(name: string, run: () => void | Promise<void>): void {
  test(name, async ({ bench }) => {
    await bench(name, run).run(measurement);
  });
}
