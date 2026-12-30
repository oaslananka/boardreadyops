import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { sentryErrorOptions } from "../../../apps/web/lib/sentry-options.ts";

const require = createRequire(new URL("../../../apps/web/package.json", import.meta.url));
const runtime = process.argv[2];
const expectedEntry = { node: "index.server.js", edge: "edge/index.js", browser: "index.client.js" }[runtime];
assert.ok(require.resolve("@sentry/nextjs").replaceAll("\\", "/").endsWith(expectedEntry));

// All SDK envelopes are captured in memory. The DSN is synthetic and cannot identify a project.
const envelopes = [];
let fetchAttempts = 0;
globalThis.fetch = async () => {
  fetchAttempts += 1;
  throw new Error("Unexpected external network request");
};
let browserWindow;
if (runtime === "browser") {
  // The application has no browser Sentry initialization. Exercise the real
  // browser export independently, with a synthetic DOM and no network.
  const { Window } = await import("happy-dom");
  browserWindow = new Window({ url: "https://example.invalid/private-path-marker?custom=private-query-marker" });
  browserWindow.fetch = globalThis.fetch;
  browserWindow.document.cookie = "tracking=private-cookie-marker";
  for (const key of [
    "window",
    "document",
    "location",
    "history",
    "navigator",
    "addEventListener",
    "removeEventListener",
  ]) {
    const value = key === "window" ? browserWindow : browserWindow[key];
    Object.defineProperty(globalThis, key, {
      configurable: true,
      value: typeof value === "function" ? value.bind(browserWindow) : value,
    });
  }
}
process.env.SENTRY_NAME = "private-host-marker";
const Sentry = require("@sentry/nextjs");
assert.equal(require("@sentry/nextjs/package.json").version, "11.29.0");
assert.equal(Sentry.getClient(), undefined);
const options = sentryErrorOptions("https://synthetic@example.invalid/1", "privacy-test");
const original = {
  request: { method: "GET", url: "https://example.invalid/private-path-marker", data: "private-body-marker" },
  contexts: { nextjs: { router_path: "/boards/[id]", request_path: "/boards/private-path-marker" } },
  user: { id: "private-explicit-user-marker" },
  server_name: "private-host-marker",
  breadcrumbs: [{ message: "private-breadcrumb-marker" }],
  transaction: "/boards/private-path-marker",
};
const copy = structuredClone(original);
const sanitized = options.beforeSend(original, {});
assert.deepEqual(original, copy, "beforeSend must not mutate the original event or nested contexts");
assert.deepEqual(sanitized, {
  request: { method: "GET" },
  contexts: { nextjs: { router_path: "/boards/[id]" } },
  transaction: "GET /boards/[id]",
});
Sentry.init({
  ...options,
  transport: () => ({
    send: async (envelope) => {
      envelopes.push(envelope);
      return { statusCode: 200 };
    },
    flush: async () => true,
  }),
});
const client = Sentry.getClient();
assert.ok(client);
const resolved = client.getDataCollectionOptions();
assert.deepEqual(resolved, {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: false, response: false },
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
  frameContextLines: 0,
});
assert.deepEqual(client.getOptions().tracePropagationTargets, []);
assert.equal(client.getOptions().tracesSampleRate, 0);
const headers = {
  cookie: "tracking=private-cookie-marker",
  authorization: "Bearer private-auth-marker",
  "x-forwarded-for": "203.0.113.21",
  "x-user-id": "private-identity-marker",
  "x-custom-header": "private-header-marker",
  "user-agent": "private-agent-marker",
};
const url = "https://example.invalid/api/board/private-path-marker?custom=private-query-marker";
const error = new Error("safe-synthetic-error");
Sentry.withScope((scope) => {
  scope.setTag("safe-tag", "safe-value");
  scope.setUser({ id: "private-explicit-user-marker" });
  scope.addBreadcrumb({ category: "synthetic", message: "private-breadcrumb-marker" });
  scope.setSDKProcessingMetadata({
    normalizedRequest: {
      headers,
      url,
      method: "POST",
      cookies: { tracking: "private-cookie-marker" },
      data: "private-body-marker",
      query_string: "custom=private-query-marker",
    },
  });
  if (runtime === "browser") Sentry.captureException(error);
  else
    Sentry.captureRequestError(
      error,
      { path: "/api/board/private-path-marker?custom=private-query-marker", method: "POST", headers },
      {
        routerKind: "App Router",
        routePath: "/api/board/[id]",
        routeType: "route",
        renderSource: "react-server-components",
      },
    );
});
assert.equal(await Sentry.flush(5_000), true);
const events = envelopes
  .flatMap(([, items]) => items)
  .filter(([header]) => header.type === "event")
  .map(([, event]) => event);
assert.equal(events.length, 1);
const [event] = events;
assert.equal(event.exception?.values?.[0]?.value, "safe-synthetic-error");
assert.ok(event.exception?.values?.[0]?.stacktrace?.frames?.length > 0);
assert.equal(event.tags?.["safe-tag"], "safe-value");
assert.equal(event.environment, "privacy-test");
const serialized = JSON.stringify(envelopes);
for (const secret of [
  "private-cookie-marker",
  "private-auth-marker",
  "203.0.113.21",
  "private-identity-marker",
  "private-header-marker",
  "private-agent-marker",
  "private-query-marker",
  "private-body-marker",
  "private-path-marker",
  "private-explicit-user-marker",
  "private-breadcrumb-marker",
  "private-host-marker",
]) {
  assert.ok(!serialized.includes(secret), `event exposed ${secret}`);
}
assert.equal(event.server_name, undefined);
assert.equal(event.user, undefined);
if (runtime !== "browser") {
  assert.equal(event.contexts?.nextjs?.router_path, "/api/board/[id]");
  assert.equal(event.request?.method, "POST");
}
assert.equal(await Sentry.close(5_000), true);
assert.equal(fetchAttempts, 0);
await browserWindow?.happyDOM.close();
process.stdout.write(
  `${runtime}: real SDK error envelope preserved error/stack/tag/environment, sensitive markers excluded\n`,
);
