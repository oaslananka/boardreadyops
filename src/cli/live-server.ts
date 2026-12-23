import { randomBytes } from "node:crypto";
import http from "node:http";
import { boardPageHtml } from "../report/board/page.js";
import type { BoardPageData, LiveState } from "../report/board/types.js";

const LOOPBACK = "127.0.0.1";
const TOKEN_BYTES = 24;

const HEADERS = {
  "cache-control": "no-store",
  "cross-origin-resource-policy": "same-origin",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
};

export interface LiveServer {
  /** Address of the page. Its secret part keeps other programs and web pages out. */
  readonly address: string;
  /** Gives the open pages a new result. */
  publish(data: BoardPageData, phase: "drawing" | "ready"): void;
  say(phase: LiveState["phase"], message?: string): void;
  close(): Promise<void>;
}

/** Serves the newest report to browsers on this computer: the page, its data and what happens. Nothing else exists. */
export async function startLiveServer(): Promise<LiveServer> {
  const base = `/${randomBytes(TOKEN_BYTES).toString("base64url")}/`;
  const listeners = new Set<http.ServerResponse>();
  let newest: BoardPageData | undefined;
  let state: LiveState = { phase: "checking", version: 0 };
  let host = "";

  const follow = (response: http.ServerResponse): void => {
    response.writeHead(200, { ...HEADERS, "content-type": "text/event-stream" });
    response.write(message(state));
    listeners.add(response);
    response.on("close", () => listeners.delete(response));
  };

  const answer = (path: string | undefined, response: http.ServerResponse, data: BoardPageData): void => {
    switch (path) {
      case base:
        send(response, "text/html; charset=utf-8", boardPageHtml(data, { version: state.version }));
        break;
      case `${base}report.json`:
        send(response, "application/json", JSON.stringify(data));
        break;
      case `${base}events`:
        follow(response);
        break;
      default:
        response.writeHead(404, HEADERS).end();
    }
  };

  const server = http.createServer((request, response) => {
    // A web page can point its own host name at this computer. The browser then still sends that name.
    const known = request.method === "GET" && request.headers.host === host;
    if (known && newest) answer(request.url, response, newest);
    else response.writeHead(404, HEADERS).end();
  });
  host = `${LOOPBACK}:${await listen(server)}`;

  const tell = (next: LiveState): void => {
    state = next;
    for (const response of listeners) response.write(message(state));
  };

  return {
    address: `http://${host}${base}`,
    publish(data, phase) {
      newest = data;
      tell({ phase, version: state.version + 1 });
    },
    say(phase, text) {
      tell({ phase, version: state.version, ...(text ? { message: text } : {}) });
    },
    close() {
      const closed = new Promise<void>((resolve) => {
        server.close(() => {
          resolve();
        });
      });
      tell({ phase: "stopped", version: state.version });
      for (const response of listeners) response.end();
      server.closeIdleConnections();
      return closed;
    },
  };
}

function listen(server: http.Server): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, LOOPBACK, () => {
      const place = server.address();
      if (place !== null && typeof place === "object") resolve(place.port);
      else reject(new Error("The live report has no port."));
    });
  });
}

function send(response: http.ServerResponse, type: string, body: string): void {
  response.writeHead(200, { ...HEADERS, "content-type": type }).end(body);
}

function message(state: LiveState): string {
  return `data: ${JSON.stringify(state)}\n\n`;
}
