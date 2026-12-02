# KiCad hardware review and release-gate competitor matrix

*Evidence cutoff: December 2, 2026. Market scope: KiCad review, hardware CI, fabrication preflight and release evidence.*

This is a public-source comparison, not a hands-on benchmark or a claim about
features that a competitor does not advertise. Prices and capabilities can
change. The product roadmap remains [#758](https://github.com/oaslananka/boardreadyops/issues/758);
platform dependencies remain [#191](https://github.com/oaslananka/boardreadyops/issues/191).

## Direct competitors and substitutes

| Solution | Customer job | Publicly documented capabilities and commercial model | Implication for BoardReadyOps |
| --- | --- | --- | --- |
| [KiHub](https://kihub.dev/) | Review KiCad changes without leaving the GitHub-based workflow. | Browser-based schematic/PCB comparisons, review discussions, checks, BOM context and GitHub integration. Public repositories are free; the site advertises private Team access at $24/contributor/month or $19 with annual billing. | Direct competition for the first useful review. Visual diffs, findings in context and an understandable PR decision are necessary, not a unique differentiator. |
| [AllSpice](https://allspice.io/product) | Coordinate professional ECAD review, revision control and release workflows. | Visual review, collaboration and automations; [contract-based contributor pricing](https://www.allspice.io/plans), free collaborators and enterprise self-hosted/dedicated options. [Repository mirroring is available](https://learn.allspice.io/docs/does-allspice-host-my-hardware-designs). | Compete on deterministic release evidence in the customer's existing GitHub workflow, not an assertion that all competitors require cloud-only hosting. |
| [Altium 365](https://www.altium.com/documentation/altium-365/viewers) | Share and inspect engineering designs and manufacturing files. | Commercial ecosystem with a browser viewer that supports KiCad as well as Altium and other formats, plus Gerber/drill viewing. Viewer compatibility does not establish full KiCad workflow parity. | KiCad viewing alone is insufficient differentiation. Keep revision-bound release policy and evidence verification central. |
| [Flux](https://www.flux.ai/p) | Design and collaborate in a browser-based EDA environment with AI assistance. | Commercial browser EDA with [KiCad schematic import](https://docs.flux.ai/Introduction/schematics--kicad-to-flux-), [layout import](https://docs.flux.ai/Introduction/layout--kicad-to-flux-) and library import. Import fidelity is not independently tested here. | Serve existing KiCad/GitHub workflows without requiring a CAD migration; do not compete on autonomous PCB design. |
| [Siemens Valor NPI](https://www.siemens.com/en-us/products/pcb/valor/valor-npi/) | Identify manufacturing risks before fabrication and assembly. | Industrial DFM analysis based on process knowledge and manufacturing profiles. Comparable public pricing is not established in this review. | Complement, rather than claim to replace, a fabricator's validated process-specific analysis. |
| [KiCad CLI](https://docs.kicad.org/9.0/en/cli/cli.html) | Run native checks and export design artifacts. | Open-source native ERC/DRC and exports, including structured outputs. | Essential upstream engine. Add policy, change context and release evidence without reinterpreting native results as fabrication approval. |
| [KiBot](https://kibot.readthedocs.io/en/latest/introduction.html) | Automate repeatable KiCad checks and fabrication/documentation exports. | Open-source configurable CI/CD automation including ERC/DRC and generated outputs. | Treat existing export pipelines as complements; show the incremental value of evidence validation and release decisions. |
| [KiRI](https://github.com/leoheck/kiri), [kirin](https://github.com/markhakansson/kirin), [kicadiff](https://github.com/sksat/kicadiff) | Compare KiCad changes in version-controlled workflows. | Visual comparison tools; kirin documents a static CI review report, and kicadiff documents a regression-check exit status. | A useful offline visual comparison and actionable CI output are baseline expectations. Do not claim every visual-diff tool lacks gating. |
| [InteractiveHtmlBom](https://github.com/openscopeproject/InteractiveHtmlBom) | Inspect placement and assemble a board using an interactive BOM. | Open-source self-contained interactive HTML output. | Complement assembly workflows with source-linked BOM evidence and handoff validation. |
| [GitHub code scanning / SARIF](https://docs.github.com/en/code-security/how-tos/find-and-fix-code-vulnerabilities/integrate-with-existing-tools/upload-sarif-file) | Present automated findings where developers review changes. | Third-party SARIF ingestion; private/internal repositories require the applicable GitHub Code Security enablement. | Keep native Check Run and report surfaces useful without assuming paid code-scanning access. |

Public sources establish advertised capability, not comparative accuracy,
performance, security, total cost or actual customer outcomes. No customer
accounts were created and no proprietary design was uploaded for this review.

## Differentiation to prove

BoardReadyOps is a release-trust layer for teams already using KiCad and Git:
the local engine evaluates policy, the review surface explains recorded evidence,
and the release workflow packages verifiable evidence for a human decision.

- **Keep control of source:** the default local and target-repository Actions
  execution model keeps source checkout and raw workflow logs in the customer's
  boundary. Hosted Review and opt-in managed artifacts can transfer authorized
  evidence. See the [execution ADR](../architecture/adr/0010-target-repository-github-actions-execution.md)
  and [Review guide](../review-app.md). This is not a claim of zero data transfer
  or independently certified isolation.
- **Make the review useful:** native findings, change impact, visual context
  and BOM/manufacturing evidence should lead to a clear next action. An
  unavailable snapshot must be distinguished from a passing check.
- **Bind evidence to a revision:** release packaging, signing and verification
  are explicit supported workflows (see the [CLI reference](../cli.md));
  not every generated bundle is automatically signed. A verified signature is
  neither engineering approval nor a fabrication guarantee.
- **Reduce release work:** measure time from a clean setup to a useful finding,
  then to an evidence-linked handoff. Do not advertise an unmeasured onboarding
  time or a guaranteed yield improvement.

## Product implications and acceptance

| Priority | Customer-visible proof | Existing tracking |
| --- | --- | --- |
| Review usability | A first-time maintainer identifies a changed board, a blocker and the next action without reading raw CI logs; repeat on desktop and narrow mobile. | [#1161](https://github.com/oaslananka/boardreadyops/issues/1161) |
| Release authority | An authorized reviewer links exact source, findings, BOM/Gerber evidence and verified draft receipt to a human-controlled delivery decision. | [#1161](https://github.com/oaslananka/boardreadyops/issues/1161), [#1197](https://github.com/oaslananka/boardreadyops/issues/1197) |
| Private trust | Demonstrate live independent installation isolation, revocation and customer-owned execution, not just source-level tests. | [#154](https://github.com/oaslananka/boardreadyops/issues/154), [#41](https://github.com/oaslananka/boardreadyops/issues/41) |
| Enterprise evidence | Demonstrate usable reviewer-defined audit projection and effective organization policy with actual reviewers. | [#757](https://github.com/oaslananka/boardreadyops/issues/757), [#45](https://github.com/oaslananka/boardreadyops/issues/45) |

These are existing acceptance goals, not new release commitments. The
comparison reinforces the [canonical roadmap](../ROADMAP.md): complete a
trustworthy release journey before expanding into broad ECAD hosting, AI design
generation or generic collaboration. Recheck primary sources when a pricing or
positioning decision depends on them.
