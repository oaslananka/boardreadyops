---
description: "Check a KiCad board before ordering with BoardReadyOps: locate each finding on the board and open a self-contained HTML report."
---

# BoardReadyOps

BoardReadyOps tells you what is wrong with a KiCad board before you order it, where it is on the board, and how to fix it.

![Board report of the open-source RoyalBlue54L Feather: the board between two rulers, with the list of problems beside it](assets/board-report.webp)

In a folder with a KiCad project:

```bash
npx boardreadyops
```

It checks the project and opens the [board report](reports/html.md) in your browser. It needs no configuration file and changes nothing in the project. See [One command](cli.md#one-command). The picture is the report of [RoyalBlue54L Feather](https://github.com/LordsBoards/RoyalBlue54L-Feather-Hardware) by LordsBoards (CERN-OHL-P-2.0); you can [open it](https://boardreadyops.com/demo/royalblue54l-report.html). A report is not a manufacturing approval.

---

## What BoardReadyOps Does (and Doesn't) Do

- **Does NOT replace KiCad DRC/ERC**: BoardReadyOps incorporates native `kicad-cli` DRC/ERC outputs and adds higher-order design preflight, BOM lifecycle intelligence, footprint verification, and pin contract checks.
- **Does NOT have to replace KiBot**: Works standalone or alongside KiBot/artifact automation tools. BoardReadyOps focuses on policy-as-code enforcement, exact PR change impact, explainable release risk, time-bounded waivers, signed evidence bundles, and manufacturer handoff packages.
- **Zero-Trust & Local-First**: Private designs, source files, and proprietary schematics remain in your local workspace or GitHub runner. No source code is uploaded to external clouds.

---

## 4 Ways to Get Started

| Path | Description | Typical Use Case |
| :--- | :--- | :--- |
| **[Local First Check](quickstart.md#path-a-local-first-check)** | Run `boardreadyops check . --fail-on never` locally. | Desktop engineers validating before git commit. |
| **[GitHub PR Gate](quickstart.md#path-b-github-pr-gate)** | Add GitHub Action with sticky review comments & SARIF. | Engineering teams enforcing review policies on PRs. |
| **[Manufacturer Handoff](quickstart.md#path-c-manufacturer-handoff)** | Generate JLCPCB / PCBWay / OSH Park zip packages. | Releasing production gerbers & BOM to fab houses. |
| **[Private / Air-Gapped](quickstart.md#path-d-private-local-only-first-check)** | Run `boardreadyops check . --fail-on never` in an isolated environment. | High-security, defense, or on-premise hardware teams. |

---

## Core Capabilities

1. **Hardware Change Impact**: Deterministically analyzes what changed between the PR base SHA and head SHA across readiness, findings, BOM items, and manufacturing outputs.
2. **Policy as Code & Governance**: Define release gates per environment (`prototype`, `pilot`, `production`) with enforceable severity thresholds and audit logs.
3. **Time-Bounded Waivers**: Temporary risk acceptance with mandatory owners, rationale, and expiration dates. Expired waivers automatically block releases.
4. **Release Evidence Bundles**: Package findings and checksums for a release, and sign the manifest with an Ed25519 key when one is configured.
5. **Manufacturer Profiles**: Preconfigured rules and handoff templates for JLCPCB, PCBWay, and OSH Park.

---

## Documentation Navigation

- **Getting Started**: [Quickstart](quickstart.md) · [Installation](install.md) · [Golden Demo](golden-demo.md)
- **Execution Surfaces**: [CLI Reference](cli.md) · [GitHub Action](action.md) · [Agent Planning Output](agent-planning.md)
- **Configuration & Rules**: [Configuration Guide](configuration.md) · [Rule Catalog](rules/index.md) · [Vendor Profiles](vendor-profiles.md)
- **Reports & Artifacts**: [Reports Matrix](reports/json.md) · [Hardware SBOM](sbom.md) · [Release Bundles](release/evidence-bundles.md)
- **Architecture & Policies**: [Architecture Overview](architecture/overview.md) · [Security Policy](https://github.com/oaslananka/boardreadyops/blob/main/SECURITY.md) · [ADRs](architecture/adr/0001-single-repo-no-mirror.md)
