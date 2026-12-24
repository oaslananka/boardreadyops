import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ order: vi.fn(), warning: vi.fn(), info: vi.fn() }));

vi.mock("@actions/core", () => ({ warning: mocks.warning, info: mocks.info }));
vi.mock("../../../src/order/write-package.js", () => ({ writeOrderPackageFiles: mocks.order }));
vi.mock("../../../src/core/pipeline.js", () => ({ canonicalRoot: async () => "board" }));

import type { ActionInputs } from "../../../src/action/inputs.js";
import { writeOrderPackage } from "../../../src/action/order-package.js";
import type { RunResult } from "../../../src/core/result.js";

const inputs = (rest: Partial<ActionInputs>) => ({ orderFor: "jlcpcb", path: "board", ...rest }) as ActionInputs;

const passed = { summary: { failed: false } } as unknown as RunResult;

afterEach(() => vi.clearAllMocks());

describe("order package of the Action", () => {
  it("is written only when a manufacturer is named", async () => {
    await expect(writeOrderPackage(inputs({ orderFor: undefined }), "ws", passed)).resolves.toBeUndefined();
    expect(mocks.order).not.toHaveBeenCalled();
  });

  it("packs for the chosen manufacturer on the strength of the run it just made", async () => {
    mocks.order.mockResolvedValue(0);
    const target = path.join("ws", "boardreadyops-order.zip");
    await expect(writeOrderPackage(inputs({ failOn: "critical" }), "ws", passed)).resolves.toBe(target);
    const [root, options, check] = mocks.order.mock.calls[0] ?? [];
    expect(root).toBe("board");
    expect(options).toMatchObject({ for: "jlcpcb", out: target });
    await expect((check as () => Promise<unknown>)()).resolves.toEqual({ result: passed, failOn: "critical" });
  });

  it("warns with what the command said and returns nothing", async () => {
    mocks.order.mockImplementation(async (_root, _options, _check, streams: { stderr: NodeJS.WritableStream }) => {
      streams.stderr.write("Blocking finding: x");
      return 1;
    });
    await expect(writeOrderPackage(inputs({}), "ws", passed)).resolves.toBeUndefined();
    expect(mocks.warning).toHaveBeenCalledWith(expect.stringContaining("Blocking finding: x"));
  });

  it("does not fail the run when the export throws", async () => {
    mocks.order.mockRejectedValue(new Error("boom"));
    await expect(writeOrderPackage(inputs({}), "ws", passed)).resolves.toBeUndefined();
    expect(mocks.warning).toHaveBeenCalledWith("No order package was written: boom");
  });
});
