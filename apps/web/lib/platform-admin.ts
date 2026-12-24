import type { UserSession } from "./user-session.js";

/**
 * Who operates this deployment, and who has been shut out of it.
 *
 * Operators are named by numeric GitHub user id, which a rename cannot take over. There is no
 * default: a deployment that names nobody has no admin page.
 */

type Environment = Readonly<Record<string, string | undefined>>;

export function platformAdminIds(environment: Environment = process.env): ReadonlySet<number> {
  const ids = (environment.BOARDREADYOPS_ADMIN_GITHUB_USER_IDS ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => /^[1-9]\d{0,15}$/u.test(entry))
    .map(Number)
    .filter(Number.isSafeInteger);
  return new Set(ids);
}

export function isPlatformAdmin(session: UserSession | undefined, environment: Environment = process.env): boolean {
  return session !== undefined && platformAdminIds(environment).has(session.userId);
}

/** PostgreSQL's code for a missing table: before the migration ran, nobody can have been blocked. */
const undefinedTable = "42P01";

/**
 * Whether a signed-in user has been blocked. An operator cannot be blocked, so a mistake on the
 * admin page never locks the deployment's owner out. Any other failure to read counts as blocked.
 */
export async function platformUserBlocked(userId: number, environment: Environment = process.env): Promise<boolean> {
  const connectionString = environment.DATABASE_URL;
  if (!connectionString || platformAdminIds(environment).has(userId)) return false;
  try {
    return await withPlatformStore(connectionString, (store) => store.isBlocked(userId));
  } catch (error) {
    return (error as { code?: unknown }).code !== undefinedTable;
  }
}

export async function withPlatformStore<T>(
  connectionString: string,
  work: (store: import("@boardreadyops/db").PlatformAdminStore) => Promise<T>,
): Promise<T> {
  const [{ PlatformAdminStore }, { createPgQueryExecutor }] = await Promise.all([
    import("@boardreadyops/db"),
    import("@boardreadyops/db/pg-executor"),
  ]);
  const executor = createPgQueryExecutor({ connectionString, max: 1 });
  try {
    return await work(new PlatformAdminStore(executor));
  } finally {
    await executor.close();
  }
}
