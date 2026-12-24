import { boardPicture } from "../../../../../../lib/board-report.js";
import { loadViewableBoardReport } from "../../../../../../lib/viewable-board-report.js";

export const dynamic = "force-dynamic";

/** The picture of the board of one run, for the people who may see that run. */
export async function GET(_request: Request, { params }: { params: Promise<{ runId: string }> }): Promise<Response> {
  const report = await loadViewableBoardReport((await params).runId);
  const picture = report ? boardPicture(report) : undefined;
  if (!picture) return new Response("No board picture is available for this run.", { status: 404 });
  return new Response(new Uint8Array(picture.bytes), {
    headers: { "content-type": picture.type, "cache-control": "private, max-age=3600" },
  });
}
