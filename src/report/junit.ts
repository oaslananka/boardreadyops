import type { Finding } from "../core/findings.js";
import type { RunResult } from "../core/result.js";
import { reportFindingContext } from "./finding-context.js";

export function formatJunit(result: RunResult): string {
  const notChecked = result.notChecked ?? [];
  const findingCases = result.findings
    .map((finding) => {
      const context = reportFindingContext(finding);
      const failure =
        finding.severity === "info"
          ? ""
          : `<failure message="${xml(finding.message)}">${failureBody(finding, context)}</failure>`;
      return `<testcase classname="${xml(finding.ruleId)}" name="${xml(context.location)}" file="${xml(
        finding.resource.path,
      )}" id="${xml(context.stableId)}">${failure}</testcase>`;
    })
    .join("");
  const notCheckedCases = notChecked
    .map(
      (entry) =>
        `<testcase classname="${xml(entry.ruleId)}" name="${xml(entry.project)}"><error message="${xml(
          `Not checked: ${entry.message}`,
        )}">${xml(entry.message)}</error></testcase>`,
    )
    .join("");
  const timestamp = result.generatedAt ? ` timestamp="${xml(result.generatedAt)}"` : "";
  const tests = result.findings.length + notChecked.length;
  const failures = result.summary.total - result.summary.info;
  // The errors attribute is part of the JUnit contract only when a rule could not run.
  const attributes = [`tests="${tests}"`, `failures="${failures}"`];
  if (notChecked.length > 0) {
    attributes.push(`errors="${notChecked.length}"`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?><testsuite name="boardreadyops" ${attributes.join(" ")}${timestamp}>${findingCases}${notCheckedCases}</testsuite>\n`;
}

function xml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function failureBody(finding: Finding, context: ReturnType<typeof reportFindingContext>): string {
  const details = finding.details ?? {};
  const payload = {
    ...details,
    fingerprint: context.fingerprint,
    location: context.location,
    help: context.help,
    ...(finding.fix ? { fix: finding.fix } : {}),
  };
  return xml(JSON.stringify(payload));
}
