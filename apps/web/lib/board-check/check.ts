import type { Machine } from "./machine.js";
import type { ProjectFile } from "./project-files.js";

const manufacturers = ["jlcpcb", "pcbway", "generic"] as const;
export type Manufacturer = (typeof manufacturers)[number];

export function manufacturerFrom(value: string | null): Manufacturer {
  return manufacturers.find((id) => id === value) ?? "jlcpcb";
}

/** Why there is no order package: the exit code of `boardreadyops order`. */
export type BoardCheck = Readonly<{ report: Buffer; findings?: Buffer; order?: Buffer; orderCode?: number }>;

// The home of the machine's only user; the image runs everything as that user.
const HOME = "/home/kicad";
const FOLDER = `${HOME}/project`;
const REPORT = `${HOME}/report.html`;
const FINDINGS = `${HOME}/findings.json`;
const ORDER = `${HOME}/order.zip`;
const COMMAND_MS = 100_000;

/** Checks a project on a machine of its own and takes the machine away afterwards, whatever happens. */
export async function checkBoard(
  files: readonly ProjectFile[],
  manufacturer: Manufacturer,
  start: () => Promise<Machine>,
): Promise<BoardCheck> {
  const machine = await start();
  try {
    await machine.run("mkdir", ["-p", FOLDER], HOME, COMMAND_MS);
    await machine.write(FOLDER, files);
    // Safe mode: the project is somebody's upload, so no plugin of it runs.
    const outputs = ["--html", REPORT, "--json", FINDINGS];
    const flags = ["--safe-mode", "--no-open", "--fail-on", "never", "--quiet", ...outputs];
    await machine.run("boardreadyops", ["check", ".", ...flags], FOLDER, COMMAND_MS);
    const report = await machine.read(REPORT);
    if (!report) throw new Error("The check wrote no report.");
    const findings = await machine.read(FINDINGS);
    // The order command refuses a board that is not ready, and then there is no package.
    const orderCode = await machine.run(
      "boardreadyops",
      ["order", ".", "--for", manufacturer, "--out", ORDER, "--quiet"],
      FOLDER,
      COMMAND_MS,
    );
    const order = await machine.read(ORDER);
    return { report, ...(findings ? { findings } : {}), ...(order ? { order } : { orderCode }) };
  } finally {
    // The machine also ends by itself after a few minutes.
    await machine.stop().catch((error: unknown) => {
      process.stderr.write(`${JSON.stringify({ event: "board_check.machine_not_stopped", error: String(error) })}\n`);
    });
  }
}

/** The report and, for a board that is ready, its order package, as one multipart answer. */
export function boardCheckResponse(check: BoardCheck, manufacturer: Manufacturer): Response {
  const form = new FormData();
  form.set("report", new Blob([new Uint8Array(check.report)], { type: "text/html" }), "board-report.html");
  if (check.order) {
    const archive = new Blob([new Uint8Array(check.order)], { type: "application/zip" });
    form.set("order", archive, `order-${manufacturer}.zip`);
  } else if (check.orderCode !== undefined) {
    form.set("orderCode", String(check.orderCode));
  }
  const answer = new Response(form);
  return new Response(answer.body, {
    headers: { "content-type": answer.headers.get("content-type") ?? "", "cache-control": "no-store" },
  });
}

export function refusal(message: string, status: number, headers: Record<string, string> = {}): Response {
  return Response.json({ error: message }, { status, headers: { "cache-control": "no-store", ...headers } });
}

/** A browser sends the origin with every POST; another site's page may not spend our machines. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
