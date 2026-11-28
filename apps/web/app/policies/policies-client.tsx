"use client";

import { Check, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Dialog } from "../../components/dialog.js";
import { Button } from "../../components/ui/button.js";
import { Input } from "../../components/ui/input.js";
import { NativeSelect } from "../../components/ui/native-select.js";
import { Textarea } from "../../components/ui/textarea.js";
import { EmptyState, Panel, StatusBadge } from "../../components/ui.js";
import { type ApiFailure, describeApiFailure, describeNetworkFailure } from "../../lib/api-error-message.js";

export interface PolicyRecord {
  readonly id: string;
  readonly scope: "organization" | "team" | "repository";
  readonly scopeId: string | null;
  readonly name: string;
  readonly description: string | null;
  readonly requiredChecklist: readonly string[];
  readonly requiredRoles: readonly string[];
  readonly severityGate: "error" | "high" | "medium" | null;
  readonly requireEvidencePack: boolean;
  readonly requireExternalReview: boolean;
}

interface DraftPolicyState {
  scope: PolicyRecord["scope"];
  scopeId: string;
  name: string;
  description: string;
  requiredChecklist: string;
  requiredRoles: string;
  severityGate: "" | NonNullable<PolicyRecord["severityGate"]>;
  requireEvidencePack: boolean;
  requireExternalReview: boolean;
}

const emptyDraft: DraftPolicyState = {
  scope: "organization",
  scopeId: "",
  name: "",
  description: "",
  requiredChecklist: "",
  requiredRoles: "",
  severityGate: "error",
  requireEvidencePack: true,
  requireExternalReview: false,
};

function formatScopeLabel(scope: PolicyRecord["scope"]): string {
  if (scope === "organization") return "Account baseline (organization layer)";
  if (scope === "team") return "Team Scope (Not enforced)";
  return "Repository Scope";
}

function mapGateTone(gate: "error" | "high" | "medium"): "danger" | "warning" | "info" {
  if (gate === "error") return "danger";
  if (gate === "high") return "warning";
  return "info";
}

function summarizeScope(policies: readonly PolicyRecord[]): string {
  if (policies.length === 0) return "No saved scope";
  const scopes = new Set(policies.filter((p) => p.scope !== "team").map((p) => p.scope));
  if (scopes.size > 1) return "Organization + Repository";
  const [onlyScope] = scopes;
  if (onlyScope === "organization") return "Organization-Only";
  if (onlyScope === "team") return "Not enforced";
  if (onlyScope === "repository") return "Repository-Only";
  return "Default baseline";
}

function summarizeEnforcement(policies: readonly PolicyRecord[]): string {
  if (policies.length === 0) return "No saved policy";
  return policies.some((p) => p.scope !== "team" && p.severityGate !== null)
    ? "Review severity gate configured"
    : "No review severity gate configured";
}

interface PolicyCardProps {
  readonly policy: PolicyRecord;
  readonly onEdit: (policy: PolicyRecord) => void;
  readonly onDelete: (id: string, name: string) => void;
}

function PolicyCard({ policy, onEdit, onDelete }: PolicyCardProps) {
  const scopeLabel = formatScopeLabel(policy.scope);

  return (
    <article className="flex flex-col gap-3 rounded-md border border-border bg-card p-4 shadow-lg">
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-sm bg-muted px-1.5 py-0.5 text-xs uppercase text-muted-foreground">
            {scopeLabel}
          </span>
          {policy.scopeId ? <code className="break-all text-xs">{policy.scopeId}</code> : null}
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="button-small"
            onClick={() => onEdit(policy)}
            aria-label={`Edit policy ${policy.name}`}
          >
            Edit
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="button-delete"
            onClick={() => onDelete(policy.id, policy.name)}
            aria-label={`Delete policy ${policy.name}`}
          >
            Delete
          </Button>
        </div>
      </header>

      <div>
        {policy.scope === "team" ? (
          <p className="mb-2 text-sm text-warning" role="status">
            Team policy saved but not enforced in hosted reviews. Organization and repository policies are the supported
            layers.
          </p>
        ) : null}
        <h3 className="text-base font-bold text-foreground">{policy.name}</h3>
        {policy.description ? <p className="mt-1 text-sm text-muted-foreground">{policy.description}</p> : null}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Severity Gate:</span>
          {policy.severityGate ? (
            <StatusBadge value={mapGateTone(policy.severityGate)} label={`Review gate: ${policy.severityGate}`} />
          ) : (
            <span className="rounded-sm bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
              No severity gate configured
            </span>
          )}

          {policy.requireEvidencePack ? (
            <span className="rounded-sm bg-info-surface px-1.5 py-0.5 text-xs text-info">
              Evidence pack required (configured)
            </span>
          ) : null}

          {policy.requireExternalReview ? (
            <span className="rounded-sm bg-warning-surface px-1.5 py-0.5 text-xs text-warning">
              External review required (configured)
            </span>
          ) : null}
        </div>

        {policy.requiredRoles.length > 0 ? (
          <div className="mt-3">
            <span className="text-xs text-muted-foreground">Required Roles:</span>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {policy.requiredRoles.map((role) => (
                <span key={role} className="rounded-sm bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                  Role: {role}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        {policy.requiredChecklist.length > 0 ? (
          <details className="mt-3">
            <summary className="cursor-pointer text-xs text-muted-foreground">
              Verification Checklist ({policy.requiredChecklist.length} items)
            </summary>
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              {policy.requiredChecklist.map((chk) => (
                <li key={chk} className="flex items-center gap-2">
                  <Check className="size-4 shrink-0 text-success" />
                  <span>{chk}</span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </div>
    </article>
  );
}

interface PolicyBuilderProps {
  readonly draft: DraftPolicyState;
  readonly submitting: boolean;
  /** Set while editing an existing policy; scope is fixed then, because PATCH cannot move one. */
  readonly editingId: string | null;
  readonly onChange: (next: DraftPolicyState) => void;
  readonly onSubmit: (event: React.FormEvent) => void;
  readonly onClose: () => void;
}

function PolicyScopeFields({
  draft,
  editingId,
  onChange,
}: Pick<PolicyBuilderProps, "draft" | "editingId" | "onChange">) {
  const labelClass = "text-sm font-medium text-foreground";
  return (
    <fieldset className="flex flex-col gap-3 rounded-md border border-border p-3">
      <legend className="px-1 text-xs font-bold uppercase text-muted-foreground">1. Scope & Identity</legend>
      <div>
        <label htmlFor="policy-scope" className={labelClass}>
          Governance Scope *
        </label>
        <NativeSelect
          id="policy-scope"
          disabled={editingId !== null}
          aria-describedby={editingId ? "policy-scope-help" : undefined}
          value={draft.scope}
          onChange={(e) => onChange({ ...draft, scope: e.target.value as PolicyRecord["scope"] })}
          className="mt-1"
        >
          <option value="organization">Account baseline (repositories owned by your account)</option>
          <option value="team" disabled>
            Team (not enforced in hosted reviews)
          </option>
          <option value="repository">Repository (Specific hardware board repository)</option>
        </NativeSelect>
        {editingId ? (
          <p id="policy-scope-help" className="mt-1 text-xs text-muted-foreground">
            Scope cannot be changed after creation. Create a new policy to configure another scope.
          </p>
        ) : null}
      </div>

      {draft.scope !== "organization" ? (
        <div>
          <label htmlFor="policy-scope-id" className={labelClass}>
            {draft.scope === "team" ? "Team Identifier *" : "Repository UUID *"}
          </label>
          <Input
            id="policy-scope-id"
            readOnly={editingId !== null}
            value={draft.scopeId}
            onChange={(e) => onChange({ ...draft, scopeId: e.target.value })}
            placeholder={draft.scope === "team" ? "e.g. rf-engineering" : "Internal repository UUID"}
            className="mt-1"
            required
          />
          <span className="mt-1 block text-xs text-muted-foreground">
            {draft.scope === "team"
              ? "Slug or name of the engineering team"
              : "Use the internal repository UUID, not an owner/repo GitHub path."}
          </span>
        </div>
      ) : null}

      {draft.scope === "team" ? (
        <p className="text-sm text-warning" role="alert">
          Team policies are not enforced in hosted reviews. This saved scope cannot currently become an effective review
          gate.
        </p>
      ) : null}
      <div>
        <label htmlFor="policy-name" className={labelClass}>
          Policy Name *
        </label>
        <Input
          id="policy-name"
          value={draft.name}
          onChange={(e) => onChange({ ...draft, name: e.target.value })}
          placeholder="e.g. High-Voltage Creepage & Clearance Gate"
          className="mt-1"
          required
        />
      </div>

      <div>
        <label htmlFor="policy-desc" className={labelClass}>
          Policy Description
        </label>
        <Textarea
          id="policy-desc"
          value={draft.description}
          onChange={(e) => onChange({ ...draft, description: e.target.value })}
          placeholder="Describe the safety, fabrication, or quality purpose of this policy..."
          className="mt-1"
          rows={2}
        />
      </div>
    </fieldset>
  );
}

function PolicyBuilderForm({ draft, submitting, editingId, onChange, onSubmit, onClose }: PolicyBuilderProps) {
  const submitLabel = editingId ? "Update Policy" : "Save Policy";
  const roleTags = draft.requiredRoles
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const checklistTags = draft.requiredChecklist
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const labelClass = "text-sm font-medium text-foreground";

  return (
    <Panel
      title={editingId ? "Edit Governance Policy" : "Create Governance Policy"}
      description="Configure hosted review-readiness criteria. This does not authorize manufacturing release or create historical run evidence."
      tone="raised"
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <PolicyScopeFields draft={draft} editingId={editingId} onChange={onChange} />

          <fieldset className="flex flex-col gap-3 rounded-md border border-border p-3">
            <legend className="px-1 text-xs font-bold uppercase text-muted-foreground">
              2. Severity Gate & Approvers
            </legend>
            <div>
              <label htmlFor="policy-gate" className={labelClass}>
                Minimum Severity Gate (Blocks Review Approval)
              </label>
              <NativeSelect
                id="policy-gate"
                value={draft.severityGate}
                onChange={(e) =>
                  onChange({
                    ...draft,
                    severityGate: (e.target.value || "") as DraftPolicyState["severityGate"],
                  })
                }
                className="mt-1"
              >
                <option value="">No severity override (inherited gates may apply)</option>
                <option value="error">Block on Critical & Error findings (Recommended)</option>
                <option value="high">Block on High, Critical & Error findings</option>
                <option value="medium">Block on Medium and higher findings</option>
              </NativeSelect>
              <p className="mt-1 text-xs text-muted-foreground">
                Without a severity override, inherited severity and checklist gates may still block approval.
              </p>
            </div>

            <div>
              <label htmlFor="policy-roles" className={labelClass}>
                Configured Approver Roles (Comma-separated)
              </label>
              <Input
                id="policy-roles"
                value={draft.requiredRoles}
                onChange={(e) => onChange({ ...draft, requiredRoles: e.target.value })}
                placeholder="e.g. hardware-lead, compliance, rf-specialist"
                className="mt-1"
              />
              <span className="mt-1 block text-xs text-muted-foreground">
                Approver roles are stored but not enforced by hosted approval.
              </span>
              {roleTags.length > 0 ? (
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {roleTags.map((r) => (
                    <span key={r} className="rounded-sm bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                      Role: {r}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>

            <div>
              <label htmlFor="policy-checklist" className={labelClass}>
                Required Verification Checklist Items (Comma-separated)
              </label>
              <Input
                id="policy-checklist"
                value={draft.requiredChecklist}
                onChange={(e) => onChange({ ...draft, requiredChecklist: e.target.value })}
                placeholder="e.g. DFM review confirmed, High-voltage clearance >= 1.5mm"
                className="mt-1"
              />
              {checklistTags.length > 0 ? (
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {checklistTags.map((c) => (
                    <span key={c} className="rounded-sm bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                      Check: {c}
                    </span>
                  ))}
                </div>
              ) : (
                <span className="mt-1 block text-xs text-muted-foreground">
                  Reviewers must check off these items before sign-off passes.
                </span>
              )}
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-3 rounded-md border border-border p-3">
            <legend className="px-1 text-xs font-bold uppercase text-muted-foreground">
              3. Compliance & Evidence Pack
            </legend>
            <div className="flex flex-col gap-2">
              <div
                className={`flex items-start gap-2 rounded-md border p-3 ${draft.requireEvidencePack ? "border-primary bg-primary/10" : "border-border"}`}
              >
                <Input
                  id="chk-require-evidence-pack"
                  type="checkbox"
                  checked={draft.requireEvidencePack}
                  onChange={(e) => onChange({ ...draft, requireEvidencePack: e.target.checked })}
                  className="mt-0.5"
                />
                <label htmlFor="chk-require-evidence-pack" className="text-sm">
                  <strong className="font-medium text-foreground">Require Verified Evidence Pack</strong>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Stores the evidence-pack requirement in policy configuration; this field is not yet a standalone
                    hosted review approval gate.
                  </p>
                </label>
              </div>

              <div
                className={`flex items-start gap-2 rounded-md border p-3 ${draft.requireExternalReview ? "border-primary bg-primary/10" : "border-border"}`}
              >
                <Input
                  id="chk-require-external-review"
                  type="checkbox"
                  checked={draft.requireExternalReview}
                  onChange={(e) => onChange({ ...draft, requireExternalReview: e.target.checked })}
                  className="mt-0.5"
                />
                <label htmlFor="chk-require-external-review" className="text-sm">
                  <strong className="font-medium text-foreground">Require External / Third-Party Review</strong>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Stores the external-review requirement; do not assume hosted approval independently enforces this
                    field.
                  </p>
                </label>
              </div>
            </div>
          </fieldset>
        </div>

        <footer className="policy-builder-footer flex items-center justify-end gap-2 border-t border-border pt-3">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting || draft.scope === "team"}>
            {submitting ? "Saving Policy…" : submitLabel}
          </Button>
        </footer>
      </form>
    </Panel>
  );
}

function PolicyInheritanceDiagram() {
  return (
    <section className="rounded-md border border-border bg-muted p-4" aria-label="Policy inheritance hierarchy">
      <h3 className="text-base font-bold text-foreground">Policy Hierarchy & Scope Resolution</h3>
      <p className="mt-1 text-xs font-medium text-primary">Hosted review enforcement: Organization + Repository only</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Hosted review enforcement resolves the organization baseline and then repository overrides. Checklist and role
        overrides replace inherited nonempty lists; a repository override can relax the organization severity gate.
        Evidence-pack and external-review true values are monotonic in the policy resolver, but are not independently
        enforced by the hosted review approval gate. Team and exception layers are not enforced in hosted reviews.
      </p>
      <div className="mt-4 grid grid-cols-1 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)]">
        <div className="rounded-md border border-border bg-card p-3">
          <div className="text-xs uppercase text-muted-foreground">Applied first</div>
          <h4 className="text-sm font-bold text-foreground">Organization baseline</h4>
          <p className="mt-1 text-xs text-muted-foreground">
            Organization-level review checklist, roles and severity defaults (subject to repository overrides).
          </p>
        </div>
        <div className="hidden text-center text-muted-foreground sm:block" aria-hidden="true">
          →
        </div>
        <div className="rounded-md border border-dashed border-border bg-card/60 p-3">
          <div className="text-xs uppercase text-warning">Reserved — not enforced</div>
          <h4 className="text-sm font-bold text-foreground">Team Scope</h4>
          <p className="mt-1 text-xs text-muted-foreground">
            Team-level rules can be saved but do not affect hosted approval.
          </p>
        </div>
        <div className="hidden text-center text-muted-foreground sm:block" aria-hidden="true">
          →
        </div>
        <div className="rounded-md border border-border bg-card p-3">
          <div className="text-xs uppercase text-muted-foreground">Applied after organization</div>
          <h4 className="text-sm font-bold text-foreground">Repository overrides</h4>
          <p className="mt-1 text-xs text-muted-foreground">
            Repository checklist/role lists replace inherited ones; severity can be more or less restrictive.
          </p>
        </div>
        <div className="hidden text-center text-muted-foreground sm:block" aria-hidden="true">
          →
        </div>
        <div className="rounded-md border border-dashed border-border bg-card/60 p-3">
          <div className="text-xs uppercase text-warning">Reserved — not enforced</div>
          <h4 className="text-sm font-bold text-foreground">Review Exception</h4>
          <p className="mt-1 text-xs text-muted-foreground">
            Exceptions are modeled in the resolver but not loaded into hosted review readiness.
          </p>
        </div>
      </div>
    </section>
  );
}

function splitList(value: string): string[] {
  return value
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/**
 * Where a draft is sent and what it carries.
 *
 * PATCH cannot move a policy between scopes, so an edit omits `scope`/`scopeId` rather than
 * sending values the endpoint would ignore, and sends explicit nulls for the two clearable
 * fields so emptying them actually empties them.
 */
function policyRequest(
  draft: DraftPolicyState,
  editingId: string | null,
): { url: string; method: "PATCH" | "POST"; body: Record<string, unknown> } {
  const mutable = {
    name: draft.name.trim(),
    requiredChecklist: splitList(draft.requiredChecklist),
    requiredRoles: splitList(draft.requiredRoles),
    requireEvidencePack: draft.requireEvidencePack,
    requireExternalReview: draft.requireExternalReview,
  };

  if (editingId) {
    return {
      url: `/api/v1/policies/${editingId}`,
      method: "PATCH",
      body: {
        ...mutable,
        description: draft.description.trim() || null,
        severityGate: draft.severityGate || null,
      },
    };
  }

  return {
    url: "/api/v1/policies",
    method: "POST",
    body: {
      ...mutable,
      scope: draft.scope,
      scopeId: draft.scope === "organization" ? undefined : draft.scopeId.trim() || undefined,
      description: draft.description.trim() || undefined,
      severityGate: draft.severityGate || undefined,
    },
  };
}

function policyOutcomeMessage(draft: DraftPolicyState, editingId: string | null): string {
  if (editingId) return `Policy "${draft.name}" saved. Check the effective review policy before relying on it.`;
  if (draft.severityGate) return `Policy "${draft.name}" saved. Review gate configuration does not authorize release.`;
  return `Policy "${draft.name}" created (no severity gate configured). Check the effective review policy before relying on it.`;
}

interface PolicyListProps {
  readonly policies: readonly PolicyRecord[] | null;
  readonly loadFailed: boolean;
  readonly storageConfigured: boolean;
  readonly onRetry: () => void;
  readonly onCreate: () => void;
  readonly onEdit: (policy: PolicyRecord) => void;
  readonly onDelete: (id: string, name: string) => void;
}

function PolicyList({ policies, loadFailed, storageConfigured, onRetry, onCreate, onEdit, onDelete }: PolicyListProps) {
  if (loadFailed) {
    return (
      <Panel title="Policy configuration unavailable">
        <p className="text-sm text-muted-foreground">
          Saved policies could not be verified. Review enforcement cannot be inferred from this screen.
        </p>
        {storageConfigured ? (
          <Button type="button" variant="outline" onClick={onRetry}>
            Retry loading policies
          </Button>
        ) : null}
      </Panel>
    );
  } else if (policies === null) {
    return (
      <div className="mt-3 rounded-md border border-border bg-card p-6 text-center text-sm text-muted-foreground">
        Loading governance policies…
      </div>
    );
  } else if (policies.length === 0) {
    return (
      <div className="mt-3">
        <Panel title="No Policies Configured">
          <EmptyState
            title="No policies saved for this account"
            action={
              <Button type="button" onClick={onCreate}>
                + New Governance Policy
              </Button>
            }
          >
            <p>
              This account has no saved policies. Other repository owners may have their own policies. Check the
              effective policy on the review before relying on its readiness.
            </p>
          </EmptyState>
        </Panel>
      </div>
    );
  } else {
    return (
      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
        {policies.map((policy) => (
          <PolicyCard key={policy.id} policy={policy} onEdit={onEdit} onDelete={onDelete} />
        ))}
      </div>
    );
  }
}

export default function PoliciesClient({ storageConfigured = true }: Readonly<{ storageConfigured?: boolean }>) {
  const [policies, setPolicies] = useState<PolicyRecord[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftPolicyState>(emptyDraft);
  const [submitting, setSubmitting] = useState(false);
  const [showBuilder, setShowBuilder] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(null);

  const loadPolicies = useCallback(async () => {
    setPolicies(null);
    setLoadFailed(false);
    setError(null);
    if (!storageConfigured) {
      setLoadFailed(true);
      setError({
        message: "This deployment has no policy storage configured, so no governance policies can be loaded or saved.",
      });
      return;
    }
    try {
      const res = await fetch("/api/v1/policies");
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(describeApiFailure(res.status, body.error, "governance policies"));
        setLoadFailed(true);
        return;
      }
      const body = (await res.json()) as { ok: boolean; policies?: PolicyRecord[]; error?: string };
      if (body.ok && Array.isArray(body.policies)) {
        setPolicies(body.policies);
        setError(null);
      } else {
        setError(describeApiFailure(res.status, body.error, "governance policies"));
        setLoadFailed(true);
      }
    } catch {
      setError(describeNetworkFailure());
      setLoadFailed(true);
    }
  }, [storageConfigured]);

  useEffect(() => {
    void loadPolicies();
  }, [loadPolicies]);

  function startEditing(policy: PolicyRecord) {
    setEditingId(policy.id);
    setShowBuilder(true);
    setError(null);
    setSuccessMessage(null);
    setDraft({
      scope: policy.scope,
      scopeId: policy.scopeId ?? "",
      name: policy.name,
      description: policy.description ?? "",
      requiredChecklist: policy.requiredChecklist.join(", "),
      requiredRoles: policy.requiredRoles.join(", "),
      severityGate: policy.severityGate ?? "",
      requireEvidencePack: policy.requireEvidencePack,
      requireExternalReview: policy.requireExternalReview,
    });
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!draft.name.trim() || submitting || draft.scope === "team") return;

    setSubmitting(true);
    setError(null);
    setSuccessMessage(null);

    const request = policyRequest(draft, editingId);

    try {
      const res = await fetch(request.url, {
        method: request.method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(request.body),
      });
      const body = (await res.json().catch(() => ({}))) as { ok: boolean; policy?: PolicyRecord; error?: string };

      if (!res.ok || !body.ok || !body.policy) {
        setError(describeApiFailure(res.status, body.error, "this policy"));
        setSubmitting(false);
        return;
      }

      setSuccessMessage(policyOutcomeMessage(draft, editingId));
      setDraft(emptyDraft);
      setEditingId(null);
      setShowBuilder(false);
      await loadPolicies();
    } catch {
      setError(describeNetworkFailure());
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string, name: string) {
    setError(null);
    setSuccessMessage(null);
    try {
      const res = await fetch(`/api/v1/policies/${id}`, { method: "DELETE" });
      const body = (await res.json().catch(() => ({}))) as { ok: boolean; error?: string };
      if (!res.ok || !body.ok) {
        setError(describeApiFailure(res.status, body.error, "this policy"));
        return;
      }
      setSuccessMessage(`Policy "${name}" deleted from configuration.`);
      await loadPolicies();
    } catch {
      setError(describeNetworkFailure());
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    const { id, name } = pendingDelete;
    setPendingDelete(null);
    await handleDelete(id, name);
  }

  function closeBuilder() {
    setShowBuilder(false);
    setEditingId(null);
    setDraft(emptyDraft);
  }

  const scopeSummary = policies === null ? "Not verified" : summarizeScope(policies);
  const enforcementSummary = policies === null ? "Not verified" : summarizeEnforcement(policies);

  return (
    <div className="flex flex-col gap-5">
      <PolicyInheritanceDiagram />

      <section
        className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-card px-4 py-3"
        aria-label="Policies summary and actions"
      >
        <div className="flex flex-wrap gap-4 text-sm">
          <span>
            <strong>{policies?.length ?? "Not verified"}</strong> Saved Policies
          </span>
          <span>
            Scope: <strong>{scopeSummary}</strong>
          </span>
          <span>
            Enforcement: <strong>{enforcementSummary}</strong>
          </span>
        </div>
        <Button
          type="button"
          variant={showBuilder ? "secondary" : "default"}
          disabled={policies === null && !showBuilder}
          onClick={() => {
            if (showBuilder) {
              closeBuilder();
            } else {
              setShowBuilder(true);
            }
            setError(null);
            setSuccessMessage(null);
          }}
        >
          {showBuilder ? "✕ Close Policy Builder" : "+ New Governance Policy"}
        </Button>
      </section>

      {error ? (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-danger/40 bg-danger-surface px-4 py-3 text-sm text-foreground"
          role="alert"
        >
          <span>{error.message}</span>
          {error.action ? (
            <a href={error.action.href} className="shrink-0 font-medium text-primary underline underline-offset-2">
              {error.action.label}
            </a>
          ) : null}
        </div>
      ) : null}

      {successMessage ? (
        <output className="flex items-center gap-2 rounded-md border border-success/40 bg-success-surface px-4 py-3 text-sm text-success">
          <Check className="size-4 shrink-0" />
          <span>{successMessage}</span>
        </output>
      ) : null}

      {showBuilder && policies !== null ? (
        <PolicyBuilderForm
          draft={draft}
          submitting={submitting}
          editingId={editingId}
          onChange={setDraft}
          onSubmit={handleSubmit}
          onClose={closeBuilder}
        />
      ) : null}

      <section aria-label="Configured governance policies">
        <header>
          <h2 className="text-lg font-bold text-foreground">Configured Governance Policies</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            These are policies saved for the signed-in account. Severity and checklist rules may affect hosted review
            approval; configured approver roles, evidence-pack and external-review requirements are not independent
            approval gates. No policy here authorizes fabrication release.
          </p>
        </header>

        <PolicyList
          policies={policies}
          loadFailed={loadFailed}
          storageConfigured={storageConfigured}
          onRetry={() => void loadPolicies()}
          onCreate={() => setShowBuilder(true)}
          onEdit={startEditing}
          onDelete={(id, name) => setPendingDelete({ id, name })}
        />
      </section>

      {pendingDelete ? (
        <Dialog titleId="delete-policy-title" onClose={() => setPendingDelete(null)}>
          <header className="flex items-center justify-between border-b border-border p-4">
            <h2 id="delete-policy-title" className="text-base font-bold text-foreground">
              Delete Policy
            </h2>
            <button
              type="button"
              className="inline-flex size-6 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground"
              onClick={() => setPendingDelete(null)}
              aria-label="Close modal"
            >
              <X className="size-4" />
            </button>
          </header>
          <div className="p-4 text-sm text-foreground">
            <p>
              Delete <strong>{pendingDelete.name}</strong>? This removes this saved configuration. Other policies and
              review blockers may still apply.
            </p>
          </div>
          <footer className="modal-footer flex items-center justify-end gap-2 border-t border-border p-4">
            <Button type="button" variant="secondary" onClick={() => setPendingDelete(null)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={() => void confirmDelete()}>
              Delete Policy
            </Button>
          </footer>
        </Dialog>
      ) : null}
    </div>
  );
}
