import { z } from "zod";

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
  raw: Record<string, unknown>;
}

type KicadReportKind = "drc" | "erc";

const KICAD_REPORT_FIELDS = [
  "violations",
  "unconnected_items",
  "schematic_parity",
  "sheets",
  "ignored_checks",
  "coordinate_units",
] as const;

const DRC_OPTIONAL_LIST_FIELDS = ["unconnected_items", "schematic_parity"] as const;

const DIAGNOSTIC_ENTRY_FIELDS = {
  type: "string",
  rule: "string",
  ruleId: "string",
  key: "string",
  severity: "string",
  message: "string",
  description: "string",
  file: "string",
  path: "string",
  line: "int",
  column: "int",
} as const;

const DIAGNOSTIC_ENTRY_FIELD_NAMES = Object.keys(DIAGNOSTIC_ENTRY_FIELDS) as Array<
  keyof typeof DIAGNOSTIC_ENTRY_FIELDS
>;

export function parseKicadDiagnostics(reportText: string, fallbackRule: string): KicadDiagnostic[] {
  if (!reportText.trim()) {
    return [];
  }
  const parsed = JSON.parse(reportText) as unknown;

  // Real KiCad reports are recognized first; a stray loose container field
  // (for example `warnings`) is not a KiCad report field and is ignored.
  if (isKicadReportDocument(parsed)) {
    const kind = detectKicadReportKind(parsed);
    if (kind === undefined) {
      throw new Error(
        `Unsupported KiCad ${fallbackRule.toUpperCase()} report format: cannot determine the report kind (${schemaHint(parsed)}).`,
      );
    }
    if (kind !== fallbackRule) {
      throw new Error(
        `Unsupported KiCad ${fallbackRule.toUpperCase()} report format: expected a ${kind} report, ${schemaHint(parsed)}`,
      );
    }
    return parseKicadReport(parsed, kind, fallbackRule);
  }
  if (isLooseDiagnosticReport(parsed)) {
    return parseLooseReport(parsed, fallbackRule);
  }
  throw new Error(unsupportedReportMessage(fallbackRule));
}

function unsupportedReportMessage(fallbackRule: string): string {
  return `Unsupported KiCad ${fallbackRule.toUpperCase()} report format: expected a KiCad JSON report ($schema or known KiCad report fields) or a diagnostics/errors/warnings object.`;
}

function isKicadReportDocument(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) {
    return false;
  }
  if (typeof value.$schema === "string") {
    return true;
  }
  return KICAD_REPORT_FIELDS.some((field) => field in value);
}

function detectKicadReportKind(value: Record<string, unknown>): KicadReportKind | undefined {
  if (typeof value.$schema === "string") {
    if (value.$schema.includes("erc")) {
      return "erc";
    }
    if (value.$schema.includes("drc")) {
      return "drc";
    }
  }
  // Known KiCad report fields: a DRC report carries violations (and may
  // carry unconnected_items/schematic_parity); an ERC report carries sheets.
  if ("violations" in value || "unconnected_items" in value || "schematic_parity" in value) {
    return "drc";
  }
  if ("sheets" in value) {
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
  const reportSchemaHint = schemaHint(report);

  if (kind === "drc") {
    // A DRC report must have the violations list; unconnected_items and
    // schematic_parity are optional but, when present, must be lists.
    collectDiagnosticList(requireListField(report, "violations"), diagnostics, fallbackRule, coordinateUnits);
    for (const field of DRC_OPTIONAL_LIST_FIELDS) {
      if (field in report) {
        collectDiagnosticList(requireListField(report, field), diagnostics, fallbackRule, coordinateUnits);
      }
    }
  } else {
    // An ERC report must have the sheets list; every sheet must have the
    // violations list.
    for (const sheet of requireListField(report, "sheets")) {
      if (!isRecord(sheet)) {
        throw new Error(`Invalid KiCad ERC report: sheet entry must be an object, ${reportSchemaHint}`);
      }
      collectSheetDiagnostics(sheet, diagnostics, fallbackRule, coordinateUnits, reportSchemaHint);
    }
  }

  // ignored_checks is deliberately never read.
  return diagnostics;
}

function collectSheetDiagnostics(
  sheet: Record<string, unknown>,
  diagnostics: KicadDiagnostic[],
  fallbackRule: string,
  coordinateUnits: string | undefined,
  reportSchemaHint: string,
): void {
  // Every sheet must have the violations list.
  const violations = requireListField(sheet, "violations", reportSchemaHint);
  const extraRaw: Record<string, unknown> = {};
  if (typeof sheet.path === "string") {
    extraRaw.sheet = sheet.path;
  }
  if (typeof sheet.uuid_path === "string") {
    extraRaw.sheet_uuid_path = sheet.uuid_path;
  }
  collectDiagnosticList(violations, diagnostics, fallbackRule, coordinateUnits, extraRaw);
}

function requireListField(container: Record<string, unknown>, field: string, schemaHintText?: string): unknown[] {
  const hint = schemaHintText ?? schemaHint(container);
  if (!(field in container)) {
    throw new Error(`Invalid KiCad report: missing required field "${field}", ${hint}.`);
  }
  if (!Array.isArray(container[field])) {
    throw new Error(`Invalid KiCad report: field "${field}" must be a list, ${hint}.`);
  }
  return container[field] as unknown[];
}

function collectDiagnosticList(
  items: unknown[],
  output: KicadDiagnostic[],
  fallbackRule: string,
  coordinateUnits: string | undefined,
  extraRaw: Record<string, unknown> = {},
): void {
  for (const item of items) {
    const diagnostic = normalizeKiCadDiagnosticEntry(item, fallbackRule);
    if (coordinateUnits === "mm") {
      diagnostic.raw.coordinate_units = "mm";
    }
    for (const [key, value] of Object.entries(extraRaw)) {
      diagnostic.raw[key] = value;
    }
    output.push(diagnostic);
  }
}

function normalizeKiCadDiagnosticEntry(item: unknown, fallbackRule: string): KicadDiagnostic {
  if (!isRecord(item)) {
    throw new Error(`Invalid KiCad diagnostic entry: expected an object, got ${describeUnknown(item)}.`);
  }
  for (const field of DIAGNOSTIC_ENTRY_FIELD_NAMES) {
    if (!(field in item)) {
      continue;
    }
    if (!matchesDiagnosticEntryField(item[field], DIAGNOSTIC_ENTRY_FIELDS[field])) {
      throw new Error(
        `Invalid KiCad diagnostic field "${field}": expected ${DIAGNOSTIC_ENTRY_FIELDS[field]}, got ${describeUnknown(item[field])}.`,
      );
    }
  }
  const message = firstUsableText(item);
  if (message === undefined) {
    const type = typeof item.type === "string" ? item.type : undefined;
    if (type === undefined) {
      throw new Error(
        `Invalid KiCad diagnostic entry: no usable field (expected a message, description, or type), got ${describeUnknown(item)}.`,
      );
    }
    const syntheticMessage = `KiCad reported ${type} without a description`;
    return {
      ruleId: type,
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
  for (const field of ["ruleId", "rule", "type", "key"] as const) {
    const value = item[field];
    if (typeof value === "string" && value.length > 0) {
      return value;
    }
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

function matchesDiagnosticEntryField(value: unknown, expected: string): boolean {
  if (expected === "string") {
    return typeof value === "string";
  }
  return typeof value === "number" && Number.isInteger(value) && value > 0;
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
    return `$schema: ${schema}`;
  }
  return "no $schema declared";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// --- loose format (explicit legacy branch) ---

function isLooseDiagnosticReport(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) {
    return false;
  }
  // Explicit loose format: only diagnostics/errors/warnings containers.
  return ["diagnostics", "errors", "warnings"].some((field) => Array.isArray(value[field]));
}

function parseLooseReport(report: Record<string, unknown>, fallbackRule: string): KicadDiagnostic[] {
  const parsed = looseReportSchema.safeParse(report);
  if (!parsed.success) {
    throw new Error(`Unsupported KiCad ${fallbackRule.toUpperCase()} report format: invalid diagnostics payload.`);
  }
  const diagnostics: KicadDiagnostic[] = [];
  for (const key of ["diagnostics", "errors", "warnings"] as const) {
    for (const diagnostic of parsed.data[key] ?? []) {
      const normalized = normalizeLooseDiagnostic(diagnostic, fallbackRule);
      if (normalized) {
        diagnostics.push(normalized);
      }
    }
  }
  return diagnostics;
}

function normalizeLooseDiagnostic(
  row: z.infer<typeof kicadDiagnosticSchema>,
  fallbackRule: string,
): KicadDiagnostic | undefined {
  const message = row.message ?? row.description;
  if (!message) {
    return undefined;
  }
  return {
    ruleId: row.ruleId ?? row.rule ?? row.type ?? row.key ?? fallbackRule,
    severity: row.severity,
    message,
    file: row.file ?? row.path,
    line: row.line,
    column: row.column,
    raw: { ...row },
  };
}
