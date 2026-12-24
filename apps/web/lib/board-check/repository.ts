import { createAppAuth } from "@octokit/auth-app";
import { viewerAuthorization } from "../viewer-authorization.js";

export type ViewableRepository = Readonly<{
  id: string;
  fullName: string;
  owner: string;
  name: string;
  githubRepoId: number;
  githubInstallationId: number;
  userId: string;
}>;

type Row = Readonly<Record<string, unknown>>;

/** A connected repository, only when the person asking may see it now. */
export async function findViewableRepository(
  repositoryId: string,
  environment: Readonly<Record<string, string | undefined>> = process.env,
): Promise<ViewableRepository | undefined> {
  const viewer = await viewerAuthorization(environment);
  if (!viewer.session || !environment.DATABASE_URL || repositoryId.length > 80) return undefined;
  const { createPgQueryExecutor } = await import("@boardreadyops/db/pg-executor");
  const executor = createPgQueryExecutor({ connectionString: environment.DATABASE_URL, max: 1 });
  let row: Row | undefined;
  try {
    const result = await executor.query(
      `select repositories.installation_id, repositories.owner, repositories.name,
              repositories.github_repo_id, installations.github_installation_id
         from repositories
         join installations on installations.id = repositories.installation_id
        where repositories.id = $1
          and repositories.disabled_at is null
          and installations.suspended_at is null`,
      [repositoryId],
    );
    row = (result as { rows?: readonly Row[] }).rows?.[0];
  } finally {
    await executor.close();
  }
  if (!row || typeof row.installation_id !== "string") return undefined;
  if (!(await viewer.authorizeRepository({ installationId: row.installation_id, id: repositoryId }))) return undefined;
  const owner = String(row.owner);
  const name = String(row.name);
  return {
    id: repositoryId,
    fullName: `${owner}/${name}`,
    owner,
    name,
    githubRepoId: Number(row.github_repo_id),
    githubInstallationId: Number(row.github_installation_id),
    userId: String(viewer.session.userId),
  };
}

const MAX_DOWNLOAD_BYTES = 150_000_000;

/** A download that stops as soon as it is larger than any project this page accepts. */
export async function boundedBytes(response: Response): Promise<Uint8Array> {
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_DOWNLOAD_BYTES) {
      await reader.cancel();
      throw new RepositoryTooLargeError();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, total);
}

export class RepositoryTooLargeError extends Error {}

/**
 * The default branch of a repository as a ZIP, read with a token that can only read the
 * contents of this one repository.
 */
export async function downloadRepositoryZip(
  repository: Pick<ViewableRepository, "owner" | "name" | "githubRepoId" | "githubInstallationId">,
  environment: Readonly<Record<string, string | undefined>> = process.env,
  request: (url: string, init: RequestInit) => Promise<Response> = fetch,
): Promise<Uint8Array> {
  const appId = environment.GITHUB_APP_ID?.trim();
  const privateKey = environment.GITHUB_APP_PRIVATE_KEY?.replaceAll(String.raw`\n`, "\n").trim();
  if (!appId || !privateKey) throw new Error("The GitHub App is not configured.");
  const authenticate = createAppAuth({ appId, privateKey, installationId: repository.githubInstallationId });
  const { token } = await authenticate({
    type: "installation",
    repositoryIds: [repository.githubRepoId],
    permissions: { contents: "read" },
  });
  const api = (environment.GITHUB_API_BASE_URL?.trim() || "https://api.github.com").replace(/\/$/u, "");
  const target = `${api}/repos/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.name)}/zipball`;
  const response = await request(target, {
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" },
  });
  if (!response.ok) throw new Error(`Reading the repository failed with status ${response.status}.`);
  return boundedBytes(response);
}
