import path from "node:path";
import type { RuleContext } from "../core/context.js";
import { type Finding, isExcludedInKicad, type Severity } from "../core/findings.js";
import { detectKicadCli, runKicadReport } from "../kicad/cli.js";
import type { KicadDiagnostic } from "../kicad/parsers/drc-report.js";
import { parseKicadReportItems } from "../kicad/parsers/report-items.js";
import type { FindingAffectedItem } from "../util/affected-item.js";
import { redactControlCharacters } from "../util/strings.js";
import { kicadSeverityToFindingSeverity } from "./drc/severity-map.js";
import { configuredSeverity, finding } from "./helpers.js";
import { explainKicadFinding } from "./kicad-help.js";

const MAX_SHEET_NAME_LENGTH = 256;
const EXCLUDED_NOTE = " (excluded in KiCad)";

export interface KicadReportRuleOptions {
  command: "drc" | "erc";
  groupRuleId: string;
  unavailableRuleId: string;
  unavailableMessage: string;
  resourceKind: Finding["resource"]["kind"];
  files(project: RuleContext["projects"][number]): string[];
  severity(context: RuleContext, kicadRule: string | undefined, fallback: Severity): Severity;
}

export async function runKicadReportRule(context: RuleContext, options: KicadReportRuleOptions): Promise<Finding[]> {
  const cli = await detectKicadCli(context.options.kicadCli, context.options.signal);
  if (!cli.found || !cli.path) {
    return [
      finding(context, {
        ruleId: options.unavailableRuleId,
        severity: context.options.requireKicad ? "high" : "info",
        message: options.unavailableMessage,
        path: ".",
        kind: "manifest",
      }),
    ];
  }
  const output: Finding[] = [];
  for (const project of context.projects) {
    for (const designFile of options.files(project)) {
      const absoluteFile = path.resolve(context.root, designFile);
      const hasSchematic = project.schematicFiles.length > 0;
      output.push(
        ...(await processDesignFileReport(context, cli.path, cli.version, options, absoluteFile, hasSchematic)),
      );
    }
  }
  return output;
}

// The location and item fields are report metadata added after the finding was
// fingerprinted, so findings that existed before this change keep their identity.
function enrichKicadFinding(base: Finding, diagnostic: KicadDiagnostic, command: "drc" | "erc"): Finding {
  const items = parseKicadReportItems(diagnostic.raw, diagnostic.coordinateUnits);
  const location = kicadFindingLocation(base.location, diagnostic, command, items);
  return {
    ...base,
    ...(isExcludedInKicad(base) ? { message: `${base.message}${EXCLUDED_NOTE}` } : {}),
    ...(location === undefined ? {} : { location }),
    ...(items.length === 0 ? {} : { affectedItems: items }),
  };
}

function kicadFindingLocation(
  base: Finding["location"],
  diagnostic: KicadDiagnostic,
  command: "drc" | "erc",
  items: FindingAffectedItem[],
): Finding["location"] {
  if (command === "erc") {
    const sheet = sheetName(diagnostic.raw.sheet);
    return sheet === undefined ? base : { ...base, sheet };
  }
  const item = boardItem(items);
  if (item === undefined) {
    return base;
  }
  const layer = item.layer ?? item.layers?.[0];
  return {
    ...base,
    boardCoordinates: {
      x: item.x,
      y: item.y,
      ...(layer !== undefined ? { layer } : {}),
      units: "mm",
    },
  };
}

type PositionedAffectedItem = FindingAffectedItem & { x: number; y: number };

function boardItem(items: FindingAffectedItem[]): PositionedAffectedItem | undefined {
  const positioned = items.filter(hasPosition);
  return (
    positioned.find((item) => item.kind !== "zone" && item.layer !== "Edge.Cuts") ??
    positioned.find((item) => item.kind !== "zone")
  );
}

function hasPosition(item: FindingAffectedItem): item is PositionedAffectedItem {
  return item.x !== undefined && item.y !== undefined;
}

function sheetName(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const name = redactControlCharacters(value).trim().slice(0, MAX_SHEET_NAME_LENGTH);
  return name.length > 0 ? name : undefined;
}

async function processDesignFileReport(
  context: RuleContext,
  cliPath: string,
  cliVersion: string | undefined,
  options: KicadReportRuleOptions,
  absoluteFile: string,
  hasSchematic: boolean,
): Promise<Finding[]> {
  const output: Finding[] = [];
  const result = await runKicadReport(cliPath, options.command, absoluteFile, {
    ...(context.options.variant ? { variant: context.options.variant } : {}),
    ...(cliVersion ? { version: cliVersion } : {}),
    ...(context.options.signal ? { signal: context.options.signal } : {}),
    ...(hasSchematic ? {} : { schematicParity: false }),
  });
  for (const diagnostic of result.diagnostics) {
    const severity =
      diagnostic.raw.excluded === true
        ? "info"
        : options.severity(context, diagnostic.ruleId, kicadSeverityToFindingSeverity(diagnostic.severity));
    const help = explainKicadFinding(diagnostic.ruleId, diagnostic.message);
    const base = finding(context, {
      ruleId: `${options.command}.${diagnostic.ruleId ?? "violation"}`,
      severity,
      message: diagnostic.message,
      path: diagnostic.file ?? absoluteFile,
      kind: options.resourceKind,
      line: diagnostic.line,
      column: diagnostic.column,
      details: diagnostic.raw,
      fix: help ?? { description: diagnostic.message },
    });
    output.push(enrichKicadFinding(base, diagnostic, options.command));
  }
  if (result.status === "failed" && result.diagnostics.length === 0 && result.error) {
    const fix = result.requiredVersion
      ? {
          description: "Use the KiCad version that saved this file.",
          steps: [
            `Install KiCad ${result.requiredVersion} or later.`,
            "If several versions are installed, select it with --kicad-cli or the kicad-cli input of the Action.",
          ],
        }
      : undefined;
    output.push(
      finding(context, {
        ruleId: options.groupRuleId,
        severity: configuredSeverity(context, options.groupRuleId, "high"),
        message: result.error,
        path: absoluteFile,
        kind: options.resourceKind,
        ...(fix ? { fix } : {}),
      }),
    );
  }
  return output;
}
