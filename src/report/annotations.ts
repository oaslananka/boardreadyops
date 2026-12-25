import type { Finding } from "../core/findings.js";
import { problemText } from "./board/data-findings.js";
import { fixStep } from "./board/words.js";

export function formatAnnotation(finding: Finding, title = finding.ruleId, message = finding.message): string {
  const command = severityToAnnotationCommand(finding.severity);
  const params = [
    `file=${escapeProperty(finding.resource.path)}`,
    finding.location?.line ? `line=${finding.location.line}` : undefined,
    finding.location?.column ? `col=${finding.location.column}` : undefined,
    `title=${escapeProperty(title)}`,
  ].filter(Boolean);
  return `::${command} ${params.join(",")}::${escapeData(message)}`;
}

function severityToAnnotationCommand(severity: string): "error" | "warning" | "notice" {
  if (severity === "critical" || severity === "high") {
    return "error";
  }
  if (severity === "medium" || severity === "low") {
    return "warning";
  }
  return "notice";
}

/**
 * One annotation for each problem and file. GitHub shows only ten of each kind for a step, so
 * repeating a problem for every place would hide the other problems.
 */
export function emitAnnotations(findings: Finding[], stream: NodeJS.WritableStream = process.stdout): void {
  const groups = new Map<string, [Finding, ...Finding[]]>();
  for (const finding of findings) {
    if (finding.suppressed) continue;
    const key = [severityToAnnotationCommand(finding.severity), finding.ruleId, finding.resource.path].join("\0");
    const group = groups.get(key);
    if (group) group.push(finding);
    else groups.set(key, [finding]);
  }
  for (const group of groups.values()) {
    const [first] = group;
    const { title, steps } = problemText(first.ruleId, group);
    stream.write(
      `${formatAnnotation(first, title, annotationMessage(first.message, group.length - 1, fixStep(steps)))}\n`,
    );
  }
}

function annotationMessage(message: string, others: number, step: string | undefined): string {
  if (others === 0 && !step) return message;
  const more = others > 0 ? `There ${others === 1 ? "is 1 more" : `are ${others} more`} like this.` : "";
  return [`${message.replace(/[.\s]+$/u, "")}.`, more, step ? `To fix: ${step}` : ""].filter(Boolean).join(" ");
}

function escapeData(value: string): string {
  return value.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
}

function escapeProperty(value: string): string {
  return escapeData(value).replaceAll(":", "%3A").replaceAll(",", "%2C");
}
