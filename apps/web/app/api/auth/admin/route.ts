import { isPlatformAdmin } from "../../../../lib/platform-admin.js";
import { viewerAuthorization } from "../../../../lib/viewer-authorization.js";

export const runtime = "nodejs";

/** Tells the side menu whether to show the admin link. The page itself checks again. */
export async function GET(): Promise<Response> {
  const { session } = await viewerAuthorization();
  return Response.json({ admin: isPlatformAdmin(session) }, { headers: { "cache-control": "private, no-store" } });
}
