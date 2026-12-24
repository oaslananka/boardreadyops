import { loadBoardReport } from "../../../../../../lib/board-report.js";
import { loadRunDashboard, runDashboardLoaderDependencies } from "../../../../../../lib/run-dashboard.js";
import { viewerAuthorization } from "../../../../../../lib/viewer-authorization.js";

export const dynamic = "force-dynamic";

/**
 * The board report of one run, for the people who may see that run. The framing and sandbox
 * headers of this path are set in next.config.mjs.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ runId: string }> }): Promise<Response> {
  const { runId } = await params;
  const viewer = await viewerAuthorization();
  const result = await loadRunDashboard(
    runId,
    process.env,
    {},
    { ...runDashboardLoaderDependencies, authorizeRepository: viewer.authorizeRepository },
  );
  const report = result.state === "found" ? await loadBoardReport(result.run) : undefined;
  if (!report) return new Response("No board report is available for this run.", { status: 404 });
  // Sent as a stream: a large board report is bigger than a buffered function response may be.
  return new Response(new Blob([report]).stream(), {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, max-age=600" },
  });
}
