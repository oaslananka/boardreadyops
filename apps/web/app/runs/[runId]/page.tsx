import { notFound } from "next/navigation";
import { RunPageFrame, RunUnavailable, SummaryView } from "../../../components/run-investigation.js";
import { hasBoardReport } from "../../../lib/board-report.js";
import { loadRunDashboard, resolveRunPageTitle, runDashboardLoaderDependencies } from "../../../lib/run-dashboard.js";
import { shouldLiveRefreshRun } from "../../../lib/run-live-refresh.js";
import { viewerAuthorization } from "../../../lib/viewer-authorization.js";

export const dynamic = "force-dynamic";

type RunPageProps = { params: Promise<{ runId: string }> };

export async function generateMetadata({ params }: RunPageProps) {
  const { runId } = await params;
  const viewer = await viewerAuthorization();
  return { title: await resolveRunPageTitle(runId, "Summary", viewer.authorizeRepository) };
}

export default async function RunPage({ params }: Readonly<RunPageProps>) {
  const { runId } = await params;
  const viewer = await viewerAuthorization();
  const result = await loadRunDashboard(
    runId,
    process.env,
    {},
    {
      ...runDashboardLoaderDependencies,
      authorizeRepository: viewer.authorizeRepository,
    },
  );
  if (result.state === "not-found") notFound();
  if (result.state === "not-configured") return <RunUnavailable runId={runId} />;
  const boardReportUrl = (await hasBoardReport(result.run))
    ? `/api/v1/runs/${encodeURIComponent(runId)}/board-report`
    : undefined;
  return (
    <RunPageFrame
      signedIn={Boolean(viewer.session)}
      run={result.run}
      active="summary"
      liveRefresh={shouldLiveRefreshRun(result.run.investigationState)}
    >
      <SummaryView run={result.run} boardReportUrl={boardReportUrl} />
    </RunPageFrame>
  );
}
