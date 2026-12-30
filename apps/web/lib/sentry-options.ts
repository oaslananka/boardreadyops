import type { ExhaustiveDataCollection, NodeOptions } from "@sentry/nextjs";

// v11 collects newly introduced categories by default. Compile-time exhaustiveness
// requires an explicit privacy decision for future categories, even on minor updates.
const dataCollection = {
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
} satisfies ExhaustiveDataCollection;

export function sentryErrorOptions(dsn: string, environment: string | undefined): NodeOptions {
  return {
    dsn,
    environment,
    tracesSampleRate: 0,
    tracePropagationTargets: [],
    // In the locked v11.29 SDK hostname collection is a separate option.
    includeServerName: false,
    dataCollection,
    maxBreadcrumbs: 0,
    // The SDK can attach request data already present on its processing scope
    // even when collection is disabled. Keep only the method and router template;
    // do not send raw URLs, body, headers, cookies, explicit users or hostname.
    beforeSend(event) {
      const method = event.request?.method;
      const route = event.contexts?.nextjs?.router_path;
      const sanitized = { ...event };
      if (event.request) sanitized.request = method ? { method } : {};
      // Next's onRequestError supplies a route template, not the raw request
      // path. Other SDK transaction names may include user-controlled paths.
      if (typeof route === "string") sanitized.transaction = method ? `${method} ${route}` : route;
      else delete sanitized.transaction;
      if (event.contexts?.nextjs) {
        const nextjs = { ...event.contexts.nextjs };
        delete nextjs.request_path;
        sanitized.contexts = { ...event.contexts, nextjs };
      }
      delete sanitized.user;
      delete sanitized.server_name;
      delete sanitized.breadcrumbs;
      return sanitized;
    },
  };
}
