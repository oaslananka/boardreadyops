import { createRequire } from "node:module";

// Resolve the real SDK in the workspace which owns its dependency. Keep
// loading lazy so the browser fixture can initialize its synthetic DOM first.
const require = createRequire(import.meta.url);

export function loadSentryPrivacySdk() {
  return {
    sdk: require("@sentry/nextjs"),
    entry: require.resolve("@sentry/nextjs"),
    version: require("@sentry/nextjs/package.json").version,
  };
}
