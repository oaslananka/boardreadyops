#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const DOCS_PATTERNS = [
  /^docs\//,
  /^README\.md$/,
  /^CHANGELOG\.md$/,
  /^CONTRIBUTING\.md$/,
  /^SECURITY\.md$/,
  /^SUPPORT\.md$/,
  /^CODE_OF_CONDUCT\.md$/,
  /^mkdocs\.yml$/,
  /^typedoc\.json$/,
  /^\.coderabbit\.yaml$/,
];

const DOCS_GENERATION_PATTERNS = [
  /^scripts\/(docs-agent-edge-worker|docs-build|docs-discovery|generate-api-docs|generate-release-history|generate-rule-docs|update-action-inputs-docs)\.mjs$/,
  /^scripts\/check-docs-a11y\.mjs$/,
  /^docs\/requirements(?:\.lock)?\.txt$/,
  /^packages\/plugin-sdk\//,
];

const WORKFLOW_PATTERNS = [/^\.github\/workflows\//, /^scripts\/setup-branch-protection\.sh$/];
const DEPENDENCY_PATTERNS = [/^package\.json$/, /^pnpm-lock\.yaml$/, /^\.nvmrc$/, /^pnpm-workspace\.yaml$/];
const BUILD_PATTERNS = [
  /^src\//,
  /^tests\//,
  /^scripts\//,
  /^dist\//,
  /^action\.yml$/,
  /^tsconfig/,
  /^vitest\./,
  /^stryker\.config\./,
  /^eslint/,
  /^biome\.json$/,
  /^package\.json$/,
  /^pnpm-lock\.yaml$/,
];
const ACTION_PATTERNS = [
  /^action\.yml$/,
  /^dist\/action\//,
  /^src\/action\//,
  /^tests\/action\//,
  /^tests\/unit\/action\//,
];
const KICAD_PATTERNS = [
  // Installer changes must prove the real KiCad CLI lane on the PR head.
  /^scripts\/install-kicad-ci\.sh$/,
  // Reviewed manufacturing exports must exercise actual KiCad before merge.
  /^src\/release\/generate\.ts$/,
  /^src\/kicad\//,
  /^src\/rules\/manufacturing\//,
  /^src\/action\//,
  /^tests\/(unit|integration)\/kicad\//,
  /^tests\/fixtures\/projects\//,
];
// Only these server-side changes are known not to require KiCad CLI. Any
// unfamiliar integration surface fails closed into the KiCad job, rather than
// silently dropping manufacturing/export coverage.
const DATABASE_ONLY_INTEGRATION_PATTERNS = [
  /^packages\/db\/src\/billing-store\.ts$/,
  /^packages\/db\/migrations\/\d{4}_(?:stripe_|pending_stripe_)[^/]+\.sql$/,
  /^packages\/cloud-core\/src\/stripe-/,
  /^apps\/web\/lib\/stripe-/,
  /^apps\/web\/app\/api\/v1\/billing\//,
];
function databaseOnlyIntegrationFile(file) {
  if (matchesAny(file, DATABASE_ONLY_INTEGRATION_PATTERNS)) return true;
  return [
    "tests/integration/stripe-entitlement-reconciliation-postgres.test.ts",
    "tests/integration/billing-pending-stripe-events-postgres.test.ts",
    "tests/integration/marketplace-billing-postgres.test.ts",
    "tests/integration/entitlement-store-postgres.test.ts",
  ].includes(file);
}

const INTEGRATION_PATTERNS = [
  /^tests\/integration\//,
  /^packages\/(contracts|cloud-core|db)\//,
  /^apps\/web\//,
  /^\.github\/workflows\/ci\.ya?ml$/,
];
const RULE_PATTERNS = [
  /^src\/rules\//,
  /^tests\/unit\/rules\//,
  /^docs\/rules\//,
  /^scripts\/generate-rule-docs\.mjs$/,
];
const PARSER_MODEL_PATTERNS = [/^src\/kicad\//, /^tests\/unit\/kicad\//];
const SECURITY_PATTERNS = [
  /^SECURITY\.md$/,
  /^renovate\.json$/,
  /^\.semgrep(?:ignore|\.ya?ml)$/,
  /^\.github\/dependabot\.ya?ml$/,
  /^\.github\/workflows\/(security|trivy|provenance|publish-npm)\.ya?ml$/,
  /^scripts\/(build-notice|check-licenses|check-reuse|check-scorecard-baseline|docs-agent-edge-worker|generate-sbom)\.mjs$/,
  /^package\.json$/,
  /^pnpm-lock\.yaml$/,
  /^NOTICE$/,
  /^LICENSES\//,
  /^REUSE\.toml$/,
];
const SAST_POLICY_PATTERNS = [/^renovate\.json$/, /^\.semgrep(?:ignore|\.ya?ml)$/, /^\.github\/dependabot\.ya?ml$/];

const PACKAGE_PATTERNS = [
  /^dist\//,
  /^scripts\/build\.mjs$/,
  /^scripts\/verify-dist\.mjs$/,
  /^scripts\/check-bundle-sizes\.mjs$/,
  /^package\.json$/,
  /^pnpm-lock\.yaml$/,
  /^action\.yml$/,
];
const PATH_PATTERNS = [
  /path/i,
  // Host backup shell preflight uses native paths and process tools; a passing
  // Linux-only PR check cannot prove its macOS/Windows test harness works.
  /^deploy\/maintenance\/coolify-production-backup\.sh$/,
  /^tests\/unit\/scripts\/coolify-production-backup\.test\.ts$/,
  // Signed export archive names are persisted across OS-native storage paths.
  /^apps\/web\/lib\/signed-manufacturing-export-import\.ts$/,
  // Runner filesystem, process, and descriptor contracts vary across platforms.
  // Restore proof must compare native file identities without precision loss.
  /^scripts\/verify-artifact-volume-restore\.mjs$/,
  /^tests\/unit\/scripts\/verify-artifact-volume-restore\.test\.ts$/,
  /^src\/runner\//,
  /^tests\/unit\/runner\//,
  /^src\/(core|kicad|cli|release|vendor)\//,
  /^tests\/integration\/cross-platform-paths\.test\.ts$/,
];
const REPORT_PATTERNS = [/^src\/report\//, /^tests\/unit\/report\//, /^docs\//, /^mkdocs\.yml$/];
const WEB_UI_PATTERNS = [/^apps\/web\/(?:app|components)\//, /^tests\/e2e\//];
// Browser workflow/installer changes can break the renderer before any UI
// assertion runs. Validate the actual PR environment before admitting the
// change to main, including changes to this routing policy itself.
const BROWSER_RUNTIME_PATTERNS = [
  /^\.github\/workflows\/(?:ci|qa-nightly|qa-visual-baselines)\.ya?ml$/,
  /^scripts\/(?:install-playwright-ci\.sh|ci-risk-profile\.mjs)$/,
  /^playwright\.config\.[cm]?[jt]s$/,
];
const VISUAL_PATTERNS = [
  ...WEB_UI_PATTERNS,
  // Tenant-scoped web route behavior may also depend on its server-side view models.
  /^apps\/web\/lib\//,
  /^src\/report\/board\//,
];
// Mirrors the vitest coverage `include` set so the coverage gate runs whenever a
// measured source file (or any test/config that affects it) changes.
// Deployment/review domains are independent; these classifications are additive
// to the existing required test, security, KiCad, coverage and release gates.
const SHARED_RUNTIME_PATTERNS = [
  /^\.github\/workflows\//,
  /^(?:package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|toolchain\.json|\.nvmrc)$/,
  /^scripts\//,
  // The cloud TypeScript project extends the root configuration.
  /^tsconfig(?:\.[^/]+)?\.json$/,
  /^vitest(?:\.cloud)?\.config\.[cm]?ts$/,
];
const ENGINE_DOMAIN_PATTERNS = [
  /^src\//,
  /^tests\/(?:unit\/(?:core|rules|kicad|report|cli|multicad|bom|pinmap)\/|fixtures\/projects\/|benchmark\/)/,
];
const CLOUD_DOMAIN_PATTERNS = [
  /^apps\/web\//,
  /^packages\/(?:cloud-core|db|contracts)\//,
  /^deploy\//,
  /^tests\/(?:integration\/|e2e\/|unit\/(?:web|db|cloud)\/)/,
  /^src\/report\//,
];
const INTEGRATIONS_DOMAIN_PATTERNS = [
  /^packages\/(?:mcp-server|plugin-sdk)\//,
  /^src\/(?:action|runner)\//,
  /^tests\/(?:action\/|unit\/(?:action|runner|mcp)\/)/,
  /^examples\/plugin-/,
  /^action\.yml$/,
];

const COVERAGE_PATTERNS = [
  /^src\/(core|rules|bom|pinmap|report|kicad|notifiers)\//,
  /^src\/action\/inputs\.ts$/,
  /^tests\//,
  /^packages\/(cloud-core|contracts|db)\//,
  /^apps\/web\//,
  /^vitest(?:\.cloud)?\.config\.[cm]?ts$/,
  /^scripts\/run-(?:cloud-)?codecov-coverage\.mjs$/,
];

function matchesAny(path, patterns) {
  return patterns.some((pattern) => pattern.test(path));
}

function uniqueCleanFiles(files) {
  return [...new Set(files.map((file) => file.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function isDocsOnlyFile(file) {
  return matchesAny(file, DOCS_PATTERNS);
}

export function classifyChangedFiles(files, options = {}) {
  const eventName = options.eventName ?? process.env.GITHUB_EVENT_NAME ?? "pull_request";
  const forceFull =
    options.forceFull ?? (eventName === "push" || eventName === "schedule" || eventName === "workflow_dispatch");
  const changedFiles = uniqueCleanFiles(files);
  const hasChanges = changedFiles.length > 0;

  const docsChanged =
    forceFull || changedFiles.some((file) => isDocsOnlyFile(file) || matchesAny(file, DOCS_GENERATION_PATTERNS));
  const workflowChanged = forceFull || changedFiles.some((file) => matchesAny(file, WORKFLOW_PATTERNS));
  const dependencyChanged = forceFull || changedFiles.some((file) => matchesAny(file, DEPENDENCY_PATTERNS));
  const buildChanged = forceFull || changedFiles.some((file) => matchesAny(file, BUILD_PATTERNS));
  const actionChanged = forceFull || changedFiles.some((file) => matchesAny(file, ACTION_PATTERNS));
  const kicadChanged = forceFull || changedFiles.some((file) => matchesAny(file, KICAD_PATTERNS));
  const integrationChanged = forceFull || changedFiles.some((file) => matchesAny(file, INTEGRATION_PATTERNS));
  const needsIntegration = forceFull || integrationChanged || kicadChanged || dependencyChanged || workflowChanged;
  const needsKiCad =
    needsIntegration &&
    (forceFull ||
      kicadChanged ||
      dependencyChanged ||
      workflowChanged ||
      changedFiles.some((file) => matchesAny(file, INTEGRATION_PATTERNS) && !databaseOnlyIntegrationFile(file)));
  const ruleChanged = forceFull || changedFiles.some((file) => matchesAny(file, RULE_PATTERNS));
  const parserModelChanged = forceFull || changedFiles.some((file) => matchesAny(file, PARSER_MODEL_PATTERNS));
  const securityChanged = forceFull || changedFiles.some((file) => matchesAny(file, SECURITY_PATTERNS));
  const sastPolicyChanged = forceFull || changedFiles.some((file) => matchesAny(file, SAST_POLICY_PATTERNS));
  const packageChanged = forceFull || changedFiles.some((file) => matchesAny(file, PACKAGE_PATTERNS));
  const pathSensitiveChanged = forceFull || changedFiles.some((file) => matchesAny(file, PATH_PATTERNS));
  const reportChanged = forceFull || changedFiles.some((file) => matchesAny(file, REPORT_PATTERNS));
  const webUiChanged = forceFull || changedFiles.some((file) => matchesAny(file, WEB_UI_PATTERNS));
  const browserRuntimeChanged = forceFull || changedFiles.some((file) => matchesAny(file, BROWSER_RUNTIME_PATTERNS));

  const sharedRuntimeChanged = forceFull || changedFiles.some((file) => matchesAny(file, SHARED_RUNTIME_PATTERNS));
  const engineChanged = sharedRuntimeChanged || changedFiles.some((file) => matchesAny(file, ENGINE_DOMAIN_PATTERNS));
  const cloudChanged = sharedRuntimeChanged || changedFiles.some((file) => matchesAny(file, CLOUD_DOMAIN_PATTERNS));
  const integrationsChanged =
    sharedRuntimeChanged || changedFiles.some((file) => matchesAny(file, INTEGRATIONS_DOMAIN_PATTERNS));

  const docsOnly = hasChanges && !forceFull && changedFiles.every(isDocsOnlyFile);
  const codeChanged =
    forceFull ||
    (!docsOnly && changedFiles.some((file) => matchesAny(file, BUILD_PATTERNS) || matchesAny(file, WORKFLOW_PATTERNS)));
  const releaseCritical = forceFull || packageChanged || dependencyChanged || workflowChanged;
  const coverageCritical = forceFull || changedFiles.some((file) => matchesAny(file, COVERAGE_PATTERNS));
  const mutationCritical =
    forceFull ||
    ruleChanged ||
    parserModelChanged ||
    changedFiles.some((file) => file.startsWith("src/core/") || file === "scripts/check-mutation-thresholds.mjs");

  return {
    // Domain indicators inform release ownership and target one non-required
    // Windows web packaging job; no required CI context uses them to turn off a gate.
    domain_engine: engineChanged,
    domain_cloud: cloudChanged,
    domain_integrations: integrationsChanged,
    needs_web_standalone: cloudChanged,
    changed_files: changedFiles.join(","),
    docs_only: docsOnly,
    code_changed: codeChanged,
    docs_changed: docsChanged,
    workflow_changed: workflowChanged,
    dependency_changed: dependencyChanged,
    build_changed: buildChanged,
    action_changed: actionChanged,
    kicad_changed: kicadChanged,
    rule_changed: ruleChanged,
    security_changed: securityChanged,
    package_changed: packageChanged,
    path_sensitive_changed: pathSensitiveChanged,
    report_changed: reportChanged,
    needs_lint: true,
    needs_typecheck: codeChanged || workflowChanged || dependencyChanged,
    // Many unit tests read docs/ (compatibility matrix, support matrix, docs contracts),
    // so a docs-only change still runs them; otherwise it can merge and turn main red.
    needs_unit: codeChanged || dependencyChanged || docsChanged,
    needs_unit_matrix: forceFull || pathSensitiveChanged || dependencyChanged || workflowChanged,
    needs_integration: needsIntegration,
    needs_kicad: needsKiCad,
    needs_cross_platform: forceFull || pathSensitiveChanged || dependencyChanged,
    needs_action_smoke: forceFull || actionChanged || packageChanged,
    needs_accessibility: forceFull || reportChanged || docsChanged || webUiChanged || browserRuntimeChanged,
    // Screenshot regression tests verify UI rendering, not PR-comment or JSON-only reports.
    // Keep a11y/coverage on report changes, but do not make a non-UI change depend on
    // font/network-sensitive baselines from unrelated pages.
    needs_visual: browserRuntimeChanged || changedFiles.some((file) => matchesAny(file, VISUAL_PATTERNS)),
    needs_build: buildChanged || dependencyChanged || packageChanged,
    needs_dist: packageChanged || actionChanged || buildChanged,
    needs_coverage: coverageCritical,
    needs_mutation: mutationCritical,
    needs_security: releaseCritical || securityChanged,
    needs_sast: forceFull || codeChanged || sastPolicyChanged,
    needs_sbom: forceFull || dependencyChanged || securityChanged,
    needs_docs: docsChanged,
    full_run: forceFull,
  };
}

function serializeGithubOutput(profile) {
  return Object.entries(profile)
    .map(([key, value]) => `${key}=${typeof value === "boolean" ? String(value) : value}`)
    .join("\n");
}

export function readFilesFromArg(inputPath, repositoryRoot = process.cwd()) {
  if (!inputPath || inputPath === "-") {
    return fs.readFileSync(0, "utf8").split(/\r?\n/u);
  }

  const root = fs.realpathSync(repositoryRoot);
  const requested = fs.realpathSync(path.resolve(root, inputPath));
  const relative = path.relative(root, requested);
  if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new TypeError(`Changed-file list is outside the repository root: ${inputPath}`);
  }
  return fs.readFileSync(requested, "utf8").split(/\r?\n/u);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const files = readFilesFromArg(process.argv[2]);
  const profile = classifyChangedFiles(files);
  const output = serializeGithubOutput(profile);
  const summary = [
    "# CI risk profile",
    "",
    `Changed files: ${profile.changed_files || "(none)"}`,
    `Docs only: ${profile.docs_only}`,
    `Engine/CLI changed: ${profile.domain_engine}`,
    `Cloud/control plane changed: ${profile.domain_cloud}`,
    `Integrations/SDK changed: ${profile.domain_integrations}`,
    `Needs Windows web standalone: ${profile.needs_web_standalone}`,
    `Needs unit matrix: ${profile.needs_unit_matrix}`,
    `Needs integration: ${profile.needs_integration}`,
    `Needs KiCad CLI: ${profile.needs_kicad}`,
    `Needs coverage: ${profile.needs_coverage}`,
    `Needs mutation: ${profile.needs_mutation}`,
    `Needs security: ${profile.needs_security}`,
    "",
  ].join("\n");

  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `${output}\n`);
  } else {
    process.stdout.write(`${output}\n`);
  }

  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }
}
