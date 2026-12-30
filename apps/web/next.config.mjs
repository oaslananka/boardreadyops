import { fileURLToPath } from "node:url";
import { withSentryConfig } from "@sentry/nextjs/config";

const repositoryRoot = fileURLToPath(new URL("../..", import.meta.url));

const browserSecurityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(), usb=()" },
  { key: "X-Frame-Options", value: "DENY" },
];

// The board report of a run comes from the customer's workflow. It may be framed by this site only,
// and the sandbox keeps its scripts away from this origin, its cookies and the network.
const boardReportHeaders = [
  {
    key: "Content-Security-Policy",
    value:
      "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; default-src 'none'; " +
      "script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; " +
      "base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
  },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
];

const nextConfig = {
  output: "standalone",
  outputFileTracingRoot: repositoryRoot,
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    const noindex = { key: "X-Robots-Tag", value: "noindex, nofollow" };
    return [
      { source: "/:path*", headers: browserSecurityHeaders },
      // Later entries win for the same header.
      { source: "/api/v1/runs/:runId/board-report", headers: boardReportHeaders },
      ...[
        "/setup",
        "/dashboard",
        "/work",
        "/evidence",
        "/insights",
        "/policies",
        "/repositories/:path*",
        "/reviews/:path*",
        "/runs",
        "/runs/:path*",
        "/settings/:path*",
        "/ops/:path*",
      ].map((source) => ({ source, headers: [noindex] })),
    ];
  },
  transpilePackages: [
    "@boardreadyops/cloud-core",
    "@boardreadyops/contracts",
    "@boardreadyops/db",
    "@octokit/auth-app",
  ],
  webpack(config) {
    config.resolve.extensionAlias = {
      ...config.resolve.extensionAlias,
      ".js": [".js", ".ts", ".tsx"],
    };
    return config;
  },
};

// Source map upload only runs when all three are configured. Deliberately
// requires SENTRY_AUTH_TOKEN too, not just org+project: an org:ci-scoped
// token (the kind used elsewhere in this deployment for release tracking)
// can't authenticate this upload, which needs project:releases. Rather than
// let a partially-configured deploy hit an upload error mid-build, this
// stays a no-op build until an org+project+auth-token set that actually
// works together is provided.
const sentryOrg = process.env.SENTRY_ORG?.trim();
const sentryProject = process.env.SENTRY_PROJECT?.trim();
const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN?.trim();

export default sentryOrg && sentryProject && sentryAuthToken
  ? withSentryConfig(nextConfig, {
      org: sentryOrg,
      project: sentryProject,
      authToken: sentryAuthToken,
      silent: !process.env.CI,
      widenClientFileUpload: false,
      bundleSizeOptimizations: { excludeDebugStatements: true },
      telemetry: false,
    })
  : nextConfig;
