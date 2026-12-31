---
description: "Configure BoardReadyOps rule profiles, release modes, baselines, and suppressions in boardreadyops.yml for local runs and CI."
---

# Configuration

The primary configuration file is `boardreadyops.yml`. The loader also accepts `.boardreadyops.yml` and `boardreadyops.yaml` for repository conventions that already use those forms.

## Rule profiles

BoardReadyOps resolves one named rule profile for every run. JSON output includes `ruleProfile` metadata for both profiles. In Markdown, HTML, pull-request review, and terminal output, the `first-run` profile adds this notice: "No configuration file found. Missing part numbers and release files are listed as next steps and do not block. Add boardreadyops.yml (`boardreadyops init`) for the strict checks." The `standard` profile does not add a profile line or notice to those human-facing outputs.

| Profile | When it is used | Behavior |
| --- | --- | --- |
| `first-run` (`First-run default`) | No configuration file is loaded, or the file says `ruleProfile: first-run`; in both cases no release mode is set | Treats missing part numbers and release gaps as next steps instead of blockers |
| `standard` (`Standard`) | A configuration file is loaded without `ruleProfile: first-run`, a release mode is set, or `release prepare`, `release pack`, or `release diff` runs | Preserves the configured strict rule severities and per-row findings |

The `first-run` default profile is intended for zero-configuration evaluation of a clean KiCad project. It checks the default fabrication outputs (`gerber`, `drill`, `position`, and `bom`). It downgrades only missing required manufacturing outputs to severity `info` next steps (stale outputs keep their configured severity), missing `manufacturing.package-completeness` categories to `info`, a missing `release.artifact-provenance` manifest (`details.status` equal to `missing`) to `info` (stale, modified, and failed verification findings keep their configured severity), and missing fabrication notes, changelog, and PCB revision findings to `info`. Missing MPNs are grouped into one severity `low` finding per project, with a stable per-project fingerprint, a naturally sorted sanitized reference list in `details.references` (capped at 200), and `details.total` holding the full unique count. All other findings, including KiCad DRC/ERC diagnostics, open board outlines, duplicate references, and footprint or BOM conflicts, keep their rule severity.

Add a configuration file or pass `--release-mode pilot` or `--release-mode production` to use the `standard` profile. `ruleProfile: first-run` keeps the first-run checks in a configuration file, for example one that only accepts some findings; a `releaseMode` in the file or on the command line overrides it. `boardreadyops release prepare`, `boardreadyops release pack`, and `boardreadyops release diff` always use the `standard` profile so release validation does not silently relax existing checks.

## Hosted setup presets

The `/setup` preview and operator setup API provide three selectable versioned starting points:

| Preset | Intended use | Release mode | Default failure threshold |
| --- | --- | --- | --- |
| Open-source hardware | Reproducible community releases and component traceability | `pilot` | `high` |
| Prototype fabrication | First-build safeguards with lower manufacturing-document overhead | `prototype` | `high` |
| Production release | Strict fabrication, supply-chain, manufacturing, and release evidence | `production` | `medium` |

`contract-design` remains a recognized historical preset ID so existing setup revisions keep their provenance, but it is not selectable for new setup changes. Its generated policy was semantically identical to Production release; it will stay hidden until a handoff preset has distinct evidence, approval, or release behavior.

The generated YAML is a reviewable starting point, not a hidden server-side policy. Commit it through the repository's normal branch protections. Changing the selected preset creates a new append-only setup revision; existing runs keep the setup revision captured when they were accepted.

```yaml
version: 1
mode: warn
plugins:
  - "@boardreadyops/plugin-example"
  - "./local-rules/custom-fab-check.js"
projects:
  - path: .
rules:
  bom.missing-mpn:
    enabled: true
  manufacturing.outputs-present:
    required: [gerber, drill, position, bom]
    patterns:
      gerber: ["**/release/**/*.gbr"]
fail-on: high
report:
  json: build/boardreadyops.findings.json
  sarif: build/boardreadyops.sarif.json
  markdown: build/boardreadyops.report.md
  html: build/boardreadyops.report.html
fix:
  allow: [bom.missing-mpn, release.version-format, release.changelog-present, manufacturing.fab-notes]
notifiers:
  slack:
    enabled: true
    webhookEnv: SLACK_WEBHOOK_URL
    minSeverity: high
```

`projects` entries add project-local settings for a discovered KiCad project. They do not narrow discovery: BoardReadyOps checks every `.kicad_pro` under the workspace unless the CLI receives `--project`.

Project entries may override `mode`, rule settings, BOMs, pinmaps, and variants for the matching project directory or `.kicad_pro` file.

```yaml
version: 1
projects:
  - path: hardware/mainboard
    rules:
      manufacturing.outputs-present:
        severity: critical
  - path: hardware/prototype
    mode: warn
    bom: hardware/prototype/bom.csv
```

See [Multi-project Workspaces](multi-project.md) for filtering, concurrency, and report attribution examples.

Use `plugins` to load third-party extensions by package name or local JavaScript path. BoardReadyOps also auto-discovers installed packages named `@boardreadyops/plugin-*` or `boardreadyops-plugin-*`, plus `./local-rules/*.js`. See [Plugin SDK](plugin-sdk.md) for the SDK contract, naming convention, and trust boundary.

Use `gates` when event-specific enforcement needs stricter requirements than the repository default:

```yaml
version: 1
fail-on: high
gates:
  pull_request:
    fail-on: critical
    require: []
  main:
    fail-on: high
    require: [clean-drc, clean-erc]
  release:
    fail-on: medium
    require: [clean-drc, clean-erc, gerber, drill, position, bom, changelog, tagged-release, no-eol-components]
```

Selecting a configured gate runs in enforce mode and uses that gate's `fail-on` threshold. A selected gate must exist in the config. Its required checks keep their backing rules enabled and selected even when the base rule config or CLI rule filters would skip them.

Gate manufacturing output requirements feed the existing `manufacturing.outputs-present` rule so missing `gerber`, `drill`, `position`, and `bom` outputs surface as findings before the gate requirement fails.

## Reports

Use the `report` block to write deterministic artifacts under the repository root. `json`, `sarif`, `markdown`, `html`, and `junit` accept relative paths; setting a key to `false` disables that configured report.

```yaml
version: 1
report:
  json: build/boardreadyops.findings.json
  sarif: build/boardreadyops.sarif.json
  markdown: build/boardreadyops.report.md
  html: build/boardreadyops.report.html
  junit: build/boardreadyops.junit.xml
```

HTML reports are standalone files with embedded CSS and filtering JavaScript, so they can be shared without publishing additional assets.

## Fixes

Use the `fix` block to limit which safe automated fixes `boardreadyops fix` may apply. When the block is absent, the command allows the built-in safe categories. When `allow` is present, only listed rule IDs may be changed, and `--rule` can narrow that set for one invocation.

```yaml
version: 1
fix:
  allow:
    - bom.missing-mpn
    - release.changelog-present
    - release.version-format
    - release.revision-set
    - manufacturing.fab-notes
```

`bom.dnp-consistency` is intentionally not an auto-applied fix because changing DNP state can affect assembly intent. The fix command reports those mismatches as skipped findings so they remain visible for review.

## Notifiers

Use the `notifiers` block to send run summaries to chat or email after the pipeline has produced findings. Notifiers are best-effort: unavailable credentials, severity filters, and delivery failures never change the run result or block CI.

```yaml
version: 1
notifiers:
  slack:
    enabled: true
    webhookEnv: SLACK_WEBHOOK_URL
    minSeverity: high
  teams:
    enabled: false
    webhookEnv: TEAMS_WEBHOOK_URL
  telegram:
    enabled: true
    botTokenEnv: TG_BOT_TOKEN
    chatId: "-1001234567890"
    minSeverity: medium
  discord:
    enabled: false
    webhookEnv: DISCORD_WEBHOOK_URL
  email:
    enabled: false
    smtpEnv: SMTP_URL
    from: boardreadyops@example.com
    recipients: ["lead@example.com"]
    minSeverity: critical
```

Secrets are referenced by environment variable name only. Do not put webhook URLs, bot tokens, or SMTP credentials directly in `boardreadyops.yml`; the schema rejects inline webhook values and the logger redacts token-like fields.

`minSeverity` accepts `critical`, `high`, `medium`, `low`, or `info`. A notifier whose configured environment variable is absent is skipped. Slack, Teams, Discord, and Telegram use HTTP endpoints; email uses `smtp://` or `smtps://` from `smtpEnv`.

## Suppressions

Use scoped suppressions for intentional findings. A suppression must name the rule and a reason. Optional matchers narrow it to a project path, designator reference, or stable finding fingerprint. Expired suppressions no longer change the run result.

```yaml
version: 1
suppressions:
  - rule: manufacturing.outputs-present
    project: hardware/prototype
    reason: Prototype fab outputs are not published.
    expires: 2026-10-01
  - rule: bom.lifecycle
    refs: [U3]
    reason: Replacement is scheduled for the next board spin.
  - rule: bom.eol-detection
    fingerprint: 9a0d60335af2f2904487cfd351470858e083064dcd833bbff3a6a641c5924887
    reason: Approved component exception.
```

Suppressed findings stay in JSON reports with `suppressed: true`. They remain auditable, but `fail-on` only counts unsuppressed findings.

## Baselines

A baseline lets CI fail only on new findings while an existing board is being cleaned up.

```yaml
version: 1
baseline:
  file: .boardreadyops-baseline.json
  mode: new-only
```

`mode: new-only` marks findings already present in the baseline as suppressed for thresholding. `mode: all` keeps the baseline file available for CLI diff and prune operations without changing pipeline failure behavior.
