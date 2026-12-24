import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ serve: vi.fn(), runner: vi.fn(() => "runner") }));

vi.mock("../../../packages/mcp-server/src/serve.ts", () => ({ serveBoardReadyOpsStdio: mocks.serve }));
vi.mock("../../../packages/mcp-server/src/cli-runner.ts", () => ({ createCliRunner: mocks.runner }));

import { mcpCommand } from "../../../src/cli/commands/mcp.js";

describe("boardreadyops mcp", () => {
  it("serves tools that run this same program", async () => {
    await expect(mcpCommand("/usr/lib/boardreadyops/cli.cjs")).resolves.toBe(0);
    expect(mocks.runner).toHaveBeenCalledWith("/usr/lib/boardreadyops/cli.cjs");
    expect(mocks.serve).toHaveBeenCalledWith("runner");
  });
});
