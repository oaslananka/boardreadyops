import { clientIdentifierFromRequest } from "../../../lib/auth-rate-limit.js";
import { machineAccess } from "../../../lib/board-check/machine.js";
import { servePublicMcp } from "../../../lib/public-check/mcp.js";
import { PUBLIC_SITE_ORIGIN } from "../../../lib/public-discovery.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * MCP for any assistant, without sign-in: it reads only what anyone can read on GitHub. The
 * signed-in connector for private reviews is a different address, `/mcp`.
 */
async function respond(request: Request): Promise<Response> {
  return servePublicMcp(request, {
    caller: clientIdentifierFromRequest(request),
    access: machineAccess(request.headers, process.env),
    site: PUBLIC_SITE_ORIGIN,
  });
}

export const GET = respond;
export const POST = respond;
export const DELETE = respond;
