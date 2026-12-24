import { boundedBytes } from "../board-check/repository.js";

export type PublicRepository = Readonly<{ owner: string; name: string; fullName: string }>;

const ADDRESS = /^(?:https?:\/\/github\.com\/)?([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([\w.-]{1,100}?)(?:\.git)?\/?$/u;

/** `owner/name`, or the address of a repository on github.com. */
export function publicRepository(input: string): PublicRepository | undefined {
  const match = ADDRESS.exec(input.trim());
  const owner = match?.[1];
  const name = match?.[2];
  if (!owner || !name || name === "." || name === "..") return undefined;
  return { owner, name, fullName: `${owner}/${name}` };
}

export class PublicRepositoryNotFoundError extends Error {}

/**
 * The default branch of a public repository as a ZIP. It is asked for without any credential, so a
 * private repository answers like one that does not exist.
 */
export async function downloadPublicRepositoryZip(
  repository: PublicRepository,
  request: (url: string) => Promise<Response> = fetch,
): Promise<Uint8Array> {
  const owner = encodeURIComponent(repository.owner);
  const name = encodeURIComponent(repository.name);
  const response = await request(`https://codeload.github.com/${owner}/${name}/zip/HEAD`);
  if (response.status === 404) throw new PublicRepositoryNotFoundError();
  if (!response.ok) throw new Error(`Reading the repository failed with status ${response.status}.`);
  return boundedBytes(response);
}
