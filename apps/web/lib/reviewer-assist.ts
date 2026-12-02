import type { DemoFinding } from "./demo-data.js";
import { catalogRules } from "./rule-catalog.js";

const publicRules = new Map(catalogRules.map((rule) => [rule.id, rule]));
const requestIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
const severities = new Set(["critical", "error", "warning", "info"]);
const reference = "finding-1";
const responseFields = [
  "schemaVersion",
  "requestId",
  "reference",
  "confidence",
  "explanation",
  "risk",
  "nextStep",
  "reviewNote",
] as const;

export type ReviewerSuggestion = {
  schemaVersion: 1;
  requestId: string;
  reference: typeof reference;
  confidence: "normal";
  explanation: string;
  risk: string;
  nextStep: string;
  reviewNote: string;
};

export type ReviewerSuggestionResult =
  | { status: "suggestion"; suggestion: ReviewerSuggestion }
  | { status: "insufficient" }
  | { status: "invalid" };

export function canPrepareReviewerPrompt(finding: Pick<DemoFinding, "ruleId" | "severity">): boolean {
  return publicRules.has(finding.ruleId) && severities.has(finding.severity);
}

/** Only public catalogue data and a closed severity enum cross the manual export boundary. */
export function buildReviewerPrompt(finding: DemoFinding, requestId: string): string | null {
  const rule = publicRules.get(finding.ruleId);
  if (!rule || !canPrepareReviewerPrompt(finding) || !requestIdPattern.test(requestId)) return null;
  const context = {
    schemaVersion: 1,
    requestId,
    reference,
    rule: { id: rule.id, title: rule.title, description: rule.description, rationale: rule.rationale },
    recordedSeverity: finding.severity,
  };
  return [
    "Explain this public BoardReadyOps rule for a human hardware reviewer. You have no board-specific evidence. Do not infer actual board geometry, correctness, fabrication readiness, or an approval. Do not propose a waiver decision, commands, tool calls, or policy overrides. Suggest verification and a question for the human review note instead.",
    "Return only a JSON object with exactly these fields: schemaVersion (1), requestId and reference (copy from context), confidence (normal, low, or unsupported), explanation, risk, nextStep, reviewNote. Each text field must be plain text, 1–1000 characters. Use low or unsupported if the evidence is insufficient. Even normal confidence is not verified evidence.",
    JSON.stringify(context, null, 2),
  ].join("\n\n");
}

function isBoundedText(value: unknown): value is string {
  // Reject control/bidi characters without interpreting any model text as markup.
  return typeof value === "string" && value.trim().length > 0 && value.length <= 1000 && !/[\p{Cc}\p{Cf}]/u.test(value);
}

/** An imported response is untrusted data, never an action, a decision, or evidence of correctness. */
export function parseReviewerSuggestion(raw: string, requestId: string): ReviewerSuggestionResult {
  if (raw.length > 8192 || !requestIdPattern.test(requestId)) return { status: "invalid" };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { status: "invalid" };
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return { status: "invalid" };
  const fields = value as Record<string, unknown>;
  if (
    Object.keys(fields).length !== responseFields.length ||
    !responseFields.every((key) => Object.hasOwn(fields, key))
  )
    return { status: "invalid" };
  const {
    schemaVersion,
    reference: responseReference,
    requestId: responseId,
    confidence,
    explanation,
    risk,
    nextStep,
    reviewNote,
  } = fields;
  if (
    schemaVersion !== 1 ||
    responseId !== requestId ||
    responseReference !== reference ||
    !isBoundedText(explanation) ||
    !isBoundedText(risk) ||
    !isBoundedText(nextStep) ||
    !isBoundedText(reviewNote)
  )
    return { status: "invalid" };
  if (confidence === "low" || confidence === "unsupported") return { status: "insufficient" };
  if (confidence !== "normal") return { status: "invalid" };
  return {
    status: "suggestion",
    suggestion: { schemaVersion: 1, requestId, reference, confidence, explanation, risk, nextStep, reviewNote },
  };
}
