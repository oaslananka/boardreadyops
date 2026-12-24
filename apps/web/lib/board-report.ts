import { readFile } from "node:fs/promises";
import path from "node:path";
import { createPgQueryExecutor } from "@boardreadyops/db/pg-executor";
import { createAppAuth } from "@octokit/auth-app";
import type { RunDetail } from "./run-dashboard.js";

/**
 * The board report of a hosted run. The Action uploads it as one HTML file to the workflow run in
 * the customer's repository; it is read from there on demand and never stored here.
 *
 * Its content comes from that workflow, so it is treated as untrusted: it is only ever served into
 * a sandbox with no access to this origin.
 */

const maxReportBytes = 8 * 1024 * 1024;
const timeoutMs = 10_000;

type Environment = Readonly<Record<string, string | undefined>>;

type BoardReportSource = {
  githubInstallationId: number;
  owner: string;
  repository: string;
  workflowRunId: string;
};

export type BoardReportDependencies = {
  fetch: typeof fetch;
  installationToken: (source: BoardReportSource, environment: Environment) => Promise<string | undefined>;
  findSource: (runId: string, environment: Environment) => Promise<BoardReportSource | undefined>;
};

const boardReportDependencies: BoardReportDependencies = {
  fetch: (input, init) => fetch(input, init),
  installationToken: async (source, environment) => {
    const appId = environment.GITHUB_APP_ID?.trim();
    const privateKey = environment.GITHUB_APP_PRIVATE_KEY?.replaceAll(String.raw`\n`, "\n").trim();
    if (!appId || !privateKey) return undefined;
    const authorize = createAppAuth({ appId, privateKey, installationId: source.githubInstallationId });
    return (await authorize({ type: "installation" })).token;
  },
  findSource: findBoardReportSource,
};

async function findBoardReportSource(runId: string, environment: Environment): Promise<BoardReportSource | undefined> {
  const connectionString = environment.DATABASE_URL;
  if (!connectionString) return undefined;
  const executor = createPgQueryExecutor({ connectionString, max: 1 });
  try {
    const result = (await executor.query(
      `select installations.github_installation_id, repositories.owner, repositories.name,
              release_run_attempts.github_workflow_dispatch_id
         from release_runs
         join repositories on repositories.id = release_runs.repository_id
         join installations on installations.id = repositories.installation_id
         join release_run_attempts on release_run_attempts.run_id = release_runs.id
        where release_runs.id = $1
          and release_run_attempts.github_workflow_dispatch_id is not null
        order by release_run_attempts.attempt_number desc
        limit 1`,
      [runId],
    )) as { rows?: Record<string, unknown>[] };
    const row = result.rows?.[0];
    const githubInstallationId = Number(row?.github_installation_id);
    const dispatchId = row?.github_workflow_dispatch_id;
    // A bigint column arrives as a string, a number or a bigint, depending on the driver.
    const workflowRunId = ["string", "number", "bigint"].includes(typeof dispatchId) ? `${dispatchId as string}` : "";
    if (!row || !Number.isSafeInteger(githubInstallationId) || !/^[1-9]\d{0,19}$/u.test(workflowRunId)) {
      return undefined;
    }
    return { githubInstallationId, owner: String(row.owner), repository: String(row.name), workflowRunId };
  } finally {
    await executor.close();
  }
}

/** Reads a response body, giving up as soon as it is larger than a report can be. */
async function boundedText(response: Response): Promise<string | undefined> {
  if (!response.ok || !response.body) return undefined;
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maxReportBytes) {
      await reader.cancel();
      return undefined;
    }
    parts.push(value);
  }
  return Buffer.concat(parts).toString("utf8");
}

/** Where the report of a run is on GitHub, when GitHub still keeps one. */
async function findReport(
  source: BoardReportSource,
  environment: Environment,
  dependencies: BoardReportDependencies,
  signal: AbortSignal,
): Promise<{ url: string; headers: Record<string, string> } | undefined> {
  const token = await dependencies.installationToken(source, environment);
  if (!token) return undefined;
  const api = (environment.GITHUB_API_BASE_URL?.trim() || "https://api.github.com").replace(/\/$/u, "");
  const repository = `${api}/repos/${encodeURIComponent(source.owner)}/${encodeURIComponent(source.repository)}`;
  const headers = {
    accept: "application/vnd.github+json",
    authorization: `Bearer ${token}`,
    "x-github-api-version": "2022-11-28",
  };
  const listed = await dependencies.fetch(`${repository}/actions/runs/${source.workflowRunId}/artifacts?per_page=50`, {
    headers,
    signal,
  });
  if (!listed.ok) return undefined;
  const { artifacts } = (await listed.json()) as {
    artifacts?: { id?: number; name?: string; expired?: boolean; size_in_bytes?: number }[];
  };
  const report = artifacts?.find(
    (artifact) =>
      artifact.name?.endsWith(".report.html") === true &&
      artifact.expired === false &&
      Number(artifact.size_in_bytes) <= maxReportBytes,
  );
  if (!Number.isSafeInteger(report?.id)) return undefined;
  return { url: `${repository}/actions/artifacts/${report?.id}/zip`, headers };
}

async function sourceFor(
  run: Pick<RunDetail, "id" | "repository">,
  environment: Environment,
  dependencies: BoardReportDependencies,
): Promise<BoardReportSource | undefined> {
  const source = await dependencies.findSource(run.id, environment);
  // The database row has to agree with the run the viewer was authorized for.
  return source && `${source.owner}/${source.repository}` === run.repository ? source : undefined;
}

function demoRun(runId: string, environment: Environment): boolean {
  return !environment.DATABASE_URL && environment.NODE_ENV !== "production" && runId.startsWith("demo");
}

function unavailable(error: unknown): undefined {
  process.stderr.write(`${JSON.stringify({ event: "board_report.unavailable", error: String(error) })}\n`);
  return undefined;
}

/** Whether there is a report to show, without fetching it. */
export async function hasBoardReport(
  run: Pick<RunDetail, "id" | "repository">,
  environment: Environment = process.env,
  dependencies: BoardReportDependencies = boardReportDependencies,
): Promise<boolean> {
  try {
    if (demoRun(run.id, environment)) return true;
    const source = await sourceFor(run, environment, dependencies);
    return Boolean(source && (await findReport(source, environment, dependencies, AbortSignal.timeout(timeoutMs))));
  } catch (error) {
    unavailable(error);
    return false;
  }
}

/**
 * The report of a run the caller has already been allowed to see, or nothing. GitHub keeps the
 * file for a limited time, and a run without one is normal, so no failure here reaches the page.
 */
export async function loadBoardReport(
  run: Pick<RunDetail, "id" | "repository">,
  environment: Environment = process.env,
  dependencies: BoardReportDependencies = boardReportDependencies,
): Promise<string | undefined> {
  try {
    if (demoRun(run.id, environment)) {
      return await readFile(path.join(process.cwd(), "public", "demo", "royalblue54l-report.html"), "utf8");
    }
    const source = await sourceFor(run, environment, dependencies);
    if (!source) return undefined;
    const signal = AbortSignal.timeout(timeoutMs);
    const report = await findReport(source, environment, dependencies, signal);
    if (!report) return undefined;
    const download = await dependencies.fetch(report.url, { headers: report.headers, signal, redirect: "manual" });
    // The file itself sits behind a short-lived address, which must not receive the token.
    const location = download.headers.get("location");
    if (!location?.startsWith("https://")) return undefined;
    const text = await boundedText(await dependencies.fetch(location, { signal }));
    return text?.slice(0, 200).toLowerCase().includes("<!doctype html") ? text : undefined;
  } catch (error) {
    return unavailable(error);
  }
}

const pictureTypes = new Set(["image/png", "image/webp", "image/jpeg"]);

/**
 * The front photograph the report carries in its data block. Only raster formats are handed on:
 * the report is untrusted, and an SVG served from this origin could run script.
 */
export function boardPicture(report: string): { type: string; bytes: Buffer } | undefined {
  const block = /<script type="application\/json" id="data">([^<]*)<\/script>/u.exec(report)?.[1];
  if (!block) return undefined;
  try {
    const source = (JSON.parse(block) as { photos?: { front?: { src?: unknown } } }).photos?.front?.src;
    if (typeof source !== "string") return undefined;
    const comma = source.indexOf(",");
    const type = /^data:([a-z/]+);base64$/u.exec(source.slice(0, comma))?.[1];
    if (!type || !pictureTypes.has(type)) return undefined;
    return { type, bytes: Buffer.from(source.slice(comma + 1), "base64") };
  } catch {
    return undefined;
  }
}
