import { type Command, InvalidArgumentError } from "commander";
import {
  type BaselineCliOptions,
  captureBaselineCommand,
  clearBaselineCommand,
  diffBaselineCommand,
  pruneBaselineCommand,
  showBaselineCommand,
} from "./commands/baseline.js";
import { checkCommand } from "./commands/check.js";
import { type DoctorCommandOptions, doctorCommand } from "./commands/doctor.js";
import { explainCommand } from "./commands/explain.js";
import { type ExportChecksumsCliOptions, exportChecksumsCommand } from "./commands/export-checksums.js";
import { type FixCliOptions, fixCommand } from "./commands/fix.js";
import { type GenerateCliOptions, generateCommand } from "./commands/generate.js";
import { type InitCommandOptions, initCommand } from "./commands/init.js";
import { type ReleaseArchiveOptions, releaseArchiveCommand } from "./commands/manufacturing-archive.js";
import { mcpCommand } from "./commands/mcp.js";
import { type OrderOptions, orderCommand } from "./commands/order.js";
import { type PlanCliOptions, planCommand } from "./commands/plan.js";
import { type PolicyCommandOptions, policyCommand } from "./commands/policy.js";
import {
  type ReleaseDiffOptions,
  type ReleaseHandoffOptions,
  type ReleasePackOptions,
  type ReleasePrepareOptions,
  type ReleaseSignOptions,
  type ReleaseVerifyOptions,
  releaseAuditClausesCommand,
  releaseDiffCommand,
  releaseHandoffCommand,
  releasePackCommand,
  releasePrepareCommand,
  releaseSignCommand,
  releaseVerifyCommand,
} from "./commands/release.js";

import {
  type ReviewPublishOptions,
  type ReviewVerifyOptions,
  reviewPublishCommand,
  reviewVerifyCommand,
} from "./commands/review.js";
import { type ReviewFootprintDiffOptions, reviewFootprintDiffCommand } from "./commands/review-footprint-diff.js";
import { addCommonOptions, addRunOptions, type CommonCliOptions, runCommand } from "./commands/run.js";
import {
  type RunnerActivateCliOptions,
  type RunnerIssueEnrollmentCliOptions,
  type RunnerOutputFormat,
  type RunnerRevokeRegistrationCliOptions,
  type RunnerWorkCliOptions,
  runnerActivateCommand,
  runnerIssueEnrollmentCommand,
  runnerOnceCommand,
  runnerRevokeRegistrationCommand,
  runnerServeCommand,
} from "./commands/runner.js";
import { type SbomCliOptions, sbomCommand } from "./commands/sbom.js";
import { schemaCommand } from "./commands/schema.js";
import { vendorExplainCommand, vendorListCommand } from "./commands/vendor.js";
import { type ExportVerifyCliOptions, exportVerifyCommand } from "./commands/verify-export-attestation.js";

function collectOption(value: string, previous: string[]): string[] {
  return [...previous, value];
}

function addBaselineOptions(command: Command): Command {
  return command.option("--config <path>", "boardreadyops.yml location");
}

export function registerAllCommands(
  program: Command,
  streams: { stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream },
): void {
  addRunOptions(
    program
      .command("run")
      .description("check the project and show what to fix before ordering (the default command)")
      .argument("[path]", "directory to scan"),
  ).action(async (pathInput: string | undefined, options: CommonCliOptions) => {
    process.exitCode = await runCommand(pathInput, options, streams);
  });

  addRunOptions(
    program
      .command("check")
      .description("run all checks or one rule, for a build server or a script")
      .argument("[rule-or-path]")
      .argument("[path]", "directory to scan"),
  ).action(async (ruleOrPath: string | undefined, pathInput: string | undefined, options: CommonCliOptions) => {
    process.exitCode = await checkCommand(ruleOrPath, pathInput, options, streams);
  });

  addCommonOptions(program.command("plan").argument("[path]", "directory to scan"))
    .description("emit an agent-ready JSON remediation plan")
    .action(async (pathInput: string | undefined, options: PlanCliOptions) => {
      process.exitCode = await planCommand(pathInput, options, streams);
    });

  program
    .command("fix")
    .description("apply the automatic fixes that are available")
    .argument("[path]", "directory to fix")
    .option("--config <path>", "boardreadyops.yml location")
    .option("--rule <id>", "restrict to rule", collectOption, [])
    .option("--dry-run", "print planned diffs without writing files")
    .option("--interactive", "prompt before applying planned diffs")
    .option("--commit", "commit applied fixes with git")
    .option("--allow-dirty", "allow fixes when the git workspace is dirty")
    .option("--drc-report <path>", "KiCad DRC JSON report with suggested fixes")
    .action(async (pathInput: string | undefined, options: FixCliOptions) => {
      process.exitCode = await fixCommand(pathInput, options, streams);
    });

  program
    .command("mcp")
    .description("serve the read-only checks to an AI assistant on this computer (MCP over stdio)")
    .action(async () => {
      process.exitCode = await mcpCommand();
    });

  program
    .command("doctor")
    .description("check this computer and folder: Node.js, KiCad and project files")
    .option("--format <format>", "text or json", "text")
    .option("--check <name>", "run one doctor check")
    .option("--config <path>", "boardreadyops.yml location")
    .action(async (options: DoctorCommandOptions) => {
      process.exitCode = await doctorCommand(options, streams);
    });

  program
    .command("explain")
    .description("show what a rule looked at in this project")
    .argument("<rule-id>", "rule identifier")
    .argument("[path]", "directory to inspect")
    .action(async (ruleId: string, pathInput: string | undefined) => {
      process.exitCode = await explainCommand(ruleId, pathInput, streams);
    });

  program
    .command("schema")
    .description("print the JSON schema of a file or report")
    .argument("[name]", "agent-plan, config, doctor, findings, generate, hbom, pinmap, or review-publish", "config")
    .action((name: string | undefined) => {
      process.exitCode = schemaCommand(name, streams);
    });

  function registerHandoffCommand(cmd: ReturnType<Command["command"]>): void {
    cmd
      .option("--profile <id>", "vendor profile id (e.g. jlcpcb, pcbway, oshpark)", "jlcpcb")
      .option("--service <service>", "override vendor service: fabrication, assembly, or fabrication+assembly")
      .option("--output <path>", "handoff package output directory", "build/boardreadyops-handoff")
      .option("--format <format>", "text or json", "text")
      .option("--no-zip", "skip creating a zip archive of the handoff package")
      .action(async (pathInput: string | undefined, options: ReleaseHandoffOptions) => {
        process.exitCode = await releaseHandoffCommand(pathInput, options, streams);
      });
  }

  const release = program.command("release").description("create and verify hardware release evidence bundles");
  addCommonOptions(release.command("pack").argument("[path]", "directory to scan"))
    .option("--output <path>", "release evidence bundle output directory", "build/boardreadyops-release")
    .option("--include-generated <path>", "directory of generated outputs to include in the bundle")
    .option("--provenance-source <uri>", "source URI for provenance metadata")
    .option("--provenance-attestation <uri>", "attestation URI for provenance metadata")
    .action(async (pathInput: string | undefined, options: ReleasePackOptions) => {
      process.exitCode = await releasePackCommand(pathInput, options, streams);
    });
  addCommonOptions(release.command("prepare").argument("[path]", "directory to scan"))
    .option("--output <path>", "release output directory", "build/boardreadyops-release")
    .option("--skip-generate", "skip the artifact generation stage")
    .action(async (pathInput: string | undefined, options: ReleasePrepareOptions) => {
      process.exitCode = await releasePrepareCommand(pathInput, options, streams);
    });
  release
    .command("archive")
    .description("generate an unsigned, locally source-verified KiCad fabrication ZIP")
    .argument("[path]", "clean KiCad Git checkout")
    .requiredOption("--reviewed-source-sha <sha>", "exact reviewed Git commit SHA")
    .option("--generated <path>", "directory for KiCad output files", "build/boardreadyops-manufacturing/outputs")
    .option("--output <path>", "unsigned manufacturing ZIP path", "build/boardreadyops-manufacturing.zip")
    .option("--kicad-cli <path>", "explicit kicad-cli executable path")
    .action(async (pathInput: string | undefined, options: ReleaseArchiveOptions) => {
      process.exitCode = await releaseArchiveCommand(pathInput, options, streams);
    });
  registerHandoffCommand(release.command("handoff").argument("[path]", "directory to scan"));
  addCommonOptions(
    release
      .command("diff")
      .argument("<previous>", "previous release report JSON or evidence bundle directory")
      .argument("[path]", "directory to scan"),
  )
    .option("--output <path>", "write the release diff JSON to a file")
    .option("--html <path>", "write an HTML release diff dashboard to a file")
    .action(async (previous: string, pathInput: string | undefined, options: ReleaseDiffOptions) => {
      process.exitCode = await releaseDiffCommand(previous, pathInput, options, streams);
    });
  release
    .command("audit-clauses")
    .description("export self-reported Release Passport fields by reviewer-supplied clause, not compliance")
    .argument("<passport>", "Release Passport JSON file")
    .requiredOption("--mappings <path>", "reviewer-provided clause mapping JSON array")
    .option("--format <format>", "output format: json or markdown", "json")
    .action(async (passportPath: string, options: { mappings: string; format: "json" | "markdown" }) => {
      process.exitCode = await releaseAuditClausesCommand(passportPath, options, streams);
    });
  release
    .command("sign")
    .argument("[bundle]", "release evidence bundle directory")
    .option("--key <path>", "Ed25519 private key PEM used to sign the manifest")
    .action(async (bundleInput: string | undefined, options: ReleaseSignOptions) => {
      process.exitCode = await releaseSignCommand(bundleInput, options, streams);
    });
  release
    .command("verify")
    .argument("[bundle]", "release evidence bundle directory")
    .option("--format <format>", "text or json", "text")
    .option("--strict-coverage", "fail if the bundle contains files not covered by its manifest")
    .option("--public-key <path>", "Ed25519 public key PEM to require and verify a signed manifest")
    .option(
      "--trust-store <path>",
      "JSON trust store (array of {keyId, publicKey, validFrom, validUntil?, revokedAt?}) to verify against instead of a single --public-key, supporting key rotation and revocation",
    )
    .action(async (bundleInput: string | undefined, options: ReleaseVerifyOptions) => {
      process.exitCode = await releaseVerifyCommand(bundleInput, options, streams);
    });

  const handoff = program.command("handoff").description("create vendor-specific manufacturer handoff packages");
  registerHandoffCommand(
    handoff
      .command("create")
      .argument("[path]", "directory to scan for manufacturing outputs")
      .description("create a vendor-specific manufacturer handoff package and zip archive"),
  );

  const order = program
    .command("order")
    .argument("[path]", "directory to scan")
    .description("check the board and write a fabrication order package (ZIP) for a manufacturer")
    .option(`--for <manufacturer>`, "jlcpcb, pcbway or generic")
    .option(`--out <path>`, "ZIP file to write")
    .option("--dry-run", "list the files without writing the package");
  addCommonOptions(order).action(async (pathInput: string | undefined, options: OrderOptions) => {
    process.exitCode = await orderCommand(pathInput, options, streams);
  });

  addCommonOptions(program.command("policy").argument("[path]", "directory to scan"))
    .description("evaluate release policy, including opt-in signed source-to-export trust")
    .option("--simulate", "evaluate and report the policy without affecting the exit code")
    .option("--manifest <path>", "manufacturing export manifest relative to checked-out root")
    .option("--repository <owner/name>", "independently authorized target repository")
    .option("--repository-id <id>", "numeric immutable target repository ID")
    .option("--reviewed-source-sha <sha>", "independently approved exact source commit")
    .option("--source-ref <ref>", "expected GitHub source ref")
    .option("--workflow <path>", "trusted .github/workflows/...yml signer path")
    .option("--event <event>", "authorized GitHub event")
    .option("--run-id <id>", "authorized GitHub Actions run ID")
    .option("--run-attempt <number>", "exact attempt to reject replay")
    .option("--bundle <path>", "offline Sigstore bundle from the authorized provider")
    .action(async (pathInput: string | undefined, options: PolicyCommandOptions) => {
      process.exitCode = await policyCommand(pathInput, options, streams);
    });

  const vendor = program.command("vendor").description("inspect manufacturing vendor profiles");
  vendor
    .command("list")
    .option("--format <format>", "text or json", "text")
    .action((options: { format?: "text" | "json" }) => {
      process.exitCode = vendorListCommand(options, streams);
    });
  vendor
    .command("explain")
    .argument("<profile>", "vendor profile id")
    .option("--format <format>", "text or json", "text")
    .action((profile: string, options: { format?: "text" | "json" }) => {
      process.exitCode = vendorExplainCommand(profile, options, streams);
    });

  program
    .command("sbom")
    .description("write a hardware bill of materials (CycloneDX)")
    .argument("[path]", "directory to scan")
    .option("--config <path>", "boardreadyops.yml location")
    .option("--project <path>", "specific .kicad_pro")
    .option("--bom <path>", "BOM source path or auto")
    .option("--variant <name>", "KiCad variant name")
    .option("--output <path>", "CycloneDX HBOM output path, or - for stdout", "build/hbom.json")
    .option("--format <format>", "SBOM format: cyclonedx. spdx is reserved for a future release.", "cyclonedx")
    .action(async (pathInput: string | undefined, options: SbomCliOptions) => {
      process.exitCode = await sbomCommand(pathInput, options, streams);
    });

  program
    .command("generate")
    .description("generate first-party KiCad manufacturing outputs (Gerbers, drill, BOM, positions, PDFs)")
    .argument("[path]", "directory to scan")
    .option("--config <path>", "boardreadyops.yml location")
    .option("--project <path>", "specific .kicad_pro")
    .option("--variant <name>", "KiCad variant name")
    .option("--recipe <path>", "generation recipe JSON path")
    .option("--output <path>", "output directory for generated artifacts", "build/boardreadyops-generate")
    .option("--kicad-cli <path>", "explicit kicad-cli executable path")
    .option("--reviewed-source-sha <sha>", "fail-closed pinned Git commit check (trusted runner only)")
    .option("--format <format>", "text or json", "text")
    .action(async (pathInput: string | undefined, options: GenerateCliOptions) => {
      process.exitCode = await generateCommand(pathInput, options, streams);
    });

  program
    .command("export-checksums")
    .description("recheck reviewed manufacturing source and all generated bytes for attestation")
    .argument("<path>", "target repository root")
    .requiredOption("--manifest <path>", "generated export manifest relative to root")
    .requiredOption("--reviewed-source-sha <sha>", "independently pinned 40-char Git commit SHA")
    .action(async (pathInput: string, options: ExportChecksumsCliOptions) => {
      process.exitCode = await exportChecksumsCommand(pathInput, options, streams);
    });

  program
    .command("verify-export-attestation")
    .description("independently verify signed export bytes and trusted target workflow identity")
    .argument("<path>", "checked-out target repository root")
    .requiredOption("--manifest <path>", "generated manifest relative to the root")
    .requiredOption("--repository <owner/name>", "independently authorized target repository")
    .requiredOption("--repository-id <id>", "numeric immutable target repository ID")
    .requiredOption("--reviewed-source-sha <sha>", "independently approved source commit")
    .requiredOption("--source-ref <ref>", "expected refs/heads/... identity")
    .requiredOption("--workflow <path>", "expected .github/workflows/...yml path")
    .requiredOption("--event <event>", "expected GitHub event, typically workflow_dispatch")
    .requiredOption("--run-id <id>", "independently authorized GitHub Actions run ID")
    .requiredOption("--run-attempt <number>", "exact run attempt (reject replay)")
    .option("--bundle <path>", "offline Sigstore bundle downloaded from trusted provider")
    .action(async (pathInput: string, options: ExportVerifyCliOptions) => {
      process.exitCode = await exportVerifyCommand(pathInput, options, streams);
    });

  program
    .command("init")
    .description("write a configuration file and, if wanted, a GitHub workflow")
    .option("-i, --interactive", "prompt for configuration details")
    .option("--profile <profile>", "configuration profile: basic, ci, manufacturing, strict", "basic")
    .option("--workflow <type>", "generate GitHub Actions workflow (github)")
    .option("--output <path>", "output directory for generated files")
    .option("--force", "overwrite existing files")
    .action(async (options: InitCommandOptions) => {
      process.exitCode = await initCommand(process.cwd(), options, streams);
    });

  const runner = program.command("runner").description("operate a customer-controlled self-hosted worker");
  runner
    .command("issue-enrollment")
    .description("issue a one-time runner enrollment token from a control-plane database")
    .requiredOption("--database-url-file <path>", "root-readable file containing the PostgreSQL URL")
    .requiredOption("--installation-id <uuid>", "tenant installation UUID")
    .requiredOption("--name <name>", "unique runner registration name")
    .requiredOption("--token-output <path>", "new root-only file for the one-time enrollment token")
    .option("--scope <scope>", "installation, organization, or repository", runnerEnrollmentScope, "installation")
    .option("--repository <owner/name>", "allowed repository for repository scope", collectOption, [])
    .option("--ttl-seconds <seconds>", "token lifetime up to one hour", runnerTtlSeconds)
    .option("--format <format>", "text or json", runnerOutputFormat, "text")
    .action(async (options: RunnerIssueEnrollmentCliOptions) => {
      process.exitCode = await runnerIssueEnrollmentCommand(options, streams);
    });
  runner
    .command("revoke-registration")
    .description("permanently revoke a runner registration and pending enrollment tokens")
    .requiredOption("--database-url-file <path>", "root-readable file containing the PostgreSQL URL")
    .requiredOption("--installation-id <uuid>", "tenant installation UUID")
    .requiredOption("--registration-id <uuid>", "runner registration UUID")
    .requiredOption("--actor-id <id>", "stable auditable operator identity")
    .requiredOption("--reason <code>", "allowlisted revocation reason", runnerRevocationReason)
    .option("--format <format>", "text or json", runnerOutputFormat, "text")
    .action(async (options: RunnerRevokeRegistrationCliOptions) => {
      process.exitCode = await runnerRevokeRegistrationCommand(options, streams);
    });
  runner
    .command("activate")
    .description("activate a runner identity using a one-time enrollment token file")
    .requiredOption("--url <url>", "BoardReadyOps control-plane origin")
    .requiredOption("--enrollment-token-file <path>", "root-readable file containing the one-time token")
    .option("--identity-dir <path>", "directory for the runner identity and Ed25519 keypair")
    .option("--capability <value>", "runner capability selector", collectOption, [])
    .option("--label <value>", "runner claim label", collectOption, [])
    .option("--format <format>", "text or json", runnerOutputFormat, "text")
    .action(async (options: RunnerActivateCliOptions) => {
      process.exitCode = await runnerActivateCommand(options, streams);
    });
  const addRunnerWorkOptions = (command: Command): Command =>
    command
      .option("--identity <path>", "runner identity JSON file")
      .option("--workspace-root <path>", "private root for ephemeral source workspaces")
      .option("--repository-mirror-root <path>", "customer-controlled bare repository mirror root")
      .option("--heartbeat-seconds <seconds>", "lease heartbeat interval", runnerSeconds, 30)
      .option("--poll-seconds <seconds>", "empty-queue and failure retry interval", runnerSeconds, 15)
      .option("--no-require-kicad", "allow execution without kicad-cli")
      .option(
        "--manufacturing-draft-upload",
        "explicitly upload an unsigned, unapproved manufacturing draft for a public non-safe-mode run",
      )
      .option("--keep-workspace", "retain the checked-out workspace after completion")
      .option(
        "--artifact-mode <mode>",
        "artifact handling: control-plane, metadata-only or customer-managed",
        runnerArtifactMode,
        "control-plane",
      )
      .option("--customer-artifact-root <path>", "private customer-owned artifact directory (customer-managed mode)")
      .option("--format <format>", "text or json", runnerOutputFormat, "text");
  addRunnerWorkOptions(runner.command("once").description("claim and process at most one runner job")).action(
    async (options: RunnerWorkCliOptions) => {
      process.exitCode = await runnerOnceCommand(options, streams);
    },
  );
  addRunnerWorkOptions(runner.command("serve").description("poll continuously and process runner jobs")).action(
    async (options: RunnerWorkCliOptions) => {
      process.exitCode = await runnerServeCommand(options, streams);
    },
  );

  const baseline = program.command("baseline").description("capture and maintain finding baselines");
  addBaselineOptions(baseline.command("capture").argument("[path]", "directory to scan")).action(
    async (pathInput: string | undefined, options: BaselineCliOptions) => {
      process.exitCode = await captureBaselineCommand(pathInput, options, streams);
    },
  );
  addBaselineOptions(baseline.command("diff").argument("[path]", "directory to scan")).action(
    async (pathInput: string | undefined, options: BaselineCliOptions) => {
      process.exitCode = await diffBaselineCommand(pathInput, options, streams);
    },
  );
  addBaselineOptions(baseline.command("clear").argument("[path]", "directory to scan")).action(
    async (pathInput: string | undefined, options: BaselineCliOptions) => {
      process.exitCode = await clearBaselineCommand(pathInput, options, streams);
    },
  );
  addBaselineOptions(baseline.command("show").argument("[path]", "directory to scan")).action(
    async (pathInput: string | undefined, options: BaselineCliOptions) => {
      process.exitCode = await showBaselineCommand(pathInput, options, streams);
    },
  );
  addBaselineOptions(baseline.command("prune").argument("[path]", "directory to scan")).action(
    async (pathInput: string | undefined, options: BaselineCliOptions) => {
      process.exitCode = await pruneBaselineCommand(pathInput, options, streams);
    },
  );

  const review = program.command("review").description("manage and publish hardware reviews");
  addCommonOptions(
    review
      .command("publish")
      .description("publish hardware review and evidence pack to cloud")
      .argument("[path]", "directory to scan")
      .option("--base <commit>", "base git commit or run id for diff computation")
      .option("--head <commit>", "head git commit (defaults to HEAD)")
      .option("--upload <mode>", "upload mode: metadata, snapshots, or source", "metadata")
      .option(
        "--native-visuals",
        "explicitly upload KiCad-native PCB/schematic artwork (may disclose detailed design IP)",
      )
      .option("--share-bom", "explicitly share the committed project's observed BOM (not fabrication approval)")
      .option("--share-footprint-summary", "opt in to publishing PCB change counts and source hashes")
      .option("--pcb <path>", "tracked PCB path required for opted-in change summary")
      .option("--dry-run", "simulate review publish without uploading")
      .option("--bundle <file>", "save an opt-in Review evidence file for signed-in browser publication (no upload)")
      .option("--token <token>", "workspace API token")
      .option("--server <url>", "BoardReadyOps cloud server URL")
      .option("--title <title>", "review title")
      .option("--repo <repo>", "target repository identifier")
      .option("--pr <number>", "pull request number", Number),
  ).action(async (pathInput: string | undefined, options: ReviewPublishOptions) => {
    process.exitCode = await reviewPublishCommand(pathInput, options, streams);
  });

  review
    .command("footprint-diff")
    .description("compare exact Git PCB footprint facts offline without uploading design sources")
    .argument("[path]", "local Git checkout (defaults to current directory)")
    .requiredOption("--base <ref>", "base Git revision")
    .requiredOption("--head <ref>", "head Git revision")
    .requiredOption("--pcb <path>", "repository-relative tracked .kicad_pcb file")
    .option("--format <format>", "text, json or summary-json (counts/digests only)", "text")
    .action((pathInput: string | undefined, options: ReviewFootprintDiffOptions) => {
      process.exitCode = reviewFootprintDiffCommand(pathInput, options, streams);
    });

  addCommonOptions(
    review
      .command("verify")
      .description("cryptographically verify a hardware review evidence ledger offline")
      .argument("[path]", "path to evidence-ledger.json or review bundle directory")
      .option("--ledger <path>", "explicit path to evidence-ledger.json")
      .option("--digest <sha>", "expected composite evidence digest")
      .option("--artifacts <path>", "directory containing local artifacts to verify"),
  ).action(async (pathInput: string | undefined, options: ReviewVerifyOptions) => {
    process.exitCode = await reviewVerifyCommand(pathInput, options, streams);
  });
}

function runnerSeconds(value: string): number {
  if (!/^[1-9]\d*$/u.test(value)) {
    throw new InvalidArgumentError("Runner interval must be a positive integer.");
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed > 300) {
    throw new InvalidArgumentError("Runner interval must not exceed 300 seconds.");
  }
  return parsed;
}

function runnerRevocationReason(value: string): RunnerRevokeRegistrationCliOptions["reason"] {
  const values = [
    "credential-rotation",
    "host-decommissioned",
    "policy-change",
    "operator-request",
    "suspected-compromise",
  ] as const;
  if (!values.includes(value as (typeof values)[number])) {
    throw new InvalidArgumentError(`Runner revocation reason must be one of: ${values.join(", ")}.`);
  }
  return value as RunnerRevokeRegistrationCliOptions["reason"];
}

function runnerArtifactMode(value: string): RunnerWorkCliOptions["artifactMode"] {
  if (value !== "control-plane" && value !== "metadata-only" && value !== "customer-managed") {
    throw new InvalidArgumentError("Runner artifact mode must be control-plane, metadata-only or customer-managed.");
  }
  return value;
}

function runnerOutputFormat(value: string): RunnerOutputFormat {
  if (value !== "text" && value !== "json") {
    throw new InvalidArgumentError("Runner format must be text or json.");
  }
  return value;
}

function runnerTtlSeconds(value: string): number {
  if (!/^[1-9]\d*$/u.test(value)) {
    throw new InvalidArgumentError("Runner token TTL must be a positive integer.");
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed > 3600) {
    throw new InvalidArgumentError("Runner token TTL must not exceed 3600 seconds.");
  }
  return parsed;
}

function runnerEnrollmentScope(value: string): "installation" | "organization" | "repository" {
  if (value !== "installation" && value !== "organization" && value !== "repository") {
    throw new InvalidArgumentError("Runner enrollment scope must be installation, organization, or repository.");
  }
  return value;
}
