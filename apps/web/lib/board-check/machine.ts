import type { ProjectFile } from "./project-files.js";
import { tarGzip } from "./tar.js";

/** A throwaway machine with KiCad and BoardReadyOps and no network. */
export type Machine = Readonly<{
  write(folder: string, files: readonly ProjectFile[]): Promise<void>;
  /** The exit code of the command. */
  run(command: string, args: readonly string[], folder: string, timeoutMs: number): Promise<number>;
  read(path: string): Promise<Buffer | undefined>;
  stop(): Promise<void>;
}>;

export type MachineAccess = Readonly<{ token: string; teamId: string; projectId: string }>;

const API = "https://api.vercel.com";
const DEFAULT_IMAGE = "board-runner:1.79.1";
const LIFETIME_MS = 240_000;
/** How long an answer may take beyond what the machine was asked to do. */
const ANSWER_MS = 45_000;

function claim(token: string, name: string): string | undefined {
  try {
    const claims = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")) as object;
    const value = (claims as Record<string, unknown>)[name];
    return typeof value === "string" ? value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Who may start a machine: the deployment's own short-lived identity, or an access token
 * where there is none, as on a developer's computer.
 */
export function machineAccess(
  headers: Headers,
  environment: Readonly<Record<string, string | undefined>> = process.env,
): MachineAccess | undefined {
  const identity = headers.get("x-vercel-oidc-token") ?? environment.VERCEL_OIDC_TOKEN;
  if (identity) {
    const teamId = claim(identity, "owner_id");
    const projectId = claim(identity, "project_id");
    return teamId && projectId ? { token: identity, teamId, projectId } : undefined;
  }
  const { VERCEL_TOKEN: token, VERCEL_TEAM_ID: teamId, VERCEL_PROJECT_ID: projectId } = environment;
  return token && teamId && projectId ? { token, teamId, projectId } : undefined;
}

type Request = (url: string, init: RequestInit) => Promise<Response>;

export async function createMachine(
  access: MachineAccess,
  options: { image?: string; request?: Request } = {},
): Promise<Machine> {
  const send = options.request ?? fetch;
  async function call(
    path: string,
    body: string | Uint8Array<ArrayBuffer>,
    headers: Record<string, string> = {},
    waitMs = ANSWER_MS,
  ) {
    return send(`${API}${path}?teamId=${encodeURIComponent(access.teamId)}`, {
      method: "POST",
      headers: { authorization: `Bearer ${access.token}`, "content-type": "application/json", ...headers },
      body,
      // A connection that goes quiet must not hold the request open until the platform ends it.
      signal: AbortSignal.timeout(waitMs),
    });
  }
  async function ok(response: Response, what: string): Promise<Response> {
    if (response.ok) return response;
    const detail = (await response.text().catch(() => "")).slice(0, 300);
    throw new Error(`${what} failed with status ${response.status}: ${detail}`);
  }

  const created = await ok(
    await call(
      "/v3/sandboxes",
      JSON.stringify({
        projectId: access.projectId,
        image: options.image ?? process.env.BOARDREADYOPS_RUNNER_IMAGE ?? DEFAULT_IMAGE,
        timeout: LIFETIME_MS,
        resources: { vcpus: 2 },
        persistent: false,
        networkPolicy: { mode: "deny-all" },
      }),
    ),
    "Starting a check machine",
  );
  const session = ((await created.json()) as { session?: { id?: unknown } }).session?.id;
  if (typeof session !== "string") throw new Error("Starting a check machine returned no session.");
  const base = `/v2/sandboxes/sessions/${encodeURIComponent(session)}`;

  return {
    async write(folder, files) {
      const archive = new Uint8Array(tarGzip(files));
      await ok(
        await call(`${base}/fs/write`, archive, { "content-type": "application/gzip", "x-cwd": folder }),
        "Copying the project",
      );
    },
    async run(command, args, folder, timeoutMs) {
      const order = JSON.stringify({ command, args, cwd: folder, wait: true, timeout: timeoutMs });
      const response = await ok(await call(`${base}/cmd`, order, {}, timeoutMs + ANSWER_MS), "Running a command");
      // One JSON value to a line: the command as it starts, then again with its exit code.
      for (const line of (await response.text()).split("\n").reverse()) {
        if (!line.trim()) continue;
        const code = (JSON.parse(line) as { command?: { exitCode?: unknown } }).command?.exitCode;
        if (typeof code === "number") return code;
      }
      throw new Error("The command did not report how it ended.");
    },
    async read(path) {
      const response = await call(`${base}/fs/read`, JSON.stringify({ path }));
      if (response.status === 404) return undefined;
      return Buffer.from(await (await ok(response, "Reading a result")).arrayBuffer());
    },
    async stop() {
      await ok(await call(`${base}/stop`, "{}"), "Stopping a check machine");
    },
  };
}
