/** @vitest-environment happy-dom */
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FindingsTab } from "../../../apps/web/components/review/findings-tab.js";
import type { DemoFinding } from "../../../apps/web/lib/demo-data.js";

const finding: DemoFinding = {
  fingerprint: "local-fp",
  ruleId: "bom.missing-mpn",
  severity: "warning",
  path: "secret-board",
  message: "private diagnostic",
  disposition: "open",
  diffState: "new",
  assignees: [],
};
const runtime = globalThis as unknown as {
  document: Document;
  IS_REACT_ACT_ENVIRONMENT?: boolean;
  HTMLTextAreaElement: typeof HTMLTextAreaElement;
  Event: typeof Event;
};

describe("reviewer assistant in the findings journey", () => {
  let host: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;
  beforeEach(() => {
    host = runtime.document.createElement("div");
    runtime.document.body.append(host);
    root = createRoot(host);
    runtime.IS_REACT_ACT_ENVIRONMENT = true;
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    delete runtime.IS_REACT_ACT_ENVIRONMENT;
  });
  async function click(name: string) {
    const button = Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.trim() === name);
    if (!button) throw new Error(`Missing ${name}`);
    await act(async () => button.click());
  }
  async function paste(value: string) {
    const field = host.querySelector<HTMLTextAreaElement>('textarea[aria-label="Paste AI response JSON"]');
    if (!field) throw new Error("Missing response field");
    const setter = Object.getOwnPropertyDescriptor(runtime.HTMLTextAreaElement.prototype, "value")?.set;
    await act(async () => {
      setter?.call(field, value);
      field.dispatchEvent(new runtime.Event("input", { bubbles: true }));
    });
  }
  it("allows manual explanation without any disposition mutation and rejects stale response after evidence changes", async () => {
    const onUpdateDisposition = vi.fn();
    await act(async () =>
      root.render(
        createElement(FindingsTab, { findings: [finding], onUpdateDisposition, reviewEvidenceKey: "digest-1" }),
      ),
    );
    await click("Prepare AI prompt");
    const prompt = host.querySelector<HTMLTextAreaElement>('textarea[aria-label="AI prompt to copy"]')?.value ?? "";
    expect(prompt).not.toContain(finding.message);
    expect(prompt).not.toContain(finding.fingerprint);
    const context = JSON.parse(prompt.slice(prompt.indexOf("{\n")));
    const response = JSON.stringify({
      schemaVersion: 1,
      requestId: context.requestId,
      reference: "finding-1",
      confidence: "normal",
      explanation: "<script>not executed</script>",
      risk: "Possible incomplete sourcing data",
      nextStep: "Verify actual BOM",
      reviewNote: "Ask for evidence",
    });
    await paste(response);
    await click("Check AI response");
    expect(host.textContent).toContain("Unverified AI suggestion");
    expect(host.textContent).toContain("<script>not executed</script>");
    expect(host.querySelector("script")).toBeNull();
    expect(host.querySelector<HTMLSelectElement>(".disposition-select")?.value).toBe("open");
    expect(onUpdateDisposition).not.toHaveBeenCalled();
    await act(async () =>
      root.render(
        createElement(FindingsTab, { findings: [finding], onUpdateDisposition, reviewEvidenceKey: "digest-2" }),
      ),
    );
    expect(host.textContent).not.toContain("Unverified AI suggestion");
    await click("Prepare AI prompt");
    await paste(response);
    await click("Check AI response");
    expect(host.textContent).toContain("Response does not match this request");
    expect(onUpdateDisposition).not.toHaveBeenCalled();
  });
  it("does not offer export to read-only viewers", async () => {
    await act(async () =>
      root.render(createElement(FindingsTab, { findings: [finding], readOnly: true, reviewEvidenceKey: "digest-1" })),
    );
    expect(host.textContent).not.toContain("Prepare AI prompt");
  });
});
