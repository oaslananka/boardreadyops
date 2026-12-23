import { z } from "zod";
import { redactControlCharacters } from "../../util/strings.js";

const kicadDiagnosticSchema = z
  .object({
    rule: z.string().optional(),
    ruleId: z.string().optional(),
    type: z.string().optional(),
    key: z.string().optional(),
    severity: z.string().optional(),
    message: z.string().optional(),
    description: z.string().optional(),
    file: z.string().optional(),
    path: z.string().optional(),
    line: z.number().int().positive().optional(),
    column: z.number().int().positive().optional(),
  })
  .passthrough();

const looseReportSchema = z
  .object({
    diagnostics: z.array(kicadDiagnosticSchema).optional(),
    errors: z.array(kicadDiagnosticSchema).optional(),
    warnings: z.array(kicadDiagnosticSchema).optional(),
  })
  .passthrough();

export interface KicadDiagnostic {
  ruleId?: string | undefined;
  severity?: string | undefined;
  message: string;
  file?: string | undefined;
  line?: number | undefined;
  column?: number | undefined;
  /** Report-level coordinate units, kept outside raw so existing fingerprints do not change. */
  coordinateUnits?: string | undefined;
  raw: Record<string, unknown>;
}

export interface ParseKicadDiagnosticsOptions {
  allowLoose?: boolean;
}

type KicadReportKind = "drc" | "erc";

const KICAD_SCHEMA_KIND_PATTERN = /(?:^|\/)(drc|erc)\.[^/]*$/i;

export function parseKicadDiagnostics(
  reportText: string,
  fallbackRule: string,
  options: ParseKicadDiagnosticsOptions = {},
): KicadDiagnostic[] {
  if (!reportText.trim()) {
    throw new Error(`KiCad ${fallbackRule.toUpperCase()} report is empty`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(reportText);
  } catch {
    throw new Error(`Invalid KiCad ${fallbackRule.toUpperCase()} report format: not valid JSON.`);
  }
  if (isKicadReportDocument(parsed)) {
    const report: Record<string, unknown> = parsed;
    const kind = detectKicadReportKind(report);
    if (kind === undefined) {
      throw new Error(
        `Unsupported KiCad ${fallbackRule.toUpperCase()} report format: cannot determine the report kind (${schemaHint(report)}).`,
      );
    }
    if (kind !== fallbackRule) {
      throw new Error(
        `Expected a KiCad ${fallbackRule.toUpperCase()} report but got ${kindArticle(kind)} ${kind.toUpperCase()} report (${schemaHint(report)})`,
      );
    }
    return parseKicadReport(report, kind, fallbackRule);
  }
  if (options.allowLoose && isLooseDiagnosticReport(parsed)) {
    return parseLooseReport(parsed, fallbackRule);
  }
  throw new Error(unsupportedReportMessage(fallbackRule));
}

function kindArticle(kind: KicadReportKind): string {
  return kind === "erc" ? "an" : "a";
}

function unsupportedReportMessage(fallbackRule: string): string {
  return `Unsupported KiCad ${fallbackRule.toUpperCase()} report format: expected a KiCad JSON report ($schema or known KiCad report fields).`;
}

function isKicadReportDocument(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) {
    return false;
  }
  if (typeof value.$schema === "string") {
    return true;
  }
  return (
    hasField(value, "violations") ||
    hasField(value, "unconnected_items") ||
    hasField(value, "schematic_parity") ||
    hasField(value, "sheets") ||
    hasField(value, "ignored_checks") ||
    hasField(value, "coordinate_units")
  );
}

function hasField(container: Record<string, unknown>, field: string): boolean {
  return Object.hasOwn(container, field);
}

function detectKicadReportKind(value: Record<string, unknown>): KicadReportKind | undefined {
  if (typeof value.$schema === "string") {
    const match = KICAD_SCHEMA_KIND_PATTERN.exec(value.$schema);
    const kind = match?.[1];
    if (kind) {
      return kind.toLowerCase() as KicadReportKind;
    }
  }
  // Known KiCad report fields: a DRC report carries violations (and may
  // carry unconnected_items/schematic_parity); an ERC report carries sheets.
  if (hasField(value, "violations") || hasField(value, "unconnected_items") || hasField(value, "schematic_parity")) {
    return "drc";
  }
  if (hasField(value, "sheets")) {
    return "erc";
  }
  return undefined;
}

function parseKicadReport(
  report: Record<string, unknown>,
  kind: KicadReportKind,
  fallbackRule: string,
): KicadDiagnostic[] {
  const diagnostics: KicadDiagnostic[] = [];
  const coordinateUnits = typeof report.coordinate_units === "string" ? report.coordinate_units : undefined;
  if (kind === "drc") {
    parseDrcReport(report, diagnostics, fallbackRule, coordinateUnits);
  } else {
    parseErcReport(report, diagnostics, fallbackRule, coordinateUnits);
  }
  // ignored_checks is deliberately never read.
  return diagnostics;
}

function parseDrcReport(
  report: Record<string, unknown>,
  diagnostics: KicadDiagnostic[],
  fallbackRule: string,
  coordinateUnits: string | undefined,
): void {
  if (!hasField(report, "violations")) {
    throw new Error(`Invalid KiCad report: missing required field "violations", ${schemaHint(report)}.`);
  }
  collectDiagnosticList(
    requireList(report.violations, "violations", schemaHint(report)),
    diagnostics,
    fallbackRule,
    coordinateUnits,
  );
  if (hasField(report, "unconnected_items")) {
    collectDiagnosticList(
      requireList(report.unconnected_items, "unconnected_items", schemaHint(report)),
      diagnostics,
      fallbackRule,
      coordinateUnits,
    );
  }
  if (hasField(report, "schematic_parity")) {
    collectDiagnosticList(
      requireList(report.schematic_parity, "schematic_parity", schemaHint(report)),
      diagnostics,
      fallbackRule,
      coordinateUnits,
    );
  }
}

function parseErcReport(
  report: Record<string, unknown>,
  diagnostics: KicadDiagnostic[],
  fallbackRule: string,
  coordinateUnits: string | undefined,
): void {
  if (!hasField(report, "sheets")) {
    throw new Error(`Invalid KiCad report: missing required field "sheets", ${schemaHint(report)}.`);
  }
  for (const sheet of requireList(report.sheets, "sheets", schemaHint(report))) {
    if (!isRecord(sheet)) {
      throw new Error(`Invalid KiCad ERC report: sheet entry must be an object, ${schemaHint(report)}.`);
    }
    if (!hasField(sheet, "violations")) {
      throw new Error(`Invalid KiCad report: missing required field "violations", ${schemaHint(report)}.`);
    }
    collectSheetDiagnostics(sheet, diagnostics, fallbackRule, coordinateUnits);
  }
}

function collectSheetDiagnostics(
  sheet: Record<string, unknown>,
  diagnostics: KicadDiagnostic[],
  fallbackRule: string,
  coordinateUnits: string | undefined,
): void {
  const violations = requireList(sheet.violations, "violations", schemaHint(sheet));
  const sheetDiagnostics: KicadDiagnostic[] = [];
  collectDiagnosticList(violations, sheetDiagnostics, fallbackRule, coordinateUnits);
  for (const diagnostic of sheetDiagnostics) {
    if (typeof sheet.path === "string") {
      diagnostic.raw.sheet = sheet.path;
    }
    if (typeof sheet.uuid_path === "string") {
      diagnostic.raw.sheet_uuid_path = sheet.uuid_path;
    }
    diagnostics.push(diagnostic);
  }
}

function requireList(value: unknown, field: string, hint: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new TypeError(`Invalid KiCad report: field "${field}" must be a list, ${hint}.`);
  }
  return value;
}

function collectDiagnosticList(
  items: unknown[],
  output: KicadDiagnostic[],
  fallbackRule: string,
  coordinateUnits: string | undefined,
): void {
  for (const item of items) {
    const diagnostic = normalizeKiCadDiagnosticEntry(item, fallbackRule);
    if (coordinateUnits !== undefined) {
      diagnostic.coordinateUnits = coordinateUnits;
    }
    if (coordinateUnits === "mm") {
      diagnostic.raw.coordinate_units = "mm";
    }
    output.push(diagnostic);
  }
}

function normalizeKiCadDiagnosticEntry(item: unknown, fallbackRule: string): KicadDiagnostic {
  if (!isRecord(item)) {
    throw new TypeError(`Invalid KiCad diagnostic entry: expected an object, got ${describeUnknown(item)}.`);
  }
  const schemaResult = kicadDiagnosticSchema.safeParse(item);
  if (!schemaResult.success) {
    throw new Error(`Invalid KiCad diagnostic entry: ${firstZodIssueMessage(schemaResult.error)}`);
  }
  const message = firstUsableText(item);
  if (message === undefined) {
    if (typeof item.type !== "string") {
      throw new TypeError(
        `Invalid KiCad diagnostic entry: no usable field (expected a message, description, or type), got ${describeUnknown(item)}.`,
      );
    }
    const syntheticMessage = `KiCad reported ${item.type} without a description`;
    return {
      ruleId: item.type,
      severity: optionalString(item.severity),
      message: syntheticMessage,
      file: optionalString(item.file) ?? optionalString(item.path),
      line: optionalInt(item.line),
      column: optionalInt(item.column),
      raw: { ...item, message: syntheticMessage },
    };
  }
  return {
    ruleId: ruleIdFromEntry(item) ?? fallbackRule,
    severity: optionalString(item.severity),
    message,
    file: optionalString(item.file) ?? optionalString(item.path),
    line: optionalInt(item.line),
    column: optionalInt(item.column),
    raw: { ...item },
  };
}

function ruleIdFromEntry(item: Record<string, unknown>): string | undefined {
  if (typeof item.ruleId === "string" && item.ruleId.length > 0) {
    return item.ruleId;
  }
  if (typeof item.rule === "string" && item.rule.length > 0) {
    return item.rule;
  }
  if (typeof item.type === "string" && item.type.length > 0) {
    return item.type;
  }
  if (typeof item.key === "string" && item.key.length > 0) {
    return item.key;
  }
  return undefined;
}

function firstUsableText(item: Record<string, unknown>): string | undefined {
  if (typeof item.message === "string" && item.message.length > 0) {
    return item.message;
  }
  if (typeof item.description === "string" && item.description.length > 0) {
    return item.description;
  }
  return undefined;
}

function firstZodIssueMessage(error: z.ZodError): string {
  return error.issues
    .slice(0, 1)
    .map((issue) => `field "${issue.path.map(String).join(".")}": ${issue.message}`)
    .join("");
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function optionalInt(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : undefined;
}

function describeUnknown(value: unknown): string {
  if (value === null) {
    return "null";
  }
  if (Array.isArray(value)) {
    return "array";
  }
  return typeof value;
}

function schemaHint(value: Record<string, unknown>): string {
  const schema = value.$schema;
  if (typeof schema === "string") {
    return `$schema: ${lastSchemaPathPart(schema)}`;
  }
  return "no $schema declared";
}

function lastSchemaPathPart(schema: string): string {
  const withoutQueryOrFragment = schema.split(/[?#]/, 1)[0] ?? "";
  const slash = withoutQueryOrFragment.lastIndexOf("/");
  const lastPart = slash >= 0 ? withoutQueryOrFragment.slice(slash + 1) : withoutQueryOrFragment;
  return redactControlCharacters(lastPart)
    .replace(/[\r\n\t]/g, " ")
    .slice(0, 80);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// --- loose format (explicit legacy branch) ---

function isLooseDiagnosticReport(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) {
    return false;
  }
  return "diagnostics" in value || "errors" in value || "warnings" in value;
}

function parseLooseReport(report: Record<string, unknown>, fallbackRule: string): KicadDiagnostic[] {
  const parsed = looseReportSchema.safeParse(report);
  if (!parsed.success) {
    throw new Error(`Unsupported KiCad ${fallbackRule.toUpperCase()} report format: invalid diagnostics payload.`);
  }
  const diagnostics: KicadDiagnostic[] = [];
  for (const diagnostic of parsed.data.diagnostics ?? []) {
    diagnostics.push(normalizeKiCadDiagnosticEntry(diagnostic, fallbackRule));
  }
  for (const diagnostic of parsed.data.errors ?? []) {
    diagnostics.push(normalizeKiCadDiagnosticEntry(diagnostic, fallbackRule));
  }
  for (const diagnostic of parsed.data.warnings ?? []) {
    diagnostics.push(normalizeKiCadDiagnosticEntry(diagnostic, fallbackRule));
  }
  return diagnostics;
}
