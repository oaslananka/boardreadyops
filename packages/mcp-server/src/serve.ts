import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { CliRunner } from "./cli-runner.ts";
import { createBoardReadyOpsMcpServer } from "./server.ts";

/** Speaks MCP on stdin and stdout until the client closes the pipe. */
export async function serveBoardReadyOpsStdio(runCli?: CliRunner): Promise<void> {
  const server = createBoardReadyOpsMcpServer(runCli);
  await server.connect(new StdioServerTransport());
  // stderr only -- stdout is the JSON-RPC channel and must never carry anything else.
  process.stderr.write("BoardReadyOps MCP server running on stdio\n");
}
