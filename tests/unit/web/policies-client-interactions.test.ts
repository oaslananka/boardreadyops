/**
 * @vitest-environment happy-dom
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PoliciesClient from "../../../apps/web/app/policies/policies-client.js";

type TestElement = {
  click(): void;
  value?: string;
  textContent: string | null;
  dispatchEvent(event: unknown): void;
};

type TestContainer = {
  querySelector(selector: string): TestElement | null;
  querySelectorAll(selector: string): TestElement[];
  remove(): void;
  textContent: string | null;
};

type TestRuntime = {
  document: { body: { append(child: unknown): void }; createElement(tag: string): unknown };
  HTMLInputElement: { prototype: object };
  Event: new (type: string, init?: { bubbles?: boolean }) => unknown;
};

const samplePolicy = {
  id: "pol_1",
  scope: "organization" as const,
  scopeId: null,
  name: "High-Voltage Sign-Off Policy",
  description: null,
  requiredChecklist: [],
  requiredRoles: [],
  severityGate: null,
  requireEvidencePack: false,
  requireExternalReview: false,
};

describe("PoliciesClient interactions (delete confirmation, cancel draft reset)", () => {
  let container: TestContainer;
  let root: Root;
  const runtime = globalThis as unknown as TestRuntime & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.endsWith("/api/v1/policies") && !url.includes("/policies/")) {
        return {
          ok: true,
          json: async () => ({ ok: true, policies: [samplePolicy] }),
        };
      }
      if (url.includes("/api/v1/policies/pol_1")) {
        return { ok: true, json: async () => ({ ok: true, policy: samplePolicy }) };
      }
      return { ok: true, json: async () => ({ ok: true, policies: [] }) };
    });
    vi.stubGlobal("fetch", fetchMock);

    container = runtime.document.createElement("div") as TestContainer;
    runtime.document.body.append(container);
    root = createRoot(container as unknown as Parameters<typeof createRoot>[0]);
    runtime.IS_REACT_ACT_ENVIRONMENT = true;
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    delete runtime.IS_REACT_ACT_ENVIRONMENT;
    vi.unstubAllGlobals();
  });

  it("never reports a verified empty policy configuration when loading fails", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({ error: "authentication required" }),
    });
    await act(async () => {
      root.render(createElement(PoliciesClient));
    });
    expect(container.textContent).toContain("Policy configuration unavailable");
    expect(container.textContent).toContain("Not verified");
    expect(container.textContent).not.toContain("No governance policies configured yet");
    expect(container.textContent).not.toContain("Default open review");
    const create = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "+ New Governance Policy",
    ) as unknown as HTMLButtonElement;
    expect(create.disabled).toBe(true);
  });

  it("distinguishes a confirmed empty account list from effective review policy", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true, policies: [] }) });
    await act(async () => {
      root.render(createElement(PoliciesClient));
    });
    expect(container.textContent).toContain("No policies saved for this account");
    expect(container.textContent).not.toContain("Default open review");
  });

  it("shows a confirmation dialog instead of deleting immediately, and Cancel does not call the API", async () => {
    await act(async () => {
      root.render(createElement(PoliciesClient));
    });
    await act(async () => {
      await Promise.resolve();
    });

    const deleteButton = container.querySelector("button.button-delete");
    if (!deleteButton) throw new Error("delete button not found");

    await act(async () => {
      deleteButton.click();
    });

    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(container.textContent).toContain("Other policies and review blockers may still apply");
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining("pol_1"), expect.anything());

    const cancelButton = Array.from(container.querySelectorAll(".modal-footer button")).find(
      (btn) => btn.textContent === "Cancel",
    );
    if (!cancelButton) throw new Error("cancel button not found");

    await act(async () => {
      cancelButton.click();
    });

    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining("pol_1"), expect.anything());
  });

  it("calls DELETE only after confirming in the dialog", async () => {
    await act(async () => {
      root.render(createElement(PoliciesClient));
    });
    await act(async () => {
      await Promise.resolve();
    });

    const deleteButton = container.querySelector("button.button-delete");
    if (!deleteButton) throw new Error("delete button not found");

    await act(async () => {
      deleteButton.click();
    });

    const confirmButton = Array.from(container.querySelectorAll(".modal-footer button")).find(
      (btn) => btn.textContent === "Delete Policy",
    );
    if (!confirmButton) throw new Error("confirm delete button not found");

    await act(async () => {
      confirmButton.click();
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledWith("/api/v1/policies/pol_1", { method: "DELETE" });
  });

  it("clears the builder draft when Cancel is clicked, so reopening shows an empty form", async () => {
    await act(async () => {
      root.render(createElement(PoliciesClient));
    });
    await act(async () => {
      await Promise.resolve();
    });

    const openButton = Array.from(container.querySelectorAll("button")).find(
      (btn) => btn.textContent === "+ New Governance Policy",
    );
    if (!openButton) throw new Error("open builder button not found");
    await act(async () => {
      openButton.click();
    });

    const nameInput = container.querySelector("#policy-name");
    if (!nameInput) throw new Error("policy name input not found");
    const nativeSetter = Object.getOwnPropertyDescriptor(runtime.HTMLInputElement.prototype, "value")?.set;
    await act(async () => {
      nativeSetter?.call(nameInput, "SHOULD_CLEAR_ON_CANCEL");
      nameInput.dispatchEvent(new runtime.Event("input", { bubbles: true }));
    });
    expect((container.querySelector("#policy-name") as unknown as { value: string }).value).toBe(
      "SHOULD_CLEAR_ON_CANCEL",
    );

    const cancelButton = Array.from(container.querySelectorAll(".policy-builder-footer button")).find(
      (btn) => btn.textContent === "Cancel",
    );
    if (!cancelButton) throw new Error("builder cancel button not found");
    await act(async () => {
      cancelButton.click();
    });

    const reopenButton = Array.from(container.querySelectorAll("button")).find(
      (btn) => btn.textContent === "+ New Governance Policy",
    );
    if (!reopenButton) throw new Error("reopen builder button not found");
    await act(async () => {
      reopenButton.click();
    });

    expect((container.querySelector("#policy-name") as unknown as { value: string }).value).toBe("");
  });

  it("does not claim multi-tenant hierarchy or active gates for a single advisory-only policy", async () => {
    await act(async () => {
      root.render(createElement(PoliciesClient));
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(container.textContent).toContain("Organization-Only");
    expect(container.textContent).toContain("No severity gate configured");
    expect(container.textContent).not.toContain("Multi-Tenant Hierarchical");
    expect(container.textContent).not.toContain("Pre-Fabrication Gates Active");
  });

  it("does not describe a legacy team-only policy as an effective default baseline", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ok: true,
        policies: [{ ...samplePolicy, scope: "team", scopeId: "legacy-team", severityGate: "error" }],
      }),
    });
    await act(async () => {
      root.render(createElement(PoliciesClient));
    });
    expect(container.textContent).toContain("Team-only (not enforced)");
    expect(container.textContent).toContain("No review severity gate configured");
    expect(container.textContent).not.toContain("Default baseline");
    expect(container.textContent).toContain("Team policy saved but not enforced");
  });

  it("prevents selecting a non-enforced Team scope in the create policy builder", async () => {
    await act(async () => {
      root.render(createElement(PoliciesClient));
    });
    await act(async () => {
      await Promise.resolve();
    });
    const open = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "+ New Governance Policy",
    );
    if (!open) throw new Error("open policy action missing");
    await act(async () => {
      open.click();
    });
    const selector = container.querySelector("#policy-scope") as unknown as HTMLSelectElement;
    const team = selector.querySelector('option[value="team"]');
    expect(selector.disabled).toBe(false);
    expect(container.textContent).toContain("No severity override");
    expect(container.textContent).not.toContain("Advisory only");
    expect(team).not.toBeNull();
    expect(team?.disabled).toBe(true);
    expect(container.textContent).toContain("Team and exception layers are not enforced");
    expect(container.textContent).toContain("Repository (Specific hardware board repository)");
    expect(container.textContent).toContain("Approver roles are stored but not enforced");
    expect(container.textContent).not.toContain("Global baseline for all repositories");
  });

  it("keeps the repository identity immutable when editing a repository override", async () => {
    const scopeId = "00000000-0000-4000-8000-000000000001";
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ok: true,
        policies: [{ ...samplePolicy, scope: "repository", scopeId }],
      }),
    });
    await act(async () => {
      root.render(createElement(PoliciesClient));
    });
    const edit = container.querySelector("button.button-small");
    if (!edit) throw new Error("edit button not found");
    await act(async () => {
      edit.click();
    });
    const scope = container.querySelector("#policy-scope") as unknown as HTMLSelectElement;
    const identity = container.querySelector("#policy-scope-id") as unknown as HTMLInputElement;
    expect(scope.value).toBe("repository");
    expect(scope.disabled).toBe(true);
    expect(identity.value).toBe(scopeId);
    expect(identity.readOnly).toBe(true);
    expect(container.textContent).toContain("Scope cannot be changed after creation");
  });

  it("prefills the builder from an existing policy and PATCHes it instead of creating a second one", async () => {
    await act(async () => {
      root.render(createElement(PoliciesClient));
    });
    await act(async () => {
      await Promise.resolve();
    });

    const editButton = Array.from(container.querySelectorAll("button.button-small")).find(
      (button) => button.textContent === "Edit",
    );
    if (!editButton) throw new Error("edit button not found");

    await act(async () => {
      editButton.click();
    });

    expect(container.textContent).toContain("Edit Governance Policy");
    expect((container.querySelector("#policy-scope") as unknown as HTMLSelectElement).disabled).toBe(true);
    expect(container.textContent).toContain("Scope cannot be changed after creation");
    expect((container.querySelector("#policy-name") as { value?: string } | null)?.value).toBe(samplePolicy.name);

    const submitButton = Array.from(container.querySelectorAll(".policy-builder-footer button")).find(
      (button) => button.textContent === "Update Policy",
    );
    if (!submitButton) throw new Error("update button not found");

    await act(async () => {
      submitButton.click();
    });
    await act(async () => {
      await Promise.resolve();
    });

    const patchCall = fetchMock.mock.calls.find(
      (call) => (call[1] as { method?: string } | undefined)?.method === "PATCH",
    );
    expect(patchCall, "expected a PATCH to the policy's own endpoint").toBeDefined();
    expect(patchCall?.[0]).toBe("/api/v1/policies/pol_1");
    // Scope is immutable through PATCH, so an edit must not try to send it.
    const body = JSON.parse(String((patchCall?.[1] as { body?: string } | undefined)?.body)) as Record<string, unknown>;
    expect(body).not.toHaveProperty("scope");
    expect(body).not.toHaveProperty("scopeId");
    expect(body.name).toBe(samplePolicy.name);
  });
});
