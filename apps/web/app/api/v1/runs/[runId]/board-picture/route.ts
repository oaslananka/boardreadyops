import { boardPicture, loadBoardReport } from "../../../../../../lib/board-report.js";
import { loadRunDashboard, runDashboardLoaderDependencies } from "../../../../../../lib/run-dashboard.js";
import { viewerAuthorization } from "../../../../../../lib/viewer-authorization.js";

export const dynamic = "force-dynamic";

/** The picture of the board of one run, for the people who may see that run. */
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
  const picture = report ? boardPicture(report) : undefined;
  if (!picture) return new Response("No board picture is available for this run.", { status: 404 });
  return new Response(new Uint8Array(picture.bytes), {
    headers: { "content-type": picture.type, "cache-control": "private, max-age=3600" },
  });
}
