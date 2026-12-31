---
description: "Use the BoardReadyOps GitHub Action to check KiCad hardware readiness on pull requests and pushes with pinned release references."
---

# GitHub Action

```yaml
name: BoardReadyOps

on:
  pull_request:
  push:
    branches: [main]

jobs:
  boardreadyops:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@de0fac2e4500dabe0009e67214ff5f5447ce83dd # v6.0.2
      - uses: oaslananka/boardreadyops@bd8745a0d873baf0830930178cf948c205f9edd3 # v1.79.1
        with:
          config: boardreadyops.yml
```

This example pins a reviewed, immutable Action commit. Find the latest
**published** version in [GitHub Releases](https://github.com/oaslananka/boardreadyops/releases);
the version prepared in a release pull request may not be available yet.
Historical shortened Git tags such as `v1` are immutable, not an automatic
update channel. Select a newer reviewed full release tag or commit SHA to upgrade.

## Inputs

| Name | Default | Description |
| --- | --- | --- |
| `path` | `.` | Directory to scan. |
| `project` | `` | Explicit .kicad_pro path. If omitted, all discovered projects are scanned. |
| `config` | `boardreadyops.yml` | Path to boardreadyops.yml. If the default file is absent, the first-run default profile is used. |
| `mode` | `warn` | warn or enforce. It does not decide whether the job fails: fail-on does, and a check that could not run fails the job in both modes. To report without failing, set fail-on to never. |
| `release-mode` | `` | Manufacturing release context. One of prototype, pilot, production. Empty disables release mode behavior. |
| `safe-mode` | `false` | Disable repository plugins, notifier dispatch, and trusted GitHub write operations for restricted execution. |
| `require-kicad` | `false` | Fail when kicad-cli is not available. |
| `kicad-cli` | `` | Explicit kicad-cli path. |
| `bom` | `auto` | BOM source path or "auto". |
| `pinmap` | `` | Pinmap file path. Empty disables pinmap rules. |
| `variant` | `` | KiCad variant name used by variant-aware BoardReadyOps rules. |
| `gate` | `` | Gate name from boardreadyops.yml. Empty auto-detects pull_request, main, or release. |
| `sarif` | `boardreadyops.sarif.json` | Output SARIF path. Empty disables. |
| `json` | `boardreadyops.findings.json` | Output JSON findings path. Empty disables. |
| `markdown` | `boardreadyops.report.md` | Output Markdown report path. Empty disables. |
| `hbom` | `` | Output CycloneDX hardware SBOM path. Empty disables. |
| `html` | `boardreadyops.report.html` | Output path of the board report, one HTML file that shows every problem on the board. In a matrix, give each job its own file name. Empty disables. |
| `upload-sarif` | `true` | Upload SARIF to GitHub Code Scanning. |
| `upload-artifacts` | `true` | Upload reports as workflow artifacts. The board report is a file of its own that opens in the browser. |
| `github-token` | `${{ github.token }}` | Token used to comment on pull requests, upload SARIF, and read the earlier run that the fabrication diff compares against. Defaults to the workflow's own token; override only to post as a different identity. |
| `comment-pr` | `true` | Post a sticky Markdown comment on pull requests. |
| `comment-format` | `review` | Pull request comment style. One of review (whether the board can be ordered, what changed, what to fix first) or report (full Markdown report). |
| `comment-picture` | `false` | Show a picture of the board in the review comment, with a ring around each problem. The picture is committed to the boardreadyops-pictures branch of this repository, so the job needs contents: write. Off by default. |
| `order-for` | `` | Write an order package (ZIP) for jlcpcb, pcbway or generic when the board passes, upload it and link it from the comment. Needs KiCad 10 or newer. Empty disables. |
| `artifact-name` | `boardreadyops` | Workflow artifact name. |
| `fail-on` | `high` | Severity threshold above which the action exits non-zero. One of critical, high, medium, low, never. |
| `annotations` | `true` | Emit ::error/::warning workflow annotations. |
| `log-level` | `info` | Log level. One of debug, info, warn, error, critical, silent. |
| `log-format` | `text` | Log format. One of text, json. |
| `log-file` | `` | Optional log file path inside the workspace. |
| `log-file-max-bytes` | `` | Rotate the log file after this many bytes. Empty uses the default. |
| `log-file-retention` | `` | Number of rotated log files to keep. Empty uses the default. |
| `cloud-upload` | `` | Upload findings and evidence pack to BoardReadyOps Cloud. One of metadata, snapshots, source. Empty disables. |
| `native-visuals` | `false` | Explicit consent to publish source-derived native PCB/schematic SVGs. Only applies with cloud-upload: snapshots and a runs:write token. Disabled by default. Never uploads images in safe-mode. |
| `cloud-server` | `https://app.boardreadyops.com` | BoardReadyOps Cloud instance URL. |

## Outputs

| Name | Description |
| --- | --- |
| `findings` | Total finding count. |
| `critical` | Count of critical findings. |
| `high` | Count of high findings. |
| `medium` | Count of medium findings. |
| `low` | Count of low findings. |
| `failed` | Whether the run is non-pass, including rules that could not run. |
| `not-checked` | Count of rules that could not run. |
| `sarif-path` | SARIF output path if produced. |
| `json-path` | JSON output path if produced. |
| `markdown-path` | Markdown output path if produced. |
| `hbom-path` | CycloneDX hardware SBOM output path if produced. |
| `html-path` | Path of the board report if produced. |
| `report-url` | Address of the uploaded board report. Empty when it was not uploaded. |
| `order-package-path` | Path of the order package if one was written. |
| `order-package-url` | Address of the uploaded order package. Empty when it was not uploaded. |
| `review-url` | URL of the created or updated cloud hardware review. |
| `cloud-run-id` | Ingested cloud release run identifier. |
| `evidence-pack-id` | Deterministic SHA-256 evidence digest for this review revision. |

## Pull request comments

With `comment-pr`, which is on by default, the Action writes one comment on the pull request and updates it with every run. It answers four questions, in this order:

1. Can this board be ordered, or how many problems are there to fix first?
2. What changed: how many findings are new, fixed and unchanged.
3. What to fix first: up to five problems that block an order, with a place and what to change. New ones come first. Everything else is folded.
4. Where to see it: a link to the board report.

`comment-format: report` writes the full Markdown report instead. The comment needs `pull-requests: write`. If it cannot be written, the Action warns and its result stays the same.

### Board report

The Action writes the [HTML report](reports/html.md) to `html` and uploads it as an artifact of its own, not as an archive, so the link in the comment opens it in the browser. Only people who can read the repository can open it, and GitHub deletes it after 14 days. It is not published anywhere else.

- The drawing needs KiCad on the runner, for example with the [container Action](github-action.md). Without KiCad the report shows the outline and the markers.
- An artifact takes the name of its file, and a name can be used once per workflow run. In a matrix, give each job its own file, for example `html: report-${{ matrix.board }}.html`. When the report cannot be uploaded on its own, it goes into the archive with the other reports.
- With `upload-artifacts: "false"` nothing is uploaded and the comment has no link to the report. The path is in the output `html-path`.
- An empty `html` switches the report off.
- When a pull request changed the board file, the report also has a photo of the board on the base branch, under **Before** (key B). The Action reads that one file through the GitHub API with `contents: read` and changes nothing in the checkout. The page grows by two photos.

### What is new and what is fixed

The Action compares the findings with the result of the base branch, which it takes from an earlier run of the same workflow. For that:

- run the workflow on pushes to the base branch too,
- keep `json` and `upload-artifacts` on,
- give the job `actions: read`, which a private repository needs.

By default a pull request workflow checks out the merge of the base branch and the pull request. The Action then compares with exactly that commit of the base branch. When the head commit of the pull request is checked out, it compares with the base commit that GitHub names for the pull request. There is no other fallback: without a result for that commit the comment says so and gives no numbers. Findings of a check that did not run this time are neither fixed nor unchanged; the comment names them.

### Changed parts and manufacturing files

When the head commit of the pull request is checked out, the comment also says how many rows of the parts list and how many manufacturing outputs changed. The JSON report has the details in `hardwareImpact`. The `report` format keeps its comparison with the last run of the branch.

### Pull requests from forks

GitHub gives these runs a token that can only read, so there is no comment. The report and the summary of the workflow run are still there. With `safe-mode: "true"` the Action uploads nothing and writes no comment.

All reports stay in the target repository; only the bounded structured impact summary is eligible for hosted result publication.

### Native visual publication (explicit opt-in)

The Action normally sends **findings only**, even when cloud upload is configured.
To publish source-derived KiCad PCB/schematic artwork to a private Review,
set **both** `cloud-upload: snapshots` and `native-visuals: "true"` and provide
an explicitly authorized, repository-scoped `BOARDREADYOPS_TOKEN` with `runs:write`.
Use an exact `project` input to limit which board is shared, and install a
compatible `kicad-cli` on the runner. Native SVG publishing is disabled in
`safe-mode`, with `cloud-upload: metadata`, without a token, or if no native
KiCad output was produced. Other projects' raw CAD source files are never uploaded.

The GitHub App's separate OIDC readiness-result callback only reports findings.
It does **not** grant artwork publishing privileges or substitute for the
token-backed Review API. Do not enable this input for customer designs without
their informed consent. A published SVG is not a DRC/ERC or manufacturing pass.

### A picture of the board in the comment

`comment-picture: true` shows the board in the comment with a red ring around each problem that blocks an order, numbered like the list of the comment. When nothing blocks, amber rings show what to look at. Two rings mean a problem that is new in this change. A comment can only show a picture that has an address, so the Action commits it to the `boardreadyops-pictures` branch of your repository. Nothing leaves GitHub, and in a private repository only people who can read it see the picture. It needs version 1.78.0 or later, and the job needs `contents: write`:

```yaml
permissions:
  contents: write
  pull-requests: write
```

Then set the input on the BoardReadyOps step:

```yaml
with:
  comment-picture: true
```

Delete the branch at any time to remove the pictures; old comments then lose theirs. It is not written for pull requests from forks, in `safe-mode`, or when the board has no closed outline.

### An order package when the board passes

`order-for: jlcpcb` (or `pcbway`, `generic`) writes the same ZIP as `boardreadyops order` when the run passes, uploads it and links it from the comment. It needs version 1.78.0 or later, KiCad 10 or newer and a single project (choose one with `project`). The package is checked against the board before it is written; read [the order package](cli.md) for what that does and does not prove.

## Notifiers

The Action honors the repository `notifiers` configuration from `boardreadyops.yml`. Webhook URLs, Telegram bot tokens, and SMTP credentials must be supplied through workflow environment variables or secrets referenced by the configured `webhookEnv`, `botTokenEnv`, or `smtpEnv` names. Delivery is best-effort: missing credentials, severity filters, and notifier failures do not change the Action exit code. Action notifications include a link to the current workflow run when GitHub exposes the run metadata.
