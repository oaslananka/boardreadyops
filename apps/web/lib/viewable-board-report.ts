import { loadBoardReport } from "./board-report.js";
import { loadRunDashboard, runDashboardLoaderDependencies } from "./run-dashboard.js";
import { viewerAuthorization } from "./viewer-authorization.js";

/** The board report of a run, only when the person asking may see that run. */
export async function loadViewableBoardReport(runId: string): Promise<string | undefined> {
  const viewer = await viewerAuthorization();
  const result = await loadRunDashboard(
    runId,
    process.env,
    {},
    { ...runDashboardLoaderDependencies, authorizeRepository: viewer.authorizeRepository },
  );
  return result.state === "found" ? loadBoardReport(result.run) : undefined;
}
