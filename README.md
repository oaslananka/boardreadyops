<div align="center">

# BoardReadyOps

[![CI](https://github.com/oaslananka/boardreadyops/actions/workflows/ci.yml/badge.svg)](https://github.com/oaslananka/boardreadyops/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/boardreadyops)](https://www.npmjs.com/package/boardreadyops)
[![GitHub Marketplace](https://img.shields.io/badge/Marketplace-BoardReadyOps-blue?logo=github)](https://github.com/marketplace/actions/boardreadyops)
[![License](https://img.shields.io/badge/license-AGPL--3.0--only-blue)](LICENSE)

</div>

BoardReadyOps tells you what is wrong with a KiCad board before you order it, where it is on the board, and how to fix it.

![Board report of the open-source RoyalBlue54L Feather: the board between two rulers, with the list of problems beside it](docs/assets/board-report.webp)

In a folder with a KiCad project:

```bash
npx boardreadyops
```

It checks the project, shows the result on one screen and opens the report in your browser. It needs no configuration file, changes nothing in the project and keeps your design files on your computer. See [One command](docs/cli.md#one-command). You need Node.js 24; for DRC, ERC and the drawing of the board you also need [KiCad](docs/support-matrix.md).

You can [try the report of the board above](https://boardreadyops.com/demo/royalblue54l-report.html) without installing anything. The board is [RoyalBlue54L Feather](https://github.com/LordsBoards/RoyalBlue54L-Feather-Hardware) by LordsBoards, CERN-OHL-P-2.0 ([details](docs/credits/royalblue54l-preview.md)).

## What it checks

- KiCad DRC and ERC results, in plain words with a concrete next step. Violations that you excluded in KiCad are listed as notes and block nothing.
- The bill of materials: missing part numbers, lifecycle, DNP and variant consistency, footprint mismatches.
- Pin maps against the schematic.
- Manufacturing files: Gerber, drill, placement, notes and layer stackup.
- The board outline, copper balance, and the release metadata of the project.

## What it does not check

- It does not replace KiCad DRC and ERC; it runs them. Without KiCad the other checks run and the result names what did not.
- It does not simulate the circuit and does not verify impedance.
- A clean result is not an approval by a manufacturer and does not prove that the board will work.
- Some findings can be deliberate choices of the designer. You decide.

## Order package

```bash
boardreadyops order . --for jlcpcb
```

It checks the board and then writes one ZIP with the Gerber, drill, BOM and placement files and a summary. Nothing is written when a problem blocks the order or the exported files do not agree with the board. `pcbway` and `generic` are the other targets; KiCad 10 or newer is needed. See [the command reference](docs/cli.md).

## While you work

- `boardreadyops run . --watch` keeps a live report open and checks again after every save. See [Watch a project](docs/cli.md#watch-a-project).
- The [KiCad plugin](docs/how-to/kicad-plugin.md) adds a **Check board** button to the PCB editor.

## GitHub Action

```yaml
name: BoardReadyOps

on:
  pull_request:
  push:
    branches: [main]

jobs:
  boardreadyops:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      pull-requests: write
      security-events: write
    steps:
      - uses: actions/checkout@de0fac2e4500dabe0009e67214ff5f5447ce83dd # v6.0.2
      - uses: oaslananka/boardreadyops@6ceccacf906676c221f80b75080667b918189795 # v1.75.0
        with:
          config: boardreadyops.yml
          mode: enforce
          fail-on: high
```

The examples pin a reviewed release commit for reproducibility.
Historical shortened Git tags such as `v1` are immutable, not an automatic update channel.
Select a newer reviewed full release tag or commit SHA to upgrade.

SARIF upload requires `security-events: write`. Pull request comments require `pull-requests: write`.

Use the full container action when a workflow should carry KiCad CLI inside the
BoardReadyOps runtime instead of installing KiCad separately:

```yaml
      - uses: oaslananka/boardreadyops/apps/container@6ceccacf906676c221f80b75080667b918189795 # v1.75.0
        with:
          config: boardreadyops.yml
          require-kicad: "true"
          mode: enforce
```

The pinned container Action fixes its metadata, not its moving GHCR image
alias. For immutable image bytes in direct container runs, select a verified
version and digest from [Container Action documentation](docs/github-action.md).

The same image can run as a CLI:

```bash
docker run --rm ghcr.io/oaslananka/boardreadyops-full:v1 --help
```

The `v1` and `latest` container tags resolve to the most recent release
image. Check the [release channel verification](docs/release/channel-verification.md)
for the current digest and manifest list.

## Installation

```bash
npm i -g boardreadyops
```

**Repository-prepared version:** `boardreadyops@1.76.1`. This is the package version
in this source revision, **not evidence that it has been published**.
Check [npm](https://www.npmjs.com/package/boardreadyops) and
[GitHub Releases](https://github.com/oaslananka/boardreadyops/releases) for the
latest publicly available version. Verify the selected release's binaries,
`SHA256SUMS`, SBOM, and runtime compatibility before installation. See
[release channel verification](docs/release/channel-verification.md)
for historical verified snapshots and outstanding follow-ups.

## Runtime Support

BoardReadyOps supports **Node.js 24 LTS only**. Earlier Node major versions
are no longer supported or CI-tested. Node.js 26 has entered upstream LTS,
but remains **unvalidated and unsupported** in engines.node and CI until the
dependency and cross-platform validation is completed.

KiCad CLI compatibility is CI-tested on KiCad 10.0, with 10.0.8 as the latest
verified patch (native CLI netlist and PCB DRC smoke on 2026-11-03). KiCad 11.x
is supported: KiCad 11.0.0-rc1 on Linux was locally verified with
`review footprint-diff` and `release archive`, but it is not yet recommended or
CI-tested. KiCad 9.0 remains the minimum supported line but is upstream EOL and no longer CI-tested. The machine-readable policy and generated support table
live in [docs/support-matrix.md](docs/support-matrix.md).

### Install Via Script

Linux and macOS release binaries are installed with the checksum-verifying shell
installer when the selected GitHub Release includes the matching binary asset
and `SHA256SUMS`:

```bash
curl -fsSL https://raw.githubusercontent.com/oaslananka/boardreadyops/main/install.sh | sh
```

Windows x64 release binaries use the same release asset and checksum flow:

```powershell
irm https://raw.githubusercontent.com/oaslananka/boardreadyops/main/install.ps1 | iex
```

The installers download the release asset plus `SHA256SUMS` before placing
`boardreadyops` on the local command path. Binary asset availability depends on
the release; check the [latest release](https://github.com/oaslananka/boardreadyops/releases/latest)
for the current asset matrix. A Homebrew
formula template for the same binary assets lives at `Formula/boardreadyops.rb`;
it is populated with published macOS and Linux checksums from `SHA256SUMS`.
The installers have been verified against the latest release which includes
the full binary matrix, `SHA256SUMS`, and SBOM. Tap publication remains a
maintainer follow-up.

## Configuration

Create `boardreadyops.yml`:

```yaml
version: 1
mode: warn
projects:
  - path: .
    pinmap: firmware/pins.yml
    bom: bom/board.csv
    variants:
      - name: production
        bom: bom/prod.csv
rules:
  bom.missing-mpn:
    enabled: true
    severity: high
    ignore-refs: ["TP*", "FID*"]
  bom.variant-consistency:
    enabled: true
  manufacturing.jobset-outputs:
    enabled: true
  manufacturing.outputs-present:
    enabled: true
    required: [gerber, drill, position, pdf]
fail-on: high
report:
  sarif: build/boardreadyops.sarif.json
  json: build/boardreadyops.findings.json
  markdown: build/boardreadyops.report.md
  html: build/boardreadyops.report.html
```

The config schema is committed at `schemas/config.schema.json`.

## CLI

```bash
boardreadyops run --json build/findings.json --sarif build/findings.sarif.json .
boardreadyops check .
boardreadyops check manufacturing.jobset-outputs .
boardreadyops plan . --format json
boardreadyops doctor
boardreadyops schema config
```


`boardreadyops plan` is the machine-readable workflow for coding and hardware agents. It emits JSON actions with finding evidence, fix steps, safe-auto-fix flags, and verification commands so agents can repair KiCad, BOM, pinmap, manufacturing-output, or release metadata issues without scraping human reports. See [Agent Planning Output](docs/agent-planning.md).

The npm package exposes the `boardreadyops` binary from the committed CLI bundle in `dist/cli/index.cjs`.

## Reproducible demos

Explore the checked-in [golden demo source](examples/golden-demo/README.md) before connecting a repository.
The [broken board](examples/golden-demo/broken) has five findings and blocks release;
the [fixed board](examples/golden-demo/fixed) resolves them.

```bash
boardreadyops run examples/golden-demo/broken
boardreadyops run examples/golden-demo/fixed
```

These are reproducible source fixtures, not externally hosted pull requests. See the
[golden demo walkthrough](docs/golden-demo.md) for the expected evidence and decisions.

## Release evidence

For teams that need a record of a release, BoardReadyOps can also generate the manufacturing files, package findings and checksums into an evidence bundle, sign it when a key is configured, and prepare a handoff package. Checksums alone do not prove that the exported files came from the reviewed commit.

- [Release bundles](docs/release/evidence-bundles.md) and the [source-to-export provenance contract](docs/release/source-export-provenance-contract.md)
- [Using it together with KiBot](docs/integrations/kibot.md)
- [Command reference](docs/cli.md)

## Local Development

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm run lint
corepack pnpm run typecheck
corepack pnpm run test
corepack pnpm run build
corepack pnpm run verify:dist
corepack pnpm run docs
```

The repository intentionally versions `dist/action/index.cjs` and `dist/cli/index.cjs` so the GitHub Action and npm package can run without a consumer build step.

## Links

- [Documentation](https://docs.boardreadyops.com) and [roadmap](https://github.com/oaslananka/boardreadyops/issues/758)
- [Support](SUPPORT.md), [issues](https://github.com/oaslananka/boardreadyops/issues) and [security advisories](https://github.com/oaslananka/boardreadyops/security/advisories/new)
- [Governance](GOVERNANCE.md), [repository maturity](docs/repo-maturity-report.md) and [OpenSSF evidence](docs/openssf-evidence.md)
- Sponsor: [GitHub Sponsors](https://github.com/sponsors/oaslananka) or [Buy Me a Coffee](https://www.buymeacoffee.com/oaslananka)

## License

Current project-authored source is licensed under [GNU AGPL v3.0](LICENSE), which permits commercial use under its terms. See [Licensing](LICENSING.md) for third-party and historical notices.

Third-party notices are generated in `NOTICE`. The full container image redistributes KiCad under its applicable GPL terms and preserves the KiCad license text inside the image.
