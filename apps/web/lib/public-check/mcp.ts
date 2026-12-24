import { RESOURCE_MIME_TYPE, registerAppResource, registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { takeCheckSlot } from "../board-check/limit.js";
import type { MachineAccess } from "../board-check/machine.js";
import { mcpBoardViewHtml } from "../generated-mcp-board-view.js";
import { catalogRules } from "../rule-catalog.js";
import { checkPublicRepository, type PublicCheckDependencies, PublicCheckError } from "./check.js";
import { boardPicture } from "./picture.js";
import { publicRepository } from "./repository.js";
import { summarizeFindings } from "./summary.js";

export type PublicMcpContext = Readonly<{
  /** Who is asking, for the limit on how many checks one caller starts. */
  caller: string;
  /** Absent when this deployment cannot start a check machine. */
  access: MachineAccess | undefined;
  site: string;
  dependencies?: PublicCheckDependencies;
}>;

/** Checks started by all callers together: assistants share their providers' network addresses. */
const CHECKS_PER_CALLER = 10;
const CHECKS_FOR_EVERYONE = 40;

const VIEW = "ui://boardreadyops/board.html";

const checkAnswer = z.object({
  repository: z.string(),
  verdict: z.enum(["fix_before_ordering", "look_before_ordering", "nothing_found"]),
  problems: z.record(z.string(), z.number()),
  rules: z.array(
    z.object({
      ruleId: z.string(),
      title: z.string(),
      severity: z.string(),
      count: z.number(),
      howToFix: z.array(z.string()),
      examples: z.array(z.string()),
    }),
  ),
  moreRules: z.number(),
  notChecked: z.array(z.string()),
  seeItOnTheBoard: z.string(),
});

const INSTRUCTIONS =
  "BoardReadyOps checks a KiCad project before it is ordered. check_board reads a public GitHub repository and " +
  "returns what to fix, grouped by rule; explain_rule says what a rule means. The result is from fixed rules, not " +
  "from a model: report it as it is, and say which rules could not be checked. It is not a manufacturing approval.";

function answer(value: Record<string, unknown>) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }], structuredContent: value };
}

function refused(message: string) {
  return { isError: true, content: [{ type: "text" as const, text: message }] };
}

async function checkBoardTool(input: { repository: string }, context: PublicMcpContext) {
  const repository = publicRepository(input.repository);
  if (!repository) return refused("Give a public GitHub repository as owner/name or as its github.com address.");
  if (!context.access) return refused("Checking is not available on this server.");
  const wait =
    takeCheckSlot(`mcp:${context.caller}`, CHECKS_PER_CALLER) ?? takeCheckSlot("mcp:everyone", CHECKS_FOR_EVERYONE);
  if (wait !== undefined) return refused(`Too many checks. Try again in ${Math.ceil(wait / 60)} minutes.`);
  try {
    const check = await checkPublicRepository(repository, "jlcpcb", context.access, context.dependencies);
    if (!check.findings) return refused("The check gave no findings list.");
    const summary = answer({
      repository: repository.fullName,
      ...summarizeFindings(check.findings.toString("utf8")),
      seeItOnTheBoard: `${context.site}/try?github=${repository.fullName}`,
    });
    const picture = boardPicture(check.report);
    if (!picture) return summary;
    const image = { type: "image" as const, data: picture.toString("base64"), mimeType: "image/png" };
    return { ...summary, content: [...summary.content, image] };
  } catch (error) {
    if (error instanceof PublicCheckError) return refused(error.message);
    process.stderr.write(`${JSON.stringify({ event: "public_mcp.check_failed", error: String(error) })}\n`);
    return refused("The board could not be checked. Try again in a moment.");
  }
}

function explainRuleTool(input: { ruleId: string }) {
  const rule = catalogRules.find((candidate) => candidate.id === input.ruleId.trim());
  if (!rule) return refused(`There is no rule ${input.ruleId}.`);
  const { id, title, description, rationale, defaultSeverity, category, evidenceType } = rule;
  return answer({ ruleId: id, title, description, rationale, defaultSeverity, category, evidenceType });
}

/** A server for one request: two read-only tools and no memory of the caller. */
function createPublicMcpServer(context: PublicMcpContext): McpServer {
  const server = new McpServer({ name: "boardreadyops", version: "1.0.0" }, { instructions: INSTRUCTIONS });
  registerAppResource(
    server,
    "Board check",
    VIEW,
    {
      description: "The checked board with its problems; no external network access",
      _meta: { ui: { csp: { connectDomains: [], resourceDomains: [], frameDomains: [] }, prefersBorder: true } },
    },
    () => ({ contents: [{ uri: VIEW, mimeType: RESOURCE_MIME_TYPE, text: mcpBoardViewHtml }] }),
  );
  registerAppTool(
    server,
    "check_board",
    {
      title: "Check a KiCad board",
      description:
        "Checks the KiCad project of a public GitHub repository before ordering: what to fix, what to look at, what " +
        "could not be checked, and a picture of the board with the places marked. Takes up to a minute.",
      inputSchema: z.object({
        repository: z.string().max(200).describe("Public GitHub repository, as owner/name or its address."),
      }),
      outputSchema: checkAnswer,
      _meta: { ui: { resourceUri: VIEW } },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (input) => checkBoardTool(input, context),
  );
  server.registerTool(
    "explain_rule",
    {
      title: "Explain a BoardReadyOps rule",
      description: "What a rule checks and why it matters, for a rule id from check_board.",
      inputSchema: z.object({ ruleId: z.string().max(100).describe("For example kicad.drc.clearance.") }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    (input) => explainRuleTool(input),
  );
  server.registerPrompt(
    "check_before_ordering",
    {
      title: "Check my board before I order it",
      description: "Checks a public repository and says in plain words what to do before ordering.",
      argsSchema: z.object({ repository: z.string().describe("Public GitHub repository, as owner/name.") }),
    },
    ({ repository }) => ({
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text:
              `Run check_board on ${repository}. Tell me in plain words what I must fix before ordering, what is ` +
              "worth a look and which checks could not run, then give me the link to see it on the board.",
          },
        },
      ],
    }),
  );
  return server;
}

/** Serves the public MCP address: the 2026-07-28 protocol, and earlier clients without sessions. */
export function servePublicMcp(request: Request, context: PublicMcpContext): Promise<Response> {
  const handler = createMcpHandler(() => createPublicMcpServer(context), {
    legacy: "stateless",
    maxRequestBodySize: 16 * 1024,
  });
  return handler.fetch(request);
}
