# Governance

BoardReadyOps is currently maintained as a single-maintainer project. This file
defines how changes land, how decisions are recorded, and what repository
protections are expected before stable releases.

## Decision Making

- GitHub Issues and GitHub Pull Requests are the public source of truth for contribution intake, review state, and user-visible work tracking.
- GitHub is used for code, branches, pull requests, and CI results.
- Architectural decisions are recorded as ADRs under `docs/architecture/adr/`.
- Public contract changes must update the matching docs, schemas, examples, and
  validation commands in the same pull request.
- Release automation is handled by release-please. Release-please pull requests
  are read-only for code agents unless the maintainer explicitly takes release
  action.

When a decision changes CLI behavior, Action inputs, report schemas, rule
semantics, security posture, or release mechanics, add or update an ADR instead
of relying only on a pull request comment.

## Maintainer Responsibilities

The maintainer is responsible for:

- Triaging the public GitHub issue and pull request queues and maintaining any optional internal tracking mappings.
- Reviewing roadmap scope, breaking changes, and user-facing contracts.
- Maintaining CODEOWNERS, CI requirements, branch protection, release
  configuration, and package ownership.
- Triaging security reports and dependency alerts.
- Keeping generated docs, bundles, notices, and schemas in sync with source
  changes.

Automation can run validation and apply routing labels, but merges require the
maintainer decision described below; the maintainer also owns policy decisions and
external GitHub settings.

## Maintainer Tracking Overlay

Maintainers may associate a Linear `BOARD-*` identifier or another private tracker identifier with a GitHub issue or pull request as optional maintainer metadata. Internal automation may consume that mapping, but external contributors are never required to access a private tracker, know an internal identifier, or use tracker-specific branch names.

Public contribution status, discussion, review, and CI evidence remain on GitHub. Do not copy private planning data or internal operational records into public issues or pull requests merely to preserve an internal mapping.

## Review Model

Every pull request targeting `main` must pass the required CI gates. Because the
repository currently has one maintainer, the branch ruleset enforces zero
required human approvals. All review conversations must still be resolved before
merge. GitHub Rulesets are the merge authority, and a maintainer makes an explicit maintainer
merge decision after the required checks pass. Renovate dependency pull requests
merge through GitHub auto-merge once every required check passes on an
up-to-date branch; it never bypasses GitHub Rulesets. `manual-review`
and `do-not-merge` remain explicit hold signals and must be cleared before a
pull request merges; to hold a dependency pull request, also turn off its
auto-merge.

When a second trusted maintainer with repository write access is onboarded,
revisit this policy and consider requiring one independent approval. Until then,
requiring the sole author to obtain an impossible independent review would block
normal maintenance without adding a real control.

Only the repository owner retains a PR-only emergency bypass for exceptional
ruleset or CI infrastructure failures; it does not permit direct pushes to
`main`. Use the bypass only when delaying a material security, release, or
availability fix is riskier than proceeding. Only the owner acting manually
in the GitHub UI may exercise it; agents and automation must never use this bypass. The pull request must have all
available checks green, carry `manual-review`, and document the reason, scope,
and rollback plan. Record a retrospective review within two business days and
open follow-up issues for any findings.

Release Please, Renovate, and other automation may create and update pull
requests. They are subject to the same GitHub Ruleset checks and resolved-
conversation requirements as human-authored pull requests. Renovate pull
requests merge through GitHub auto-merge; other automation still requires an
explicit maintainer decision. Maintainers use `manual-review` or `do-not-merge` to hold a pull request
until the relevant exception or review is cleared.

## CODEOWNERS

The repository has `.github/CODEOWNERS`, which currently assigns all files to
`@oaslananka`. GitHub supports CODEOWNERS files in `.github/`, repository root,
or `docs/`; if multiple files exist, GitHub uses the first match in that order.

Policy:

- Keep exactly one active CODEOWNERS file unless the maintainer intentionally
  changes ownership layout.
- Include ownership for governance and repository settings files.
- CODEOWNERS review is not required while the only code owner is also the sole
  maintainer, because it would not create an independent review path. Revisit
  this setting when a second maintainer or security owner is added.
- Do not use CODEOWNERS as a substitute for CI or branch protection.

## Branch And Merge Policy

`main` is the integration branch. Contributors and agents should work from
short-lived branches and open pull requests back to `main`.

Required policy:

- No force-push to `main`.
- No deletion of `main`.
- No direct pushes to `main`; emergency changes still use a pull request and
  the documented PR-only bypass.
- Squash merge is the normal merge method.
- Delete topic branches after merge.
- Keep each pull request focused on one coherent change; reference a related GitHub issue when one exists, or provide a concise rationale when no issue is required.
- Release, tag, and package-publish actions are maintainer-owned.

## Branch Protection

The committed repository ruleset at `.github/rulesets/main.json` describes the
intended `main-standard` policy for the default branch. GitHub's live ruleset
enforces zero human approvals while the project is single-maintainer, resolved
review conversations, ten strict status checks, linear history, and squash-only
merging. The repository owner alone retains a PR-only emergency bypass. The
committed stale-review dismissal requirement is stronger than the live setting
verified on 2026-11-27; this difference is explicitly reported until reconciled.
GitHub auto-merge never bypasses ruleset enforcement.

Check the existing ruleset without writing from an authenticated administrator context:

```bash
scripts/setup-branch-protection.sh oaslananka/boardreadyops main-standard
```

See [Branch Protection](docs/branch-protection.md) for the bounded, explicit
`--apply` operation and manual handling of unexpected drift.

Verify the live configuration with:

```bash
gh api repos/oaslananka/boardreadyops/rulesets
```

Ruleset changes must land in the repository before the live setting is updated,
then the live response must be compared with the committed JSON.
