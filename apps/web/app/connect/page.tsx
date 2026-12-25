import Link from "next/link";
import { AppShell, Panel } from "../../components/ui.js";
import { ViewerNav } from "../../components/viewer-nav.js";
import { PUBLIC_SITE_ORIGIN } from "../../lib/public-discovery.js";
import { configuredRemoteMcpOAuth } from "../../lib/remote-mcp-oauth-config.js";

export const metadata = {
  title: "AI integrations — ChatGPT, Claude & MCP",
  description: "Connect AI assistants to authorized BoardReadyOps hardware review evidence with read-only MCP.",
};

export const dynamic = "force-dynamic";

const publicMcpAddress = `${PUBLIC_SITE_ORIGIN}/mcp/check`;

export default function ConnectAiPage() {
  const isReady =
    process.env.BOARDREADYOPS_REMOTE_MCP_OAUTH_ENABLED === "true" &&
    process.env.BOARDREADYOPS_REMOTE_MCP_HANDLER_READY === "true" &&
    Boolean(process.env.GITHUB_APP_ID && process.env.GITHUB_APP_PRIVATE_KEY) &&
    Boolean(configuredRemoteMcpOAuth(process.env));

  return (
    <AppShell viewerNav={<ViewerNav />} breadcrumbs={[{ href: "/", label: "Home" }, { label: "AI integrations" }]}>
      <main className="mx-auto flex w-full max-w-[1600px] flex-col gap-6 px-6 py-8" id="main-content">
        <header className="space-y-3">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">AI integrations</p>
          <h1 className="text-3xl font-semibold text-foreground">Your hardware checks, in your AI assistant</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Any assistant can check a public board today. The signed-in connector for your private review evidence is
            not released yet.
          </p>
        </header>

        <div className="grid items-start gap-6 xl:grid-cols-2">
          <Panel title="Check a public board from your assistant">
            <p className="text-sm text-muted-foreground">
              No account and no key. Add this address as a remote MCP server or custom connector, choose no
              authentication, and ask: “Check oaslananka-iot/mdd32-bot before I order it.”
            </p>
            <p className="mt-3 break-all text-sm">
              <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{publicMcpAddress}</code>
            </p>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              <li>Claude and ChatGPT: add a custom connector in the connector settings.</li>
              <li>Grok: add a custom connector at grok.com/connectors.</li>
              <li>
                Claude Code:{" "}
                <code className="text-xs">claude mcp add --transport http boardreadyops {publicMcpAddress}</code>
              </li>
              <li>
                Gemini CLI:{" "}
                <code className="text-xs">gemini mcp add --transport http boardreadyops {publicMcpAddress}</code>
              </li>
            </ul>
            <p className="mt-3 text-sm text-muted-foreground">
              It reads public GitHub repositories only and keeps nothing. For files that must stay on your computer, use
              the command line or the local MCP server.
            </p>
          </Panel>

          <Panel title="Private repositories">
            <p className="text-sm font-medium text-foreground">
              {isReady
                ? "Protected connector is configured — awaiting live acceptance"
                : "The signed-in connector is not released yet"}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              {isReady
                ? "Security configuration is present, but real ChatGPT/Claude OAuth acceptance, per-user repository permissions and operator rollout approval still need validation."
                : "It will read your review status and evidence after you sign in. It stays off until sign-in, repository permissions and cross-client testing have passed security acceptance. Until then, use the command line or the local MCP server for private boards."}
            </p>
            <p className="mt-3 text-sm text-muted-foreground">
              No assistant can approve fabrication, change your PCB or publish your source files through these tools.
            </p>
          </Panel>
        </div>
        <p className="text-sm text-muted-foreground">
          Start with{" "}
          <Link className="underline underline-offset-2" href="/reviews">
            your hardware reviews
          </Link>
          , or{" "}
          <Link className="underline underline-offset-2" href="/setup">
            connect a GitHub repository
          </Link>
          .
        </p>
      </main>
    </AppShell>
  );
}
