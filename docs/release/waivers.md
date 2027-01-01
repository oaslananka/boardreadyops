---
title: "Waivers and Approvals"
description: "Waivers accept a BoardReadyOps finding with an owner and reason: active, expired, and stale (fingerprint-scoped, no longer matching) waivers explained."
---

# Waivers and Approvals

Waivers formalize accepted release findings: each waiver records who approved it, why, and (optionally) when it expires. Unlike ad-hoc [suppressions](../configuration.md), a waiver always carries an owner and a reason, and an expired waiver is surfaced rather than silently honored.

## Configuration

Add a `waivers` list to `boardreadyops.yml`. `rule`, `owner`, and `reason` are required and validated by the configuration schema. Add `approvedBy` and `evidence` when the waiver represents a release risk decision rather than a short-lived local exception.

```yaml
version: 1
waivers:
  - rule: bom.missing-mpn
    owner: alice@example.com
    reason: Sole-source part approved by procurement for this build.
    expires: 2026-12-31 # optional YYYY-MM-DD
  - rule: design.clearance
    project: boards/main
    fingerprint: 0f1e2d... # optional, scope to one finding
    owner: bob@example.com
    reason: Documented exception, waiting on layout revision.
```

A waiver matches a finding by `rule`, optionally narrowed by `fingerprint` and `project`.

## Active and expired waivers

- **Active** waivers (no expiry, or an expiry on/after the run date) mark their matching findings as suppressed, so they do not block the release or lower the readiness score.
- **Expired** waivers (expiry before the run date) do **not** suppress anything — the finding resurfaces — and the waiver is reported as expired so it can be renewed or removed.
- **Stale** waivers are active, fingerprint-scoped waivers that no longer match any finding. They stay visible in reports so teams can remove obsolete risk acceptances after the board or rule changed.

### What is a stale waiver?

A stale waiver is an active (unexpired) waiver with a `fingerprint` that matched no finding in the current run. BoardReadyOps keeps it in the report instead of silently dropping it, because the accepted risk it records may no longer describe the board:

- the finding was fixed or removed, or the rule no longer reports it;
- the finding changed, so its fingerprint changed; or
- a `project` scope on the waiver no longer includes the finding.

Only fingerprint-scoped waivers can be stale: a waiver without a `fingerprint` matches by rule (and its optional `project` scope) and is never counted as stale, and an expired waiver is reported as expired rather than stale. Remove a stale waiver, or update its fingerprint and reason if the risk still applies; the [`forbid-stale-waivers`](policy-engine.md) policy rule fails while any stale waiver remains.

Both lists, with each waiver's owner, reason, expiry, and matched-finding count, are attached to the run result under `waivers` and shown in the [HTML release dashboard](../reports/html.md).

## Policy integration

Use waiver policy rules to block releases when governance evidence is no longer valid:

```yaml
policy:
  enforce: true
  rules:
    - id: no-expired-waivers
      type: forbid-expired-waivers
    - id: no-stale-waivers
      type: forbid-stale-waivers
```
