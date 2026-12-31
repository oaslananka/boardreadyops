---
description: "Run one command in a KiCad project folder to check the board and open the board report, with install and CI setup steps."
---

# Quickstart Guide

## One command

With [Node.js 24 or 26](#1-prerequisites), in a folder with a KiCad project:

```bash
npx boardreadyops
```

It checks the project, shows the result on one screen and opens the [board report](reports/html.md) in your browser. It needs no configuration file and changes nothing in the project. See [One command](cli.md#one-command) for its options.

The rest of this page is for installing the tool, for pull requests and for release packages.

---

## 1. Prerequisites

- **Node.js**: 24 LTS (recommended) or 26. Verify with `node --version`.
- **KiCad (Optional for DRC/ERC preflight)**: KiCad 9, 10.0.x, or 11.x with `kicad-cli` available on PATH. KiCad 9 is the minimum supported line (upstream EOL) and KiCad 10 is recommended. KiCad 11.0.0-rc1 was locally verified on Linux with `review footprint-diff` and `release archive` but is not yet recommended or CI-tested; see the [support matrix](support-matrix.md). Core design, BOM, pinmap, and release evidence checks run without KiCad installed.

---

## 2. Safe Installation

Install globally via npm:

```bash
npm i -g boardreadyops
```

Or verify and install using the official platform installer scripts with automated SHA-256 checksum verification:

**Linux / macOS:**
```bash
curl -fsSL https://raw.githubusercontent.com/oaslananka/boardreadyops/main/install.sh | sh
```

**Windows (PowerShell):**
```powershell
irm https://raw.githubusercontent.com/oaslananka/boardreadyops/main/install.ps1 | iex
```

### Manual Checksum Verification
To download standalone binaries manually without running scripts directly:
1. Download the platform binary and `SHA256SUMS` from the [Latest GitHub Release](https://github.com/oaslananka/boardreadyops/releases/latest).
2. Verify integrity:
   ```bash
   sha256sum --check SHA256SUMS --ignore-missing
   ```

---

## 3. Verify Environment with Doctor

Before scanning your project, verify that the runtime and toolchain are ready:

```bash
boardreadyops doctor
```

`doctor` tests Node runtime compatibility, platform capabilities, KiCad CLI availability, and configured vendor profiles.

---

## 4. Four Core Onboarding Paths

### Path A: Local First Check
The shortest way is one command in the folder of your KiCad project. It shows a summary, writes a report with a drawing of the board and opens it in your browser:

```bash
npx boardreadyops
```

While you work in KiCad, `npx boardreadyops --watch` keeps the report open and up to date after every save.

To keep the settings and the reports with the project, add a configuration file. Run a non-blocking scan on your KiCad project directory to discover findings without failing your shell. An exit code of 0 in this mode means the scan completed, **not** that the design passed release-readiness checks; review any reported findings before fabrication.

```bash
cd /path/to/kicad/project
boardreadyops init
boardreadyops check . --fail-on never
```

Reports are emitted to `build/`:
- `build/boardreadyops.findings.json` (Structured machine-readable findings)
- `build/boardreadyops.report.md` (Human-readable Markdown summary)
- `build/boardreadyops.sarif.json` (OASIS SARIF v2.1.0 for IDE / Code Scanning)
- `build/boardreadyops.html` (Interactive release dashboard)

### Path B: GitHub PR Gate
Add BoardReadyOps to your repository workflow at `.github/workflows/boardreadyops.yml`:

```yaml
name: BoardReadyOps PR Gate

on:
  pull_request:
  push:
    branches: [main]

jobs:
  preflight:
    runs-on: ubuntu-latest
    permissions:
      actions: read
      contents: read
      pull-requests: write
      security-events: write
    steps:
      - uses: actions/checkout@de0fac2e4500dabe0009e67214ff5f5447ce83dd # v6.0.2
      - uses: oaslananka/boardreadyops@bd8745a0d873baf0830930178cf948c205f9edd3 # v1.79.1
        with:
          config: boardreadyops.yml
          mode: enforce
          fail-on: high
          comment-pr: "true"
          comment-format: review
```

### Path C: Manufacturer Handoff
Generate first-party manufacturing outputs and create an audited vendor-specific handoff bundle (e.g. for JLCPCB, PCBWay, or OSH Park):

```bash
# Generate Gerbers, drill, BOM, and CPL positions via kicad-cli
boardreadyops generate . --profile jlcpcb --output build/boardreadyops-generate

# Package and verify the vendor-specific handoff zip archive
boardreadyops handoff create build/boardreadyops-generate --profile jlcpcb
```

### Path D: Private / Local-Only First Check
You can inspect a private hardware project without connecting it to BoardReadyOps Cloud. In a checkout you control, run the supported local CLI command:

```bash
boardreadyops check . --fail-on never
```

This non-blocking scan can report hardware issues even when hosted readiness runs are not enabled. The CLI check command does **not** accept a --safe-mode flag; runner safe-mode policy is a separate feature. If you require strict air-gap guarantees, isolate the execution environment from the network and review any enabled plugins or external tools. A local finding is **not** a GitHub Actions OIDC-signed hosted result or manufacturing approval.

---

## 5. Interpreting Findings: Fix vs. Suppression vs. Waiver

When BoardReadyOps reports an issue, you have three distinct actions:

1. **Fix the Root Cause**:
   - Edit the schematic (e.g., add missing MPN, fix duplicate reference designator `R1`).
   - Edit the PCB layout (e.g., close open `Edge.Cuts` boundary).
   - Re-run `boardreadyops check .` to verify clean status.

2. **Inline / Config Suppression (Design Intent)**:
   - For intentional design choices (e.g., a test pad intentionally outside the normal mask), add a suppression in `boardreadyops.yml`:
     ```yaml
     suppressions:
       - rule: silkscreen.over-pad
         path: "pcb/board.kicad_pcb"
         reason: "TP1 is an internal debug test point with exposed copper"
     ```

3. **Time-Bounded Waiver (Governance & Approvals)**:
   - When a temporary risk is accepted for a specific prototype or pilot build:
     ```yaml
     waivers:
       - rule: bom.lifecycle
         owner: "lead-engineer@company.com"
         reason: "NRND part acceptable for prototype run; redesign scheduled for rev B"
         expires: "2026-12-31"
     ```
   - *Note: Expired waivers automatically block production release gates.*

---

## 6. Golden Demo Run

Want to test BoardReadyOps on verified broken and clean hardware designs?

```bash
# Test broken fixture (exits with code 1, highlights 4 release blockers)
boardreadyops run examples/golden-demo/broken

# Test repaired fixture (exits with code 0, 100% release ready)
boardreadyops run examples/golden-demo/fixed
```

---

## 7. Updates, Rollback & Uninstall

### Updating
```bash
npm i -g boardreadyops@latest
```

### Rolling Back to a Specific Version
```bash
npm i -g boardreadyops@1.37.0
```

### Uninstalling
```bash
# npm installation:
npm rm -g boardreadyops

# Script installation:
rm -f /usr/local/bin/boardreadyops
```
