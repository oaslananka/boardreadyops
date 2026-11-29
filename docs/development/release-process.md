# Release Process

BoardReadyOps releases are expected to be repeatable, documented, and auditable.

## Release channels

- npm package: `boardreadyops`.
- GitHub release: version tag plus binary assets, checksums, and SBOM.
- GitHub Action: pinned commit/tag usage through `action.yml` and committed dist.
- Container image: full runtime image with KiCad CLI when published.

## Release preparation and publication

The `release-please` workflow is a daily preparation-only job (06:37 Europe/Istanbul)
and can also be run manually to refresh the version PR. It cannot publish a GitHub
Release or tag. Review the release PR, wait for successful required and supplemental
checks, and intentionally merge it before manually running the input-free
**Actions → Publish Release → Run workflow (main)**. This owner-only workflow
creates the immutable tag and release, then dispatches existing `publish-npm`
Trusted Publishing. No `main` push, schedule, or release PR merge launches
publication automatically. A held release PR must not be merged or published.

## Recovering a superseded, unpublished release

If a merged release PR is intentionally superseded before publication, first verify
that its version is absent from Git tags, GitHub Releases and npm. Never mark it
as published or create a tag for obsolete source merely to unblock automation.
Use a reviewed recovery PR to set Release Please's temporary `last-release-sha`
to the last genuinely published commit and `release-as` to the next unused
version. Preserve the old PR as history and correct the changelog so it does
not present the abandoned version as a published release.

After the recovery PR merges, remove the superseded PR's
`autorelease: pending` label and rerun the preparation-only workflow. Inspect
the new release PR's notes against the last published tag, correct any compare
link to the abandoned version, and verify that all required corrections are
included in its exact source. Once the notes include the superseded changes,
remove the temporary changelog notice and regenerate release history. Remove both temporary
overrides in the new release PR before merging it; do not rerun preparation
after removing them until the candidate is merged and published. Publication
fails closed while recovery overrides remain. If any check fails or the
candidate is incorrect, keep publication on hold.

See [Release Please recovery options](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md#configfile).

## Pre-release validation

Before creating or publishing a release, validate the same gates used by release automation:

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm run verify
corepack pnpm run verify:release-channels
corepack pnpm run verify:clean-tree
npm pack --dry-run --json
```

The release package dry run must confirm that the npm tarball includes `package.json`, `README.md`,
`LICENSE`, `NOTICE`, `SECURITY.md`, `action.yml`, `dist/cli/index.cjs`, and `dist/action/index.cjs`.

## Versioning

Use Semantic Versioning. Release-please owns version bumps and changelog updates.
Manual release changes must update `package.json`, `.release-please-manifest.json`,
`src/generated/version.ts`, and release documentation only through the supported
release flow.

## Artifacts

Release artifacts should include:

- npm package with provenance.
- GitHub release notes.
- Binary assets when supported.
- `SHA256SUMS`.
- SBOM.
- Artifact attestations when supported by the workflow.

## Post-release verification

Verify npm, GitHub release, tags, checksums, and documentation references after
publishing. Record gaps in `docs/release/channel-verification.md`.
