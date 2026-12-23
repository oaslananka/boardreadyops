import http from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { type LiveServer, startLiveServer } from "../../../src/cli/live-server.js";
import type { LiveState } from "../../../src/report/board/types.js";
import { sampleData } from "../report/client/sample.js";

let server: LiveServer | undefined;

afterEach(async () => {
  await server?.close();
  server = undefined;
});

interface Answer {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: string;
}

function ask(address: string, options: http.RequestOptions = {}): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const request = http.request(address, { agent: false, ...options }, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (text: string) => {
        body += text;
      });
      response.on("end", () => resolve({ status: response.statusCode ?? 0, headers: response.headers, body }));
    });
    request.on("error", reject);
    request.end();
  });
}

/** Collects what the server tells an open page. */
async function listen(address: string): Promise<{ states: LiveState[]; ended: Promise<void> }> {
  const states: LiveState[] = [];
  return new Promise((resolve, reject) => {
    const request = http.get(`${address}events`, { agent: false }, (response) => {
      expect(response.headers["content-type"]).toBe("text/event-stream");
      response.setEncoding("utf8");
      response.on("data", (text: string) => {
        for (const line of text.split("\n")) if (line.startsWith("data: ")) states.push(JSON.parse(line.slice(6)));
      });
      resolve({ states, ended: new Promise((end) => response.on("close", () => end())) });
    });
    request.on("error", reject);
  });
}

describe("live report server", () => {
  it("serves the page, the newest result and what happens, and nothing else", async () => {
    server = await startLiveServer();
    const { address } = server;
    expect(address).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/[\w-]{32,}\/$/u);
    expect((await ask(address)).status).toBe(404);

    server.publish(sampleData({ project: "First" }), "ready");
    const page = await ask(address);
    expect(page.status).toBe(200);
    expect(page.headers["content-type"]).toBe("text/html; charset=utf-8");
    expect(page.headers["cache-control"]).toBe("no-store");
    expect(page.headers["referrer-policy"]).toBe("no-referrer");
    expect(page.headers["x-frame-options"]).toBe("DENY");
    expect(page.body).toContain('data-version="1"');
    expect(page.body).toContain("connect-src 'self'");

    server.publish(sampleData({ project: "Second" }), "drawing");
    const result = await ask(`${address}report.json`);
    expect(JSON.parse(result.body).project).toBe("Second");

    const { origin } = new URL(address);
    for (const other of [`${origin}/`, `${origin}/report.json`, `${origin}/wrong/`, `${address}../package.json`]) {
      const answer = await ask(other);
      expect([other, answer.status, answer.body]).toEqual([other, 404, ""]);
    }
    expect((await ask(address, { method: "POST" })).status).toBe(404);
  });

  it("refuses a request that came through another host name", async () => {
    server = await startLiveServer();
    server.publish(sampleData(), "ready");
    const { port } = new URL(server.address);
    for (const host of ["attacker.example", `attacker.example:${port}`, `localhost.attacker.example:${port}`]) {
      expect((await ask(server.address, { headers: { host } })).status).toBe(404);
    }
  });

  it("tells every open page about new states and ends when it closes", async () => {
    server = await startLiveServer();
    server.publish(sampleData(), "ready");
    const first = await listen(server.address);
    const second = await listen(server.address);
    server.say("checking");
    server.publish(sampleData(), "drawing");
    server.say("failed", "The board could not be read");
    const { port } = new URL(server.address);
    await server.close();
    await Promise.all([first.ended, second.ended]);
    expect(first.states).toEqual([
      { phase: "ready", version: 1 },
      { phase: "checking", version: 1 },
      { phase: "drawing", version: 2 },
      { phase: "failed", version: 2, message: "The board could not be read" },
      { phase: "stopped", version: 2 },
    ]);
    expect(second.states).toEqual(first.states);
    await expect(ask(`http://127.0.0.1:${port}/`)).rejects.toThrow(/ECONNREFUSED/u);
    server = undefined;
  });
});
