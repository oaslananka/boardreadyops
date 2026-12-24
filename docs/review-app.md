# Review app (prototype)

The review app is an app-style pull request review experience for release checks. Instead of the full Markdown report, BoardReadyOps posts a compact, sticky review comment: a single release decision, a severity breakdown, the top findings grouped by severity, and links to the full reports. It is part of the [BoardReadyOps v2 roadmap](https://github.com/oaslananka/boardreadyops/issues/192).

## Decision lifecycle

BoardReadyOps keeps three related records separate:

1. **Run** — execution history and evidence for one analyzed commit. Normal readiness and GitHub Action runs appear in **Runs** and do **not** automatically create a Review.
2. **Review** — an explicit decision context created when review evidence is published (for example with `boardreadyops review publish`). A Review can point at the run that supplied its head evidence.
3. **Release** — a separate publish/release action. A Run or Review existing in the dashboard does not itself publish a tag, GitHub Release, or manufacturer handoff.

When a Run already has a linked Review, the Run summary links directly to it. Otherwise the Run summary links to the Reviews publish guidance instead of implying that a missing Review is a failed Run.

## Comment format

The review comment is designed to be scannable in a code review:

- **Decision line** — `✅ PASS` or `❌ FAIL` with the finding count, max severity, and (when available) the readiness score and policy result.
- **Severity table** — counts for critical / high / medium / low.
- **Top findings** — grouped by severity (highest first), each with the rule id, message, and source location. Each group is capped and notes how many more it omits.
- **Hardware impact** — when exact PR-base evidence exists, separates observed changed facts from BoardReadyOps' deterministic impact assessment.
- **Reports** — a link to the workflow run where the JSON/SARIF/Markdown/HBOM reports are uploaded as an artifact.

```markdown
## BoardReadyOps release review

**Decision: ❌ FAIL** — 4 finding(s), max severity high

| Severity | Count |
| --- | ---: |
| Critical | 0 |
| High | 4 |
| Medium | 0 |
| Low | 0 |

### Top findings

**High** (4)
- `design.board-outline` — PCB Edge.Cuts outline is open or missing. (`demo.kicad_pcb`)
- `bom.missing-mpn` — R1 is missing an MPN. (`demo-bom.csv:2`)
- …and 2 more.

### Hardware impact

Material change · risk increased · 3 affected domains

#### Changed facts

- Readiness: 82 → 71 (-11)
- Findings: +2 / -1; 1 new blocker
- BOM: 3 changed rows

#### Impact assessment

- Risk direction: increased
- Material change: yes
- Affected domains: readiness, findings, bom

### Reports
- [Reports (artifact: boardreadyops)](https://github.com/owner/repo/actions/runs/123)
```

The comment shares the sticky marker with the full report, so a repository posts exactly one BoardReadyOps comment per pull request.


## Exact-base comparison

Hardware impact compares the pull request's **exact base SHA** with the **exact analyzed head SHA**. BoardReadyOps does not substitute a newer, older, or merely same-branch run when the exact base result is unavailable. In that case the review says that exact-base evidence is unavailable; the current-run decision remains valid independently and no authoritative PR-change comparison is claimed.

Historical and current full JSON/report artifacts remain inside the target repository's GitHub Actions boundary. The hosted control plane receives only the bounded structured hardware-impact facts, assessment, and at most 12 evidence references; it does not receive the historical report artifact or source checkout.

## Optional AI explanation (manual transfer)

In an editable hosted review, select a finding in **Findings**, then choose **Prepare AI prompt**. This is a manual, provider-independent explanation workflow; it does not connect BoardReadyOps to a model service or execute an agent.

1. Inspect the prompt before copying it to an AI tool permitted by your organization. The prompt contains only public catalogue rule metadata, the recorded severity, a random request identifier, and a local reference alias. The rule and severity themselves can reveal an issue with your design; do not share them if your organization's policy forbids it. Unknown/plugin-specific rules are not exported. Repository/tenant identifiers, commit hashes, fingerprints, paths, diagnostic messages, comments, assignees, decisions, and source files are not exported.
2. Paste the tool's requested JSON response into the same finding and choose **Check AI response**. Version 1 requires the exact request identifier and `finding-1` reference, `confidence` (`normal`, `low`, or `unsupported`), and bounded plain-text `explanation`, `risk`, `nextStep`, and `reviewNote` fields. Extra fields (including approval, waiver, and tool-call fields), malformed responses, and mismatched request identities are rejected. Low/unsupported confidence produces no suggestion. A normal confidence label is the model's self-report, not verification.
3. Compare any **Unverified AI suggestion** with the original finding. The displayed fingerprint is the locally selected evidence reference, not independent proof of the model's claim. The AI sees no board-specific evidence and may be wrong. Write and approve your own engineering justification using the existing human decision workflow. AI text is displayed only as plain text and is not executed, saved, applied, or automatically copied into a waiver or release decision.

No provider API, new credentials, automatic data transmission, or persistent AI response storage is introduced. The browser-local request is discarded when the selected finding, review evidence, or recorded disposition changes, or when the user clears it. Read-only reviewers cannot prepare a prompt. The external AI tool's privacy and retention terms remain the user's responsibility. The deterministic BoardReadyOps gate and existing authorization/approval checks remain authoritative. This limited manual workflow is not a board-specific AI verification service, an autonomous remediation agent, or a native hosted model integration.

## Installation

Add the BoardReadyOps Action to a pull request workflow and set `comment-format: review`:

```yaml
# .github/workflows/boardreadyops.yml
on:
  pull_request:
  push:
    branches: [main]
permissions:
  actions: read
  contents: read
  pull-requests: write
jobs:
  review:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@de0fac2e4500dabe0009e67214ff5f5447ce83dd # v6.0.2
      - uses: oaslananka/boardreadyops@9c045164b3b7552b0e79d57556e570c73be2d1fd # v1.78.1
        with:
          comment-format: review
```

The job needs `pull-requests: write` so the Action can post and update the review comment, and `actions: read` to read the result of the base branch. The run on `main` creates that result. With `comment-format: report` the comment is the full Markdown report. See [Pull request comments](action.md#pull-request-comments) for what the comment says and where the board report is kept.

## See also

- [GitHub Action inputs](action.md) for the complete input reference.
- [Golden demo](golden-demo.md) for a board that produces the sample findings above.
- [Roadmap #192](https://github.com/oaslananka/boardreadyops/issues/192) for where the review app fits in the v2 plan.
