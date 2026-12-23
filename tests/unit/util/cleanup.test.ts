import { describe, expect, it, vi } from "vitest";
import { withCleanup } from "../../../src/util/cleanup.js";

describe("withCleanup", () => {
  it("returns the result after cleaning up", async () => {
    const cleanup = vi.fn(async () => undefined);
    await expect(withCleanup(async () => 7, cleanup)).resolves.toBe(7);
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it("cleans up and passes on the error of the work", async () => {
    const cleanup = vi.fn(async () => undefined);
    const work = async (): Promise<never> => {
      throw new Error("export failed");
    };
    await expect(withCleanup(work, cleanup)).rejects.toThrow("export failed");
    expect(cleanup).toHaveBeenCalledTimes(1);
  });
});
