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

const standardMethods = new Set(["GET", "HEAD", "POST", "PUT", "DELETE", "CONNECT", "OPTIONS", "TRACE", "PATCH"]);
const routeSegment = /^(?:[A-Za-z0-9_-]+|\[[A-Za-z0-9_-]+\]|\[\.\.\.[A-Za-z0-9_-]+\]|\[\[\.\.\.[A-Za-z0-9_-]+\]\])$/u;
const frameworkRoutes = new WeakMap<object, string | null>();

function errorObject(error: unknown): object | undefined {
  return typeof error === "object" && error !== null ? error : undefined;
}

/** Called only by Next's onRequestError hook, whose routePath is a framework route template.
 * Syntax is not proof of provenance: a raw pathname can look like a template.
 * Other Sentry events cannot supply their own route through contexts.nextjs.
 */
export function rememberFrameworkRoute(error: unknown, routePath: unknown): void {
  const key = errorObject(error);
  if (!key) return;
  const route =
    typeof routePath === "string" &&
    routePath.length <= 256 &&
    (routePath === "/" ||
      (routePath.startsWith("/") &&
        routePath
          .slice(1)
          .split("/")
          .every((part) => routeSegment.exec(part)?.[0] === part)))
      ? routePath
      : null;
  // A reused error with conflicting route metadata must not be misattributed.
  if (frameworkRoutes.has(key) && frameworkRoutes.get(key) !== route) frameworkRoutes.set(key, null);
  else frameworkRoutes.set(key, route);
}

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
    beforeSend(event, hint) {
      const requestMethod = event.request?.method;
      const method =
        typeof requestMethod === "string" && standardMethods.has(requestMethod) ? requestMethod : undefined;
      const originalError = errorObject(hint.originalException);
      const route = originalError ? frameworkRoutes.get(originalError) : undefined;
      const sanitized = { ...event };
      if (method) sanitized.request = { method };
      else delete sanitized.request;
      // Only the separately recorded framework template is trusted. Discard
      // arbitrary Next context fields, even if they have familiar names.
      if (route) {
        sanitized.transaction = method ? `${method} ${route}` : route;
        sanitized.contexts = { ...event.contexts, nextjs: { router_path: route } };
      } else {
        delete sanitized.transaction;
        if (event.contexts?.nextjs) {
          const contexts = { ...event.contexts };
          delete contexts.nextjs;
          sanitized.contexts = contexts;
        }
      }
      delete sanitized.user;
      delete sanitized.server_name;
      delete sanitized.breadcrumbs;
      return sanitized;
    },
  };
}
