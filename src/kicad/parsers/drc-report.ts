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

const KICAD_REPORT_FIELDS = [
  "violations",
  "unconnected_items",
  "schematic_parity",
  "sheets",
  "ignored_checks",
  "coordinate_units",
  "kicad_version",
] as const;

export function parseKicadDiagnostics(reportText: string, fallbackRule: string): KicadDiagnostic[] {
  if (!reportText.trim()) {
    return [];
  }
  const parsed = JSON.parse(reportText) as unknown;

  if (isKicadReport(parsed)) {
    return parseKicadReport(parsed, fallbackRule);
  }
  if (isLooseDiagnosticReport(parsed)) {
    return parseLooseReport(parsed, fallbackRule);
  }
  throw new Error(
    `Unsupported KiCad ${fallbackRule.toUpperCase()} report format: expected a KiCad JSON report ($schema or known report fields) or a diagnostics/errors/warnings object.`,
  );
}

function isKicadReport(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) {
    return false;
  }
  if (typeof value.$schema === "string") {
    return true;
  }
  return KICAD_REPORT_FIELDS.some((field) => field in value);
}

function isLooseDiagnosticReport(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) {
    return false;
  }
  // Explicit loose format: only diagnostics/errors/warnings containers.
  return ["diagnostics", "errors", "warnings"].some((field) => Array.isArray(value[field]));
}

function parseKicadReport(report: Record<string, unknown>, fallbackRule: string): KicadDiagnostic[] {
  const diagnostics: KicadDiagnostic[] = [];
  const coordinateUnits = typeof report.coordinate_units === "string" ? report.coordinate_units : undefined;

  // DRC report: top-level violations, unconnected_items, schematic_parity.
  collectDiagnosticArray(report.violations, diagnostics, fallbackRule, coordinateUnits);
  collectDiagnosticArray(report.unconnected_items, diagnostics, fallbackRule, coordinateUnits);
  collectDiagnosticArray(report.schematic_parity, diagnostics, fallbackRule, coordinateUnits);

  // ERC report: per-sheet violations.
  if (Array.isArray(report.sheets)) {
    for (const sheet of report.sheets) {
      if (!isRecord(sheet)) {
        continue;
      }
      const sheetPath = typeof sheet.path === "string" ? sheet.path : undefined;
      const sheetUuidPath = typeof sheet.uuid_path === "string" ? sheet.uuid_path : undefined;
      collectDiagnosticArray(sheet.violations, diagnostics, fallbackRule, coordinateUnits, {
        ...(sheetPath !== undefined ? { sheet: sheetPath } : {}),
        ...(sheetUuidPath !== undefined ? { sheet_uuid_path: sheetUuidPath } : {}),
      });
    }
  }

  // Never read ignored_checks. Never walk the document generically.
  return diagnostics;
}

function parseLooseReport(report: Record<string, unknown>, fallbackRule: string): KicadDiagnostic[] {
  const parsed = looseReportSchema.safeParse(report);
  if (!parsed.success) {
    throw new Error(`Unsupported KiCad ${fallbackRule.toUpperCase()} report format: invalid diagnostics payload.`);
  }
  const diagnostics: KicadDiagnostic[] = [];
  for (const key of ["diagnostics", "errors", "warnings"] as const) {
    for (const diagnostic of parsed.data[key] ?? []) {
      const normalized = normalizeDiagnostic(diagnostic, fallbackRule);
      if (normalized) {
        diagnostics.push(normalized);
      }
    }
  }
  return diagnostics;
}

function collectDiagnosticArray(
  value: unknown,
  output: KicadDiagnostic[],
  fallbackRule: string,
  coordinateUnits: string | undefined,
  extraRaw: Record<string, unknown> = {},
): void {
  if (!Array.isArray(value)) {
    return;
  }
  for (const item of value) {
    if (!isRecord(item)) {
      continue;
    }
    const candidate = kicadDiagnosticSchema.safeParse(item);
    if (!candidate.success) {
      continue;
    }
    const normalized = normalizeDiagnostic(candidate.data, fallbackRule);
    if (!normalized) {
      continue;
    }
    if (coordinateUnits === "mm") {
      normalized.raw.coordinate_units = "mm";
    }
    for (const [key, extraValue] of Object.entries(extraRaw)) {
      normalized.raw[key] = extraValue;
    }
    output.push(normalized);
  }
}

function normalizeDiagnostic(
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
