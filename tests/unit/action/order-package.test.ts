import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ order: vi.fn(), warning: vi.fn(), info: vi.fn() }));

vi.mock("@actions/core", () => ({ warning: mocks.warning, info: mocks.info }));
vi.mock("../../../src/cli/commands/order.js", () => ({ orderCommand: mocks.order }));

import type { ActionInputs } from "../../../src/action/inputs.js";
import { writeOrderPackage } from "../../../src/action/order-package.js";

const inputs = (rest: Partial<ActionInputs>) => ({ orderFor: "jlcpcb", path: "board", ...rest }) as ActionInputs;

afterEach(() => vi.clearAllMocks());

describe("order package of the Action", () => {
  it("is written only when a manufacturer is named", async () => {
    await expect(writeOrderPackage(inputs({ orderFor: undefined }), "ws")).resolves.toBeUndefined();
    expect(mocks.order).not.toHaveBeenCalled();
  });

  it("asks the order command for the chosen manufacturer and passes only set options", async () => {
    mocks.order.mockResolvedValue(0);
    const target = path.join("ws", "boardreadyops-order.zip");
    await expect(writeOrderPackage(inputs({ failOn: "high" }), "ws")).resolves.toBe(target);
    expect(mocks.order.mock.calls[0]?.slice(0, 2)).toEqual(["board", { for: "jlcpcb", out: target, failOn: "high" }]);
  });

  it("warns with what the command said and returns nothing", async () => {
    mocks.order.mockImplementation(async (_root, _options, streams: { stderr: NodeJS.WritableStream }) => {
      streams.stderr.write("Blocking finding: x");
      return 1;
    });
    await expect(writeOrderPackage(inputs({}), "ws")).resolves.toBeUndefined();
    expect(mocks.warning).toHaveBeenCalledWith(expect.stringContaining("Blocking finding: x"));
  });

  it("does not fail the run when the export throws", async () => {
    mocks.order.mockRejectedValue(new Error("boom"));
    await expect(writeOrderPackage(inputs({}), "ws")).resolves.toBeUndefined();
    expect(mocks.warning).toHaveBeenCalledWith("No order package was written: boom");
  });
});
