import { createCliRunner } from "../../../packages/mcp-server/src/cli-runner.ts";

/**
 * `boardreadyops mcp`: the read-only tools of `@boardreadyops/mcp-server` for the assistant that
 * started this process. Each tool runs this same program again, so both give the same result.
 */
export async function mcpCommand(entrypoint: string = process.argv[1] ?? ""): Promise<number> {
  // Loaded here, so that no other command pays for the MCP library at start-up.
  const { serveBoardReadyOpsStdio } = await import("../../../packages/mcp-server/src/serve.ts");
  await serveBoardReadyOpsStdio(createCliRunner(entrypoint));
  return 0;
}
