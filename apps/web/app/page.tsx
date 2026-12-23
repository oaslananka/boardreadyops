import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BrandMarkIcon } from "../components/brand-mark.js";
import { CopyButton } from "../components/copy-button.js";
import { installUrl, LandingHeroActions, LandingNavActions } from "../components/landing-actions.js";
import { PublicStructuredData } from "../components/public-structured-data.js";
import { SignInFeedbackFromUrl } from "../components/sign-in-feedback.js";
import { ThemeToggle } from "../components/theme-toggle.js";
import { buttonVariants } from "../components/ui/button.js";
import { applicationHref } from "../lib/marketing-surface.js";

export const metadata: Metadata = {
  title: { absolute: "BoardReadyOps — Know what stands between your board and production." },
  description: "Finds what is wrong with a KiCad board before you order it, where it is, and how to fix it.",
  alternates: {
    canonical: "/",
    types: {
      "text/markdown": "/index.md",
    },
  },
};

const quickStartCommand = "npx boardreadyops";
const reportDemoHref = "/demo/royalblue54l-report.html";

const proofItems = [
  "Layout and schematic rule checks",
  "Parts you can actually buy",
  "Manufacturing deliverables checked against available evidence",
  "Reviewable findings, output inventories and checksums",
] as const;

/** Public, SHA-verified synthetic PR demos; links point to actual GitHub App and Actions results. */
const liveDemos = [
  {
    verdict: "pass" as const,
    title: "A board ready to release",
    href: "https://github.com/boardreadyops/boardreadyops-e2e-public/pull/4",
    checkHref: "https://boardreadyops.com/runs/9ab5ab15-0db0-4b22-b923-ac434da4ebee",
    actionsHref: "https://github.com/boardreadyops/boardreadyops-e2e-public/actions/runs/41347650029",
    sourceHref: "https://github.com/oaslananka/boardreadyops/tree/main/examples/golden-demo/fixed",
    baseline: "Verified GitHub App: pass, zero findings",
    body: "See a real GitHub App release-readiness success on a public PR, with the corresponding Actions run and downloadable reports.",
  },
  {
    verdict: "fail" as const,
    title: "A board with release blockers",
    href: "https://github.com/boardreadyops/boardreadyops-e2e-public/pull/5",
    checkHref: "https://boardreadyops.com/runs/74c7f60f-0779-4f48-bfe0-2fc07360565b",
    actionsHref: "https://github.com/boardreadyops/boardreadyops-e2e-public/actions/runs/41347645773",
    sourceHref: "https://github.com/oaslananka/boardreadyops/tree/main/examples/golden-demo/broken",
    baseline: "Verified GitHub App: block, six high and two medium findings",
    body: "See real Check Run blockers for a synthetic board outline, duplicate references, and BOM compliance risks, with workflow evidence.",
  },
] as const;

const workflowSteps = [
  {
    number: "01",
    title: "Connect the repository",
    body: "Install the GitHub App. Your source, branch protection and workflow history stay where they are.",
  },
  {
    number: "02",
    title: "Check the exact commit",
    body: "KiCad, BOM and manufacturing checks run against the commit in the pull request, not a moving branch.",
  },
  {
    number: "03",
    title: "Decide before you order",
    body: "Start with the verdict, then open the findings, files and execution history behind it.",
  },
] as const;

const glossaryTerms = [
  {
    term: "DRC",
    definition:
      "Design Rule Check. KiCad checks board geometry such as clearances, widths, keepouts, and connectivity against the rules defined by the project. BoardReadyOps keeps the resulting evidence tied to the exact commit being reviewed instead of treating a local DRC run as timeless proof. Track clearances, annular rings, track widths, hole sizes, and microvia rules across all copper layers deterministically.",
  },
  {
    term: "ERC",
    definition:
      "Electrical Rules Check. ERC catches schematic-level problems such as incompatible pin types, missing drivers, and unconnected signals. It complements DRC: a board can be geometrically clean while the schematic still contains an electrical contradiction that should block release. Pin-to-pin directionality, power supply conflicts, floating inputs, and netlabel mismatches are surfaced before tapeout.",
  },
  {
    term: "BOM",
    definition:
      "Bill of materials. BoardReadyOps evaluates the part list that belongs to the release, including manufacturer part numbers, lifecycle signals, variant consistency, approved alternates, and evidence that the selected parts match the design being handed off. It guards against obsolete silicon, unpopulated references, ambiguous packaging codes, and out-of-stock components before placement.",
  },
  {
    term: "Manufacturing package",
    definition:
      "The fabrication and assembly deliverables required by the chosen handoff: Gerbers, drill data, BOM, position files, and drawings. BoardReadyOps can generate these through boardreadyops generate (wrapping kicad-cli) or validate the outputs generated by your existing toolchain. A manifest inventories output files and checksums; without an independently verified export attestation, it cannot prove the exact outputs came from the reviewed commit.",
  },
  {
    term: "Release evidence",
    definition:
      "Versioned facts used to justify a hardware release decision include check results, manifests, hashes, reports, workflow runs, and manufacturing outputs. Reviewers can follow run timestamps, commit context, execution outcomes, and artifact SHA-256 digests where those details are recorded. Individual findings or assertions do not necessarily contain every kind of evidence.",
  },
  {
    term: "Check Run",
    definition:
      "GitHub's native status-and-detail record for a commit. BoardReadyOps publishes a concise readiness conclusion and links findings, workflow records, and available artifacts for review. It annotates supported findings when a source file and line location are available; findings without line locations remain accessible in the linked report.",
  },
  {
    term: "Exact-commit evaluation",
    definition:
      "The rule that every release decision must identify the immutable Git commit it evaluated. A moving branch name is not enough: if the branch changes after a check begins, the evidence remains attached to the original revision rather than silently describing different source. This helps reviewers reconstruct which source revision was checked; independently trusted output provenance requires additional evidence.",
  },
  {
    term: "CPL / position file",
    definition:
      "The component placement list used by an assembler to place parts on the PCB. Coordinates, rotation, side, reference designators, and package identity need to agree with the released board and BOM. BoardReadyOps checks whether configured position outputs cover populated references and can flag custom footprints for manual pin-1 marker review. It does not certify placement rotations or coordinate origins.",
  },
  {
    term: "Waiver",
    definition:
      "An explicit, reviewable decision to accept a known finding under defined conditions. BoardReadyOps treats waivers as evidence with scope and history, not as a way to erase a warning from the record. The underlying finding remains understandable to future reviewers, carrying author justification, expiration parameters, and project owner sign-off.",
  },
  {
    term: "Source of truth",
    definition:
      "The protected repository commit and its GitHub workflow evidence. BoardReadyOps presents and normalizes that evidence, but the repository, pull request, Check Run, workflow history, and versioned files remain authoritative for what was reviewed and released. No external database overrides what the cryptographic Git log proves.",
  },
  {
    term: "Gerbers (RS-274X & X2)",
    definition:
      "Gerber vector artwork represents PCB copper, solder mask, silkscreen, and board outlines. BoardReadyOps reads layer roles, coordinate declarations, supported aperture definitions, and representable outline contours; complex Gerber aperture macros and blocks may remain unmodelled and are reported as incomplete geometry. This evidence helps reviewers spot fabrication-package issues but does not certify a manufacturable board.",
  },
  {
    term: "IPC-2581 & ODB++",
    definition:
      "IPC-2581 and ODB++ are manufacturing exchange formats that can carry layer, drill, component placement, and electrical netlist data. BoardReadyOps can detect and parse supported IPC-2581 data. ODB++ schema validation and comprehensive exchange-format-to-board-stackup verification are not part of the current release-readiness checks.",
  },
  {
    term: "Annular Ring & Drill Breakout",
    definition:
      "The margin of copper pad surrounding a drilled via or through-hole lead. Inadequate annular ring width risks drill breakout during multi-layer board lamination, leading to intermittent opens or impedance discontinuities. Configured checks can flag annular-ring risks; final factory tolerances and process capability still need review.",
  },
  {
    term: "Solder Mask Dam & Web Clearance",
    definition:
      "The minimum physical bridge of solder mask material between adjacent surface-mount pads. Missing or undersized webs can increase solder-bridging risk. BoardReadyOps checks for matching solder-mask layers on copper sides in a Gerber package, but does not measure solder-mask web clearance or certify it against a fabricator's process limits.",
  },
  {
    term: "Impedance & Layer Stackup",
    definition:
      "Controlled dielectric heights, copper weights, and trace geometries matter for high-speed, RF, and differential-pair routing. BoardReadyOps compares the parsed PCB stackup layer count with the configured expected copper-layer count. This does not independently verify impedance, dielectric properties, or drawing-to-Gerber stackup equivalence; those require engineering and fabrication review.",
  },
] as const;

const releaseGuides = [
  {
    title: "Why an exact commit matters",
    body: "Hardware reviews are often longer than software checks. A BOM can be refreshed, a footprint moved, or a fabrication output regenerated while somebody is still looking at the pull request. BoardReadyOps records the commit and workflow context that produced a result so a later change cannot inherit an earlier green decision by accident. When a new commit appears, it deserves new evidence. That keeps the question simple: the verdict on screen describes this revision, not a nearby version of the board. Recording a commit SHA and artifact digests identifies the evaluated evidence; proving those outputs were generated from that commit requires a separately trusted same-run attestation.",
  },
  {
    title: "Evidence stays close to the engineering workflow",
    body: "The useful place for a release decision is where engineers already review change: the pull request and its GitHub checks. The Check Run carries the short conclusion; findings explain what needs attention; artifacts and hashes show which generated outputs were evaluated; workflow logs preserve execution context. BoardReadyOps is deliberately not a replacement repository. It creates a navigable decision trail over evidence that remains owned by the project. Reviewers can triage DRC violations, verify component replacements, and audit signoffs without switching context.",
  },
  {
    title: "Manufacturing readiness is broader than DRC and ERC",
    body: "A clean schematic and layout are necessary, but they do not prove that a contract manufacturer received a usable package. The release also needs the expected Gerbers and drill files, a BOM that matches the selected variant, component placement data, useful fabrication notes, and any project-specific vendor requirements. BoardReadyOps brings those checks into one release-readiness view so missing handoff evidence is visible before an order is placed. Reviewing component availability, placement conventions, and drill drawing notes reduces avoidable handoff risk but cannot guarantee fabrication success.",
  },
  {
    title: "Repository control remains explicit",
    body: "The production GitHub App is intentionally narrow. Repository-owned configuration and workflow files go through the same protected pull-request process as the board itself. BoardReadyOps can report a decision and dispatch the repository-owned evaluation workflow, but it does not quietly rewrite design files or bypass branch protection. That boundary makes a green result easier to trust because the automation cannot change the source in order to make its own check pass. Your team maintains total control over design rules and fabrication tolerances.",
  },
  {
    title: "Automated release gates replace brittle manual spreadsheets",
    body: "Traditional hardware handoffs rely on manual checklists, tribal knowledge, and error-prone spreadsheet reviews that slip under release deadlines. BoardReadyOps formalizes hardware release policies into repeatable CI/CD pipelines. For configured repositories and supported workflows, the GitHub Action can run deterministic design, BOM and manufacturing checks against the selected source revision. The evidence helps reviewers make a release decision; it is not a certification, compliance finding, or promise that a board can be fabricated.",
  },
] as const;

const releaseFaq = [
  {
    question: "Does BoardReadyOps generate the manufacturing files?",
    answer:
      "You can generate them with BoardReadyOps or bring your own. Use 'boardreadyops generate' to produce Gerbers, drill files, BOM, and position files directly via kicad-cli, or keep your existing KiBot/export pipeline. BoardReadyOps checks the available manufacturing files against configured profiles and recorded hashes. Those checks alone cannot establish that a given output was generated from the exact commit under review. It verifies layer counts, drill tool tables, format versions, and checksum manifests against your specified fabrication profile.",
  },
  {
    question: "When should a release check run again?",
    answer:
      "Whenever the source revision or evidence that supports the decision changes. A footprint edit, BOM substitution, regenerated fabrication archive, policy change, or new commit can change the release conclusion. The exact-commit model makes that boundary visible: an older green Check Run remains a record of what it evaluated, but it is not silently promoted to evidence for a different revision. Branch changes immediately invalidate prior stamps.",
  },
  {
    question: "How should a reviewer interpret a waiver?",
    answer:
      "A waiver is a documented engineering decision, not a deleted finding. Reviewers should be able to see what was waived, why the exception was accepted, which scope it applies to, and whether the underlying condition still exists. That makes temporary manufacturing exceptions and known design tradeoffs auditable without teaching the automation to ignore the problem forever. Each waiver retains author identity, commit context, and rationale.",
  },
  {
    question: "What makes a manufacturing handoff reviewable later?",
    answer:
      "The handoff needs more than a folder of outputs. It needs a traceable source revision, a manifest or equivalent inventory, hashes for important files, the policy that was evaluated, and a workflow record showing how the evidence was produced and checked. BoardReadyOps organizes those facts around the release decision so another engineer can reconstruct why the board was considered ready without relying on somebody's local workstation state. Audit logs preserve the complete verification trail.",
  },
  {
    question: "What electrical connectivity checks does BoardReadyOps provide?",
    answer:
      "When enabled and KiCad CLI is available, BoardReadyOps runs KiCad ERC on schematics and DRC on PCB layouts, tying their diagnostics to the evaluated revision. Optional pinmap rules compare configured pin assignments and net names with parsed schematic data. These checks do not independently prove schematic-to-PCB netlist equivalence, differential-pair polarity, or the presence of required pull-up resistors; engineering review remains necessary.",
  },
] as const;

const releaseEvidenceChecklist = [
  {
    title: "Source revision",
    body: "Record the immutable Git commit that the decision describes. A branch name can move after review starts; the release evidence must not.",
  },
  {
    title: "Design checks",
    body: "Keep DRC and ERC results associated with the evaluated project so schematic and layout findings can be traced to the same revision as the handoff.",
  },
  {
    title: "Manufacturing outputs",
    body: "Check the inventory and digests of expected Gerbers, drill data, BOM, CPL, drawings, and configured vendor deliverables. Only a trusted, verified export attestation can establish that these bytes came from the source revision under review.",
  },
  {
    title: "Evidence identity",
    body: "Use manifests, hashes, or equivalent identifiers for important artifacts. A reviewer should be able to tell which exact output was checked without trusting a filename alone.",
  },
  {
    title: "Policy and exceptions",
    body: "Preserve the release policy, blocking threshold, suppressions, and waivers that shaped the verdict. Exceptions should remain visible engineering decisions with scope and rationale.",
  },
  {
    title: "Workflow record",
    body: "Keep the GitHub workflow and Check Run that produced the result. Together they show when the evaluation ran, which revision it evaluated, and where a reviewer can inspect the authoritative execution evidence.",
  },
] as const;

const capabilities = [
  {
    eyebrow: "Design",
    title: "Layout and schematic",
    body: "Every rule violation stays attached to the commit that introduced it.",
  },
  {
    eyebrow: "Supply chain",
    title: "Bill of materials",
    body: "Missing part numbers, parts going end of life, and gaps between variants — before handoff.",
  },
  {
    eyebrow: "Manufacturing",
    title: "Manufacturing readiness",
    body: "Gerbers, drill files, markings and assembly outputs, checked for completeness.",
  },
  {
    eyebrow: "Traceability",
    title: "Nothing unaccounted for",
    body: "Inspect findings, checksums, and run evidence. Source-to-output proof is distinct from an output hash.",
  },
  {
    eyebrow: "Speed",
    title: "Fast on a long history",
    body: "Search, filter and sort without waiting for your whole history to load.",
  },
  {
    eyebrow: "Publication",
    title: "It all lives in GitHub",
    body: "Check Runs, pull requests and workflow logs stay in GitHub. No second place to look.",
  },
] as const;

export default function HomePage() {
  return (
    <div className="bg-background text-foreground">
      <PublicStructuredData />
      <a
        className="absolute left-2 top-2 z-50 -translate-y-16 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:translate-y-0"
        href="#main-content"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-40 flex flex-wrap items-center justify-between gap-y-2 border-b border-border bg-background/95 px-6 py-4 backdrop-blur">
        <Link
          href="/"
          className="flex items-center gap-2 text-sm font-bold text-foreground"
          aria-label="BoardReadyOps home"
        >
          <BrandMarkIcon size={24} />
          <span>BoardReadyOps</span>
        </Link>
        <nav
          aria-label="Global navigation"
          className="hidden items-center gap-6 text-sm lg:flex [&>a]:flex [&>a]:min-h-11 [&>a]:min-w-11 [&>a]:items-center [&>a]:justify-center lg:[&>a]:min-h-0 lg:[&>a]:min-w-0"
        >
          <a href="#product" className="text-muted-foreground hover:text-foreground">
            Product
          </a>
          <a href="#how-it-works" className="text-muted-foreground hover:text-foreground">
            How it works
          </a>
          <a href="#glossary" className="text-muted-foreground hover:text-foreground">
            Glossary
          </a>
          <a
            href="https://docs.boardreadyops.com/security/assurance-case/"
            className="text-muted-foreground hover:text-foreground"
          >
            Trust
          </a>
          <a href="https://docs.boardreadyops.com" className="text-muted-foreground hover:text-foreground">
            Docs
          </a>
          <ThemeToggle variant="button" className="size-11 md:size-9" />
          {/* Suspended so reading the session never delays the landing navigation. */}
          <Suspense fallback={null}>
            <LandingNavActions />
          </Suspense>
        </nav>
        <nav
          aria-label="Mobile navigation"
          className="order-last flex w-full items-center justify-between gap-2 text-sm lg:hidden [&>a]:flex [&>a]:min-h-11 [&>a]:items-center"
        >
          <a href="#product" className="text-muted-foreground hover:text-foreground">
            Product
          </a>
          <a
            href="https://docs.boardreadyops.com/security/assurance-case/"
            className="text-muted-foreground hover:text-foreground"
          >
            Trust
          </a>
          <a href="https://docs.boardreadyops.com" className="text-muted-foreground hover:text-foreground">
            Docs
          </a>
          <Link href="/setup" className="font-medium text-primary hover:underline">
            Setup
          </Link>
        </nav>
      </header>

      <main id="main-content">
        {/* Keep the marketing landing static while showing bounded OAuth callback feedback. */}
        <Suspense fallback={null}>
          <SignInFeedbackFromUrl />
        </Suspense>
        <section className="border-b border-border py-12 sm:py-16" aria-labelledby="landing-heading">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-6 lg:grid-cols-[2fr_3fr] lg:items-center">
            <div className="min-w-0">
              <h1 id="landing-heading" className="text-4xl font-bold leading-tight text-foreground sm:text-5xl">
                Know what stands between your board and production.
              </h1>
              <p className="mt-4 text-lg text-muted-foreground">
                BoardReadyOps tells you what is wrong with a KiCad board before you order it, where it is on the board,
                and how to fix it.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3 rounded-md border border-border bg-card p-3">
                <code className="min-w-0 flex-1 px-1 text-base text-foreground">{quickStartCommand}</code>
                <CopyButton label="Copy" value={quickStartCommand} accessibleLabel="Copy the command" />
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                Run it in a folder with a KiCad project. It changes nothing there, and your design files stay on your
                computer.
              </p>
              <a
                className={`${buttonVariants({ variant: "secondary", size: "lg" })} mt-5`}
                href="https://docs.boardreadyops.com/action/"
              >
                Add to GitHub Actions
              </a>
            </div>

            <figure className="min-w-0 overflow-hidden rounded-xl border border-border bg-card shadow-lg">
              <a
                href={reportDemoHref}
                className="block focus-visible:outline-2 focus-visible:outline-ring"
                aria-label="Open the board report of the RoyalBlue54L Feather"
              >
                <picture>
                  <source media="(max-width: 640px)" srcSet="/demo/royalblue54l-report-phone.webp" />
                  {/* biome-ignore lint/performance/noImgElement: A screenshot of the report with known intrinsic dimensions. */}
                  <img
                    src="/demo/royalblue54l-report.webp"
                    width={1400}
                    height={860}
                    alt="The board report: the board between two rulers, with the list of problems beside it"
                    decoding="async"
                    fetchPriority="high"
                    className="h-auto w-full"
                  />
                </picture>
              </a>
              <figcaption className="border-t border-border px-5 py-3 text-sm text-muted-foreground">
                <a href={reportDemoHref} className="font-semibold text-primary underline underline-offset-4">
                  Open this report
                </a>
                . Choose a problem in it to see its place on the board. The board is{" "}
                <a
                  href="https://github.com/LordsBoards/RoyalBlue54L-Feather-Hardware"
                  className="text-primary underline"
                >
                  RoyalBlue54L Feather
                </a>{" "}
                by LordsBoards (CERN-OHL-P-2.0). The report is not a manufacturing approval. The tool does not simulate
                the circuit or verify impedance.
              </figcaption>
            </figure>
            <p className="min-w-0 max-w-3xl text-base text-muted-foreground lg:col-span-2">
              It checks the KiCad DRC and ERC results, the bill of materials, pin maps and manufacturing files, and it
              names every check that could not run. Some findings can be deliberate choices of the designer: you decide.
              When nothing blocks an order, one more command packs the Gerber, drill, BOM and placement files into one
              ZIP.
            </p>
          </div>
        </section>

        <section className="border-b border-border py-16" aria-labelledby="github-app-heading">
          <div className="mx-auto max-w-6xl px-6">
            <div className="flex max-w-2xl flex-col gap-2">
              <h2 id="github-app-heading" className="text-2xl font-bold text-foreground sm:text-3xl">
                On pull requests, with the GitHub App.
              </h2>
              <p className="text-sm text-muted-foreground">
                Connect a GitHub repository, check the exact design revision, and open visual findings. Your source and
                branch protections stay in GitHub. Already using BoardReadyOps? Sign in to revisit your connected
                repositories and review their existing results without reinstalling the GitHub App. The command and the
                GitHub Action work without the app and without an account.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Suspense
                fallback={
                  <a className={`${buttonVariants({ variant: "default", size: "lg" })} gap-2`} href={installUrl}>
                    <span>Install on GitHub</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                }
              >
                <LandingHeroActions />
              </Suspense>
              <a
                href="#live-demos"
                className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4"
              >
                See a real, verifiable run
              </a>
            </div>
          </div>
        </section>

        <section className="border-b border-border py-16" aria-labelledby="proof-heading">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
            <div className="flex flex-col gap-2">
              <p className="text-sm font-medium text-primary">Pull request evidence</p>
              <h2 id="proof-heading" className="text-2xl font-bold text-foreground sm:text-3xl">
                Every pull request, reviewed like a design review.
              </h2>
              <p className="text-sm text-muted-foreground">
                DRC, ERC, BOM and manufacturing checks arrive as one answer instead of several logs, and every part of
                it links back to the GitHub run it came from.
              </p>
            </div>
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {proofItems.map((item, index) => (
                <li key={item} className="flex items-start gap-3">
                  <span className="text-2xl font-bold text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>
                  <strong className="pt-1 text-sm text-foreground">{item}</strong>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="border-b border-border py-16" id="live-demos" aria-labelledby="live-demos-heading">
          <div className="mx-auto max-w-6xl px-6">
            <div className="flex max-w-2xl flex-col gap-2">
              <p className="text-sm font-medium text-primary">Live GitHub pull request demos</p>
              <h2 id="live-demos-heading" className="text-2xl font-bold text-foreground sm:text-3xl">
                See a real passing check and a real blocked release.
              </h2>
              <p className="text-sm text-muted-foreground">
                Two public pull requests show the actual BoardReadyOps GitHub App verdicts, Actions execution and
                downloadable reports on synthetic KiCad and BOM data. These are reproducible demonstrations, not
                customer manufacturing evidence or a fabrication approval.
              </p>
            </div>
            <ul className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
              {liveDemos.map((demo) => (
                <li key={demo.href} className="flex flex-col rounded-md border border-border bg-card p-5">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span
                      className={`size-2 rounded-full ${demo.verdict === "pass" ? "bg-success" : "bg-danger"}`}
                      aria-hidden="true"
                    />
                    <span>{demo.baseline}</span>
                    <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-foreground">
                      GitHub App: {demo.verdict === "pass" ? "PASS" : "BLOCK"}
                    </span>
                  </div>
                  <strong className="mt-3 text-base text-foreground">{demo.title}</strong>
                  <p className="mt-2 flex-1 text-sm text-muted-foreground">{demo.body}</p>
                  <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                    <a
                      href={demo.href}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline underline-offset-2"
                    >
                      Open {demo.verdict === "pass" ? "PASS" : "BLOCK"} pull request
                    </a>
                    <a
                      href={demo.checkHref}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline underline-offset-2"
                    >
                      App verdict
                    </a>
                    <a
                      href={demo.actionsHref}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline underline-offset-2"
                    >
                      Actions and reports
                    </a>
                    <a
                      href={demo.sourceHref}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline underline-offset-2"
                    >
                      Source fixture
                    </a>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
              <article className="rounded-md border border-border bg-card p-5" aria-labelledby="warn-demo-heading">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="size-2 rounded-full bg-warning" aria-hidden="true" />
                  <span>WARN · reproducible source report</span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-foreground">Non-blocking</span>
                </div>
                <h3 id="warn-demo-heading" className="mt-3 text-base font-bold text-foreground">
                  A prototype with one manufacturing advisory
                </h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  The synthetic prototype-ready run reports one medium fabrication-notes finding, with zero
                  high-severity blockers. Its recorded readiness is at-risk, but the configured high-severity release
                  threshold does not block this example.
                </p>
                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
                  <a
                    href="https://github.com/oaslananka/boardreadyops/blob/main/examples/scenarios/prototype-ready/report.json"
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary underline underline-offset-2"
                  >
                    Inspect WARN report
                  </a>
                  <a
                    href="https://github.com/oaslananka/boardreadyops/tree/main/examples/scenarios/prototype-ready"
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary underline underline-offset-2"
                  >
                    Reproduce source
                  </a>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  This is a checked-in CLI scenario report, not a hosted GitHub App WARN Check Run.
                </p>
              </article>
              <article className="rounded-md border border-border bg-card p-5" aria-labelledby="change-demo-heading">
                <div className="text-xs text-muted-foreground">Before → after · policy and component evidence</div>
                <h3 id="change-demo-heading" className="mt-3 text-base font-bold text-foreground">
                  See what actually changes the release decision
                </h3>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                  <li>PCB: close the open Edge.Cuts outline and resolve duplicate R1 references.</li>
                  <li>BOM: supply the missing MPN and replace the non-compliant part.</li>
                  <li>
                    Policy: the separate failing-pr scenario blocks NRND lifecycle and missing MPN at the high
                    threshold.
                  </li>
                  <li>Evidence: compare the broken and fixed source fixtures with the recorded findings.</li>
                </ul>
                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
                  <a
                    href="https://github.com/oaslananka/boardreadyops/blob/main/examples/golden-demo/expected-findings.json"
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary underline underline-offset-2"
                  >
                    Before/after findings
                  </a>
                  <a
                    href="https://github.com/oaslananka/boardreadyops/blob/main/examples/scenarios/failing-pr/report.json"
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary underline underline-offset-2"
                  >
                    Lifecycle and policy report
                  </a>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  These are separate synthetic examples; they are not one recorded customer revision history.
                </p>
              </article>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              Synthetic hardware is included in the repository. Run{" "}
              <code className="rounded-sm bg-muted px-1.5 py-0.5">boardreadyops run examples/golden-demo/broken</code>{" "}
              or <code className="rounded-sm bg-muted px-1.5 py-0.5">boardreadyops run examples/golden-demo/fixed</code>{" "}
              — no KiCad installation needed.
            </p>
          </div>
        </section>

        <section className="border-b border-border py-16" id="how-it-works" aria-labelledby="workflow-heading">
          <div className="mx-auto max-w-6xl px-6">
            <div className="flex max-w-2xl flex-col gap-2">
              <p className="text-sm font-medium text-primary">Release workflow</p>
              <h2 id="workflow-heading" className="text-2xl font-bold text-foreground sm:text-3xl">
                From design change to release decision.
              </h2>
              <p className="text-sm text-muted-foreground">
                Keep the engineering path short: connect, evaluate, investigate.
              </p>
            </div>
            <ol className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-3">
              {workflowSteps.map((step) => (
                <li key={step.number} className="flex flex-col gap-2">
                  <span className="text-3xl font-bold text-muted-foreground">{step.number}</span>
                  <div>
                    <h3 className="text-base font-bold text-foreground">{step.title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="border-b border-border py-16" id="product" aria-labelledby="control-room-heading">
          <div className="mx-auto max-w-6xl px-6">
            <div className="flex max-w-2xl flex-col gap-2">
              <p className="text-sm font-medium text-primary">What you see</p>
              <h2 id="control-room-heading" className="text-2xl font-bold text-foreground sm:text-3xl">
                The answer first. The reasons underneath.
              </h2>
              <p className="text-sm text-muted-foreground">
                Open a run and the verdict is the first thing on the page. Everything below it is there to explain that
                verdict, or to let you argue with it.
              </p>
            </div>

            <div className="mt-8 rounded-md border border-border bg-card p-6">
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                <div>
                  <span className="block text-xs uppercase text-muted-foreground">Investigation</span>
                  <strong className="text-sm text-foreground">repository / release revision</strong>
                </div>
                <ul className="flex gap-2">
                  <li className="rounded-full bg-muted px-2 py-0.5 text-xs text-foreground">Decision first</li>
                  <li className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">Loads fast</li>
                </ul>
              </header>
              <div className="grid grid-cols-1 gap-4 pt-4 lg:grid-cols-3">
                <article className="rounded-md border border-primary/40 bg-muted p-4">
                  <span className="text-xs uppercase text-muted-foreground">Decision first</span>
                  <h3 className="mt-1 text-base font-bold text-foreground">
                    Shortest next action before low-level evidence.
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    See the stable readiness result, blocking state, and direct path to the evidence that can change the
                    release decision.
                  </p>
                  <div className="mt-3 flex flex-col gap-2" aria-hidden="true">
                    <span className="w-fit rounded-sm bg-muted px-2 py-1 text-xs text-foreground">
                      Review blocking findings
                    </span>
                    <span className="w-fit rounded-sm bg-muted px-2 py-1 text-xs text-foreground">
                      Verify release evidence
                    </span>
                  </div>
                </article>
                <article className="rounded-md border border-border p-4">
                  <span className="text-xs uppercase text-muted-foreground">Finding things</span>
                  <h3 className="mt-1 text-base font-bold text-foreground">
                    Search what matters, not everything you have ever run.
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Filter findings and files without pulling your whole history down the wire.
                  </p>
                </article>
                <article className="rounded-md border border-border p-4">
                  <span className="text-xs uppercase text-muted-foreground">Back to the source</span>
                  <h3 className="mt-1 text-base font-bold text-foreground">
                    Every answer links back to where it came from.
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    One click to the commit, the Check Run, the workflow run, the pull request, or the file itself.
                  </p>
                </article>
              </div>
            </div>
          </div>
        </section>

        <section className="border-b border-border py-16" aria-labelledby="capabilities-heading">
          <div className="mx-auto max-w-6xl px-6">
            <div className="flex max-w-2xl flex-col gap-2">
              <p className="text-sm font-medium text-primary">Engineering coverage</p>
              <h2 id="capabilities-heading" className="text-2xl font-bold text-foreground sm:text-3xl">
                Every check stays tied to the commit it ran on.
              </h2>
              <p className="text-sm text-muted-foreground">
                Layout, supply chain and manufacturing all reported the same way, so nothing needs translating.
              </p>
            </div>
            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {capabilities.map((capability) => (
                <article key={capability.title} className="rounded-md border border-border bg-card p-4">
                  <span className="text-xs uppercase text-muted-foreground">{capability.eyebrow}</span>
                  <h3 className="mt-1 text-base font-bold text-foreground">{capability.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{capability.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="border-b border-border py-16" aria-labelledby="trust-heading">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-6 lg:grid-cols-[3fr_2fr] lg:items-start">
            <div className="flex flex-col gap-2">
              <p className="text-sm font-medium text-primary">Trust boundary</p>
              <h2 id="trust-heading" className="text-2xl font-bold text-foreground sm:text-3xl">
                Your repository stays the source of truth.
              </h2>
              <p className="text-sm text-muted-foreground">
                BoardReadyOps keeps your source and repository-owned workflow logs in GitHub. The hosted control plane
                can retain normalized findings, run metadata, audit events and optional managed artifacts under its
                data-lifecycle policy; it does not require taking custody of your source files.
              </p>
            </div>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs uppercase text-muted-foreground">Source of truth</dt>
                <dd className="mt-1 text-sm text-foreground">
                  Repository commit and protected GitHub workflow evidence
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-muted-foreground">Investigation</dt>
                <dd className="mt-1 text-sm text-foreground">
                  Findings and file details only — never your board design itself
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-muted-foreground">Decision trail</dt>
                <dd className="mt-1 text-sm text-foreground">
                  Check Run, publication state, attempts, checksums, and audit boundary
                </dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="border-b border-border py-16" aria-labelledby="release-guide-heading">
          <div className="mx-auto max-w-6xl px-6">
            <div className="flex max-w-2xl flex-col gap-2">
              <p className="text-sm font-medium text-primary">How to read a release decision</p>
              <h2 id="release-guide-heading" className="text-2xl font-bold text-foreground sm:text-3xl">
                Evidence is useful when another engineer can reproduce the reasoning.
              </h2>
              <p className="text-sm text-muted-foreground">
                BoardReadyOps is built around a small set of release principles that make hardware evidence easier to
                review now and easier to audit later.
              </p>
            </div>
            <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2">
              {releaseGuides.map((guide) => (
                <article key={guide.title}>
                  <h3 className="text-base font-bold text-foreground">{guide.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{guide.body}</p>
                </article>
              ))}
            </div>
            <section
              className="mt-10 rounded-md border border-border bg-card p-6"
              aria-labelledby="evidence-checklist-heading"
            >
              <h3 id="evidence-checklist-heading" className="text-base font-bold text-foreground">
                A reviewable release-evidence checklist
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                A green verdict should be explainable without access to the original engineer's workstation. These are
                the evidence categories a reviewer should expect to trace.
              </p>
              <ol className="mt-4 flex list-decimal flex-col gap-2 pl-5 text-sm">
                {releaseEvidenceChecklist.map((entry) => (
                  <li key={entry.title}>
                    <strong className="text-foreground">{entry.title}</strong>{" "}
                    <span className="text-muted-foreground">{entry.body}</span>
                  </li>
                ))}
              </ol>
            </section>

            <div className="mt-10">
              <h3 className="text-base font-bold text-foreground">Release-readiness questions</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Practical boundaries that keep the verdict understandable instead of turning it into a black box.
              </p>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {releaseFaq.map((entry) => (
                <article key={entry.question}>
                  <h3 className="text-sm font-bold text-foreground">{entry.question}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{entry.answer}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="border-b border-border py-16" id="glossary" aria-labelledby="glossary-heading">
          <div className="mx-auto max-w-6xl px-6">
            <div className="flex max-w-2xl flex-col gap-2">
              <p className="text-sm font-medium text-primary">Glossary</p>
              <h2 id="glossary-heading" className="text-2xl font-bold text-foreground sm:text-3xl">
                The hardware-release terms behind the verdict.
              </h2>
              <p className="text-sm text-muted-foreground">
                These definitions describe the evidence BoardReadyOps reports. For implementation details, continue to
                the canonical documentation; for the public machine-readable service contract, see OpenAPI.
              </p>
            </div>
            <details aria-label="Engineering glossary" className="mt-6 rounded-xl border border-border bg-card p-4">
              <summary className="min-h-10 cursor-pointer text-sm font-semibold text-foreground">
                Explore technical terms
              </summary>
              <dl className="mt-5 grid grid-cols-1 gap-6 border-t border-border pt-5 sm:grid-cols-2">
                {glossaryTerms.map((entry) => (
                  <div key={entry.term}>
                    <dt className="text-sm font-bold text-foreground">{entry.term}</dt>
                    <dd className="mt-1 text-sm text-muted-foreground">{entry.definition}</dd>
                  </div>
                ))}
              </dl>
            </details>
            <nav
              className="mt-8 flex flex-wrap gap-4 text-sm [&_a]:flex [&_a]:min-h-11 [&_a]:items-center md:[&_a]:min-h-0"
              aria-label="Technical discovery references"
            >
              <a href="https://docs.boardreadyops.com" className="text-primary hover:underline">
                Read the documentation
              </a>
              <a href={applicationHref("/openapi.json")} className="text-primary hover:underline">
                OpenAPI
              </a>
              <a href="/llms.txt" className="text-primary hover:underline">
                LLM discovery
              </a>
              <a href="/sitemap.md" className="text-primary hover:underline">
                Markdown sitemap
              </a>
            </nav>
          </div>
        </section>

        <section className="border-b border-border bg-muted py-16" aria-labelledby="landing-cta-heading">
          <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-primary">Next release</p>
              <h2 id="landing-cta-heading" className="text-2xl font-bold text-foreground sm:text-3xl">
                Check your next board before you order it.
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Suspense
                fallback={
                  <a className={`${buttonVariants({ variant: "default", size: "lg" })} gap-2`} href={installUrl}>
                    <span>Install on GitHub</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                }
              >
                <LandingHeroActions placement="next-release" />
              </Suspense>
            </div>
          </div>
        </section>
      </main>

      <footer className="py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-3 px-6 text-center sm:flex-row sm:justify-between sm:text-left">
          <span className="flex items-center gap-2 text-sm font-bold text-foreground">
            <BrandMarkIcon size={20} />
            BoardReadyOps
          </span>
          <p className="text-sm text-muted-foreground">
            Release readiness checks for hardware teams. Verify the exact source revision and evidence actually recorded
            before fabrication.
          </p>
          <a href="https://docs.boardreadyops.com" className="text-sm text-primary hover:underline">
            Documentation
          </a>
        </div>
      </footer>
    </div>
  );
}
