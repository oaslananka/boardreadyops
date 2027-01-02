---
description: "BoardReadyOps dependency update policy: Mend-hosted Renovate is the single routine updater, with configuration gates and generated artifacts."
---

# Dependency Automation

BoardReadyOps uses Renovate as the single source of truth for routine version-update pull requests.

## Execution and canonical owner

- **Mend-hosted Renovate GitHub App is the only dependency updater** for BoardReadyOps, matching the owner's other repositories. Its [Dependency Dashboard #978](https://github.com/oaslananka/boardreadyops/issues/978) is canonical. The former self-hosted dashboard [#196](https://github.com/oaslananka/boardreadyops/issues/196) was closed on October 11, 2026 as a historical duplicate. Use #978 for dependency approvals and current status; do not reopen or create a second dashboard.
- `.github/workflows/renovate.yml` now only validates `renovate.json` when relevant configuration changes; it has **no schedule, manual update dispatch, privileged runner or GH_AUTH_TOKEN access**. The pinned local validator image remains a reproducible, read-only config check.
- Mend's hosted Community plan cannot execute arbitrary repository `postUpgradeTasks`. `renovate.json` therefore does not request unsupported command execution. A two-job repository-owned `renovate-generated` workflow regenerates committed `NOTICE` and `dist` on Mend PRs without giving write credentials to the dependency build.
- The **first** workflow runs on PRs authored by `renovate[bot]` from a same-repo `renovate/` branch, using a read-only `GITHUB_TOKEN`, checkout without persisted credentials, a frozen install with scripts ignored, and the existing tested generation entry point. It publishes a one-day artifact containing only `NOTICE`, both CLI/Action bundles and a SHA-256 manifest bound to the PR head.
- The **second job** checks out the trusted base-branch generation verifier and runs no PR-controlled code: it checks a live open PR's bot identity, repository, `main` base, exact head SHA, and artifact hashes before copying **only three allowlisted output files**. A separate last step uses the preexisting `GH_AUTH_TOKEN` to push back to the original Renovate branch with an optimistic SHA lease. Using this existing credential for a branch update triggers the standard PR checks; no token enters the generation job. If the token is missing, access changes, or the branch advances, the step fails closed. Restrict its account permissions to BoardReadyOps branch/PR writes and rotate if compromised.
- GitHub auto-merge still waits for every required check on an up-to-date branch and for resolved review conversations. Failed generation or provenance validation must **not** be masked by CI skip/continue-on-error or by weakening `verify:dist`/NOTICE correctness checks.
- **Acceptance:** review that the Mend App retains access to BoardReadyOps, no self-hosted writer runs remain scheduled, and the old dashboard remains historical. Prove at least one non-major hosted Renovate PR is updated by `renovate-generated-apply`, passes the regenerated artifact / notice checks on its *new head SHA*, and merges through GitHub auto-merge under existing protection. Do not launch bulk dashboard PRs to manufacture a test.

## Policy layers

`renovate.json` is self-contained. It directly carries the conservative baseline that BoardReadyOps previously inherited from `github>oaslananka/.github:renovate-config`: the Europe/Istanbul timezone, seven-day routine release quarantine, strict internal age filtering, two new PRs per hour, three concurrent PRs, digest pinning, grouped dependency updates, semantic commits, and the Dependency Dashboard.

**Lockfile maintenance is paused; routine Renovate is not.** The October 10 hosted
lockfile-maintenance PR #1039 refreshed 243 package/version identities while removing
217, introduced `is-unsafe@2.0.2` in the standalone Action bundle, and failed two
native CodeQL High alerts. Its `security / gate` correctly rejected the update.
Renovate's full lockfile refresh also cannot enforce `minimumReleaseAge` for each
transitive version; disabling only `lockFileMaintenance` prevents recurring bulk PRs
that bypass the repository's seven-day release quarantine. Targeted patch/minor
updates, the Dependency Dashboard, advisory/vulnerability PRs, and all CI gates
remain enabled. Transitive-only refreshes now require a separately reviewed,
bounded dependency update with the existing locked reproducibility, provenance,
NOTICE, CodeQL and multi-OS acceptance checks; this is a deliberate coverage
tradeoff, not proof that all transitive packages are current. Re-enable scheduled
maintenance only after the Action bundle's upstream alert sources can pass native
CodeQL without suppressions or runtime regressions.

This repository-local baseline replaced an unavailable shared preset after the October 2, 2026 validation failure. It remains authoritative for Mend-hosted package policy without requiring cross-repository token access. The schedule, package managers, protected groups, vulnerability-PR policy and merge routing remain local. Generated files are refreshed by the isolated, repository-owned GitHub Actions flow described above. Generated output, dependency trees, and test fixtures remain excluded from discovery.

## Merge path

Renovate opens one grouped pull request for all non-major updates each Monday morning (Europe/Istanbul) and one for major upgrades on the first day of each month. Major upgrades wait 14 days after release; everything else waits seven. Node.js and pnpm majors are disabled because `toolchain.json` owns the runtime policy.

Every major replacement of a transitive override in `pnpm-workspace.yaml`, plus the root Puppeteer development dependency, requires approval in the canonical Dependency Dashboard before routine PR creation. An override forces a version onto a package that asks for another one, so green checks do not show that its consumer supports the new major. The rule matches the override dependency type rather than a list of selector names, because a list misses every override added after it was written: `effect`, `undici`, `nanoid`, `js-yaml` and `linkify-it` moved to a new major unattended that way. Patch and minor updates remain automatic. Approve majors only after reviewing consumer compatibility, the security floor, the frozen lockfile and applicable functional tests. Vulnerability-alert PRs explicitly remain exempt from dashboard approval, release-age waiting and routine scheduling; all existing scans and merge gates remain authoritative. Existing open incompatible PRs are separate lifecycle decisions: this policy is not proof that the hosted app has closed or deferred them.

Every Renovate pull request uses GitHub auto-merge (`platformAutomerge`). GitHub squash-merges it only after every required `main-standard` check passes on a branch that is up to date with `main`, so each update is tested against the latest `main` before it lands. Renovate rebases its branches when `main` moves; `gitIgnoredAuthors` lets it keep rebasing after `renovate-generated` pushes regenerated `NOTICE` and `dist` files. No merge bot is involved.

To hold a dependency pull request, turn off auto-merge on it in GitHub and add `do-not-merge`. A failing required check also holds it.

GitHub Actions and container references remain digest-pinned and carry the `supply-chain` label. Security vulnerability remediation bypasses the routine schedule and release-age wait, requests the lowest known-safe version, and merges through the same required checks.

## Lockfile updates

Mend-hosted Renovate regenerates `pnpm-lock.yaml` itself. When that step runs out of Node heap, the pull request is still opened with only the manifest change, its frozen install fails, and Renovate does not retry until the branch conflicts, its package files change or someone requests a rebase. `toolSettings.nodeMaxMemory` is set to 2048 MiB, which leaves room for Renovate itself inside the 3 GB Community job.

Other "Artifact update problem" comments are deliberate supply-chain guards, not memory limits: `ERR_PNPM_TRUST_DOWNGRADE` (`trustPolicy: no-downgrade`) and `ERR_PNPM_NO_MATURE_MATCHING_VERSION` (`minimumReleaseAge`). Review the named package; do not relax the policy to turn the check green.

## Pull-request creation

Routine minimum-age waiting is enforced by Renovate's strict internal checks before branch creation. BoardReadyOps CI and generated-file build begin on `pull_request`, not on bare Renovate branches; `prCreation: not-pending` could deadlock before those checks exist, so it remains disabled.

## Files

- `renovate.json` controls project-specific Renovate behavior.
- `.github/workflows/renovate.yml` validates the policy only; Mend hosts the sole dependency updater.
- `.github/workflows/renovate-generated.yml` generates allowlisted artifacts without write permissions.
- `scripts/renovate-generated-artifacts.mjs` is the fail-closed artifact and PR authorization contract.
- The GitHub `main-standard` ruleset is the merge authority; Renovate enables GitHub auto-merge on its pull requests.
- `tests/unit/scripts/security-automation-config.test.ts` prevents accidental weakening of the automation contract.
- Version-update PR configuration must not be duplicated in another dependency updater.

## Last verification

- On November 11, 2026, hosted non-major [PR #1461](https://github.com/oaslananka/boardreadyops/pull/1461) completed a real guarded write-back. [Run 42946004781](https://github.com/oaslananka/boardreadyops/actions/runs/42946004781) pushed generated commit `26639366664800cfab6145dbc28e5f0e5761e308` to the unchanged Renovate branch. The updated head passed required checks and was merged. This confirms the ordinary branch path, not every possible Renovate branch name.
- A November 27 audit reproduced the rejection of valid grouped, advisory-range and scoped-dependency branch names containing parentheses, equals signs or at-signs. Earlier successful apply jobs could skip all actual artifact validation and write-back steps. The authorization helper now accepts these observed characters within the existing narrow Renovate ref namespace, rejects invalid ref components, and still requires matching event and live bot PR identity, repository, branch and SHA. The new local regression tests cover these cases; a naturally eligible hosted grouped PR is still needed to confirm live write-back.
- As of November 27, the dashboard was last updated on November 18, 2026. A successful configuration validation run is not proof of a current hosted updater run. Verify the provider's actual repository access and recent run before declaring the hosted automation healthy.
- On December 21, 2026, the manual merge-queue bot was removed. Renovate pull requests now merge through GitHub auto-merge once the strict `main-standard` checks pass.
- On July 20, 2026, Renovate `43.272.4` completed a full dry-run under Node.js `24.18.0`.
- The repository reported `activated`, `enabled`, and `onboarded`, and Renovate discovered 269 dependencies across npm, GitHub Actions, Dockerfiles, and Docker Compose.
- After the workflow reached `main`, manual workflow run `29767533207` completed both `renovate / validate` and `renovate / run` successfully.
- The authenticated run created Dependency Dashboard issue `#196` and populated pending-approval, awaiting-schedule, status-check, abandoned-dependency, and detected-dependency sections.
- No update branches or pull requests were created outside the configured schedule or approval policy.
- On September 17, 2026, the shared `oaslananka/.github` preset was verified at commit `c44946c82eeb6c5041dbc94f371c55015679cbe0` (`renovate-config.json` blob `6ad5d7c7232908a686a4b9e0404fb30f4d30c2da`).
- On October 2, 2026, scheduled run `36992286708` failed before repository processing because that shared preset could no longer be resolved. BoardReadyOps therefore activated the documented repository-local recovery path instead of widening `GH_AUTH_TOKEN` access to another repository.
- BoardReadyOps implementation PR `#819` merged after the `main` Ruleset conditions, including `ci / risk-profile` and `security / gate`, were satisfied.
- Post-merge manual Renovate workflow run `35251461740` ran against merge commit `6e5a7b020a335a19b57ec251969d4dd8f84efa20`; both `renovate / validate` and `renovate / run` completed successfully.
- Dependency Dashboard `#196` updated at `2026-09-17T17:16:35Z`. No Renovate or Dependabot PR remained open after the run; routine developer-tooling, type-definition, and lockfile updates were awaiting their schedule while major updates remained pending approval.

## Operations

1. Confirm the repository-local conservative baseline remains present in `renovate.json`; do not reintroduce an external preset dependency without a separately verified availability and credential contract.
2. Run `corepack pnpm run renovate:validate` after policy changes.
3. Confirm `security-automation-config.test.ts` and `merge-gates.test.ts` pass.
4. Confirm Renovate pull requests show GitHub auto-merge as enabled.
5. Confirm the PR receives the repository's required Ruleset checks and that review conversations are resolved.
6. If a dependency pull request must wait, turn off its auto-merge and add `do-not-merge`; re-enable auto-merge when it may land.
7. Confirm Mend-hosted Renovate updates canonical dashboard #978; the repository workflow is validation-only and must never run a second Renovate writer.
8. Rotate `GH_AUTH_TOKEN` immediately if its owner or permissions change unexpectedly and verify restricted regenerated-file branch updates still work.
