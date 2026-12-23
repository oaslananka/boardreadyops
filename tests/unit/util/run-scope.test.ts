import { describe, expect, it, vi } from "vitest";
import { settleAll } from "../../../src/util/async.js";
import { continueRunScope, createRunScope, oncePerRun, timed } from "../../../src/util/run-scope.js";

describe("run scope", () => {
  it("does the same work once in a run and again in the next one", async () => {
    const work = vi.fn(async () => ({ board: "main" }));
    const readTwice = () => Promise.all([oncePerRun("read", work), oncePerRun("read", work)]);

    const [first, second] = await createRunScope(vi.fn()).run(readTwice);
    expect(second).toBe(first);
    expect(work).toHaveBeenCalledTimes(1);

    await createRunScope(vi.fn()).run(readTwice);
    expect(work).toHaveBeenCalledTimes(2);
  });

  it("keeps nothing outside a run", async () => {
    const work = vi.fn(async () => 1);
    await oncePerRun("read", work);
    await oncePerRun("read", work);
    expect(work).toHaveBeenCalledTimes(2);
    expect(await timed("read", work)).toBe(1);
  });

  it("goes on in the scope of the caller", async () => {
    const work = vi.fn(async () => 1);
    const inner = vi.fn();
    await createRunScope(vi.fn()).run(async () => {
      await oncePerRun("read", work);
      await continueRunScope(() => oncePerRun("read", work), inner);
    });
    expect(work).toHaveBeenCalledTimes(1);
    expect(inner).not.toHaveBeenCalled();

    await continueRunScope(() => oncePerRun("read", work), inner);
    expect(inner).toHaveBeenCalledWith("read", expect.any(Number));
  });
});

describe("settleAll", () => {
  it("returns the results in order", async () => {
    expect(await settleAll([Promise.resolve(1), Promise.resolve("two")])).toEqual([1, "two"]);
  });

  it("waits for every task before it reports an error", async () => {
    let finished = false;
    const slow = new Promise<void>((resolve) => {
      setTimeout(() => {
        finished = true;
        resolve();
      }, 20);
    });
    await expect(settleAll([Promise.reject(new Error("broken")), slow])).rejects.toThrow("broken");
    expect(finished).toBe(true);
  });
});
