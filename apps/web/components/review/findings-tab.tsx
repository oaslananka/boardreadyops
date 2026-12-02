"use client";

import type { FindingDisposition } from "@boardreadyops/contracts";
import type { KeyboardEvent } from "react";
import { useCallback, useMemo, useState } from "react";
import type { DemoFinding } from "../../lib/demo-data.js";
import { recordedVirtualBomNotice } from "../../lib/finding-guidance.js";
import { DecisionModal } from "./decision-modal.js";
import { FindingFilterToolbar } from "./finding-filter-toolbar.js";
import { ReviewerAssistPanel } from "./reviewer-assist-panel.js";

export interface FindingsTabProps {
  findings: DemoFinding[];
  onUpdateDisposition?: (fingerprint: string, disposition: FindingDisposition, reason?: string, owner?: string) => void;
  onAssign?: (fingerprint: string, assignee: string) => void;
  readOnly?: boolean | undefined;
  reviewEvidenceKey?: string | undefined;
}

function getSeverityBadgeClass(severity: string): string {
  if (severity === "error" || severity === "critical") {
    return "bg-danger-surface text-danger";
  }
  if (severity === "warning") {
    return "bg-warning-surface text-warning";
  }
  return "bg-info-surface text-info";
}

function getDiffStateBadgeClass(diffState: string): string {
  switch (diffState) {
    case "new":
      return "bg-info-surface text-info";
    case "regressed":
      return "bg-danger-surface text-danger";
    case "resolved":
      return "bg-success-surface text-success";
    default:
      return "bg-secondary text-secondary-foreground";
  }
}

type ModalFinding = { finding: DemoFinding; targetDisposition: FindingDisposition } | null;

function isOpenBlocker(finding: DemoFinding): boolean {
  return finding.disposition === "open" && (finding.severity === "error" || finding.severity === "critical");
}

export function FindingsTab({
  findings,
  onUpdateDisposition,
  onAssign,
  readOnly = false,
  reviewEvidenceKey,
}: Readonly<FindingsTabProps>) {
  const [selectedDiffState, setSelectedDiffState] = useState<string>("all");
  const [selectedSeverity, setSelectedSeverity] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [blockersOnly, setBlockersOnly] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [modalFinding, setModalFinding] = useState<ModalFinding>(null);
  const [assigneeDraft, setAssigneeDraft] = useState<Record<string, string>>({});

  const blockerCount = findings.filter(isOpenBlocker).length;
  const filteredFindings = useMemo(() => {
    return findings.filter((f) => {
      if (blockersOnly && !isOpenBlocker(f)) return false;
      if (selectedDiffState !== "all" && f.diffState !== selectedDiffState) return false;
      if (selectedSeverity !== "all" && f.severity !== selectedSeverity) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matches =
          f.ruleId.toLowerCase().includes(q) ||
          f.message.toLowerCase().includes(q) ||
          f.component?.toLowerCase().includes(q) ||
          f.path.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [findings, blockersOnly, selectedDiffState, selectedSeverity, searchQuery]);
  const activeIndex = Math.min(selectedIndex, Math.max(0, filteredFindings.length - 1));

  const handleDirectDisposition = useCallback(
    (fingerprint: string, disposition: FindingDisposition) => {
      onUpdateDisposition?.(fingerprint, disposition);
    },
    [onUpdateDisposition],
  );

  const handleAssign = useCallback(
    (fingerprint: string, assignee: string) => {
      const trimmed = assignee.trim();
      if (!trimmed) return;
      setAssigneeDraft((prev) => ({ ...prev, [fingerprint]: "" }));
      onAssign?.(fingerprint, trimmed);
    },
    [onAssign],
  );

  function handleFindingKeyDown(event: KeyboardEvent<HTMLButtonElement>, finding: DemoFinding, index: number) {
    if (
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.shiftKey ||
      event.nativeEvent.isComposing ||
      modalFinding !== null
    )
      return;

    if (event.key === "j" || event.key === "ArrowDown" || event.key === "k" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "j" || event.key === "ArrowDown" ? 1 : -1;
      const next = Math.max(0, Math.min(index + step, filteredFindings.length - 1));
      event.currentTarget
        .closest(".finding-triage-list")
        ?.querySelectorAll<HTMLButtonElement>("[data-finding-selector]")
        [next]?.focus();
      setSelectedIndex(next);
      return;
    }

    if (readOnly || event.repeat) return;
    if (event.key === "e" || event.key === "f") {
      event.preventDefault();
      setModalFinding({ finding, targetDisposition: event.key === "e" ? "accepted_risk" : "false_positive" });
    } else if (event.key === "o") {
      event.preventDefault();
      handleDirectDisposition(finding.fingerprint, "open");
    }
  }

  function handleModalConfirm(data: { reason: string; owner: string; expiresAt?: string }) {
    if (!modalFinding) return;
    const { finding, targetDisposition } = modalFinding;
    onUpdateDisposition?.(finding.fingerprint, targetDisposition, data.reason, data.owner);
    setModalFinding(null);
  }

  return (
    <div className="flex flex-col gap-4">
      <FindingFilterToolbar
        findings={findings}
        selectedDiffState={selectedDiffState}
        selectedSeverity={selectedSeverity}
        searchQuery={searchQuery}
        blockersOnly={blockersOnly}
        blockerCount={blockerCount}
        visibleCount={filteredFindings.length}
        setBlockersOnly={setBlockersOnly}
        readOnly={readOnly}
        setSelectedDiffState={setSelectedDiffState}
        setSelectedSeverity={setSelectedSeverity}
        setSearchQuery={setSearchQuery}
        setSelectedIndex={setSelectedIndex}
      />

      {/* Renders every filtered finding; not actually windowed yet, so a 10k-finding
          review will mount 10k DOM nodes. Needs real windowing before that scale is safe. */}
      <div className="finding-triage-list flex flex-col gap-2">
        {filteredFindings.length === 0 ? (
          <div className="rounded-md border border-border bg-card p-6 text-center text-sm text-muted-foreground">
            <p>No findings match the current filters.</p>
            <button
              type="button"
              className="mt-2 font-medium text-primary underline underline-offset-2"
              onClick={() => {
                setSelectedDiffState("all");
                setSelectedSeverity("all");
                setSearchQuery("");
                setBlockersOnly(false);
                setSelectedIndex(0);
              }}
            >
              Clear filters
            </button>
          </div>
        ) : (
          filteredFindings.map((finding, idx) => {
            const isSelected = idx === activeIndex;
            const isWaived = finding.disposition === "accepted_risk" || finding.disposition === "false_positive";

            return (
              // `finding-scan-row` and `finding-triage-card` carry no styling any more --
              // kept as stable selector hooks for tests/unit/web/keyboard-triage.test.ts,
              // tests/e2e/review-lifecycle.spec.ts, and tests/e2e/modal-contract.spec.ts.
              // `selected-row` is kept alongside them for the same reason.
              <article
                key={finding.fingerprint}
                className={`finding-scan-row finding-triage-card rounded-md border p-3 ${isSelected ? "selected-row border-primary" : "border-border"} ${isWaived ? "opacity-60" : ""} bg-card`}
                data-selected={isSelected}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`Select finding ${finding.ruleId}`}
                    className="flex flex-wrap items-center gap-2 text-left"
                    data-finding-selector
                    aria-keyshortcuts={readOnly ? "J K ArrowUp ArrowDown" : "J K ArrowUp ArrowDown E F O"}
                    onFocus={() => setSelectedIndex(idx)}
                    onClick={() => setSelectedIndex(idx)}
                    onKeyDown={(event) => handleFindingKeyDown(event, finding, idx)}
                  >
                    <span
                      className={`rounded-sm px-1.5 py-0.5 text-xs uppercase ${getSeverityBadgeClass(finding.severity)}`}
                    >
                      {finding.severity}
                    </span>
                    <span className={`rounded-sm px-1.5 py-0.5 text-xs ${getDiffStateBadgeClass(finding.diffState)}`}>
                      {finding.diffState}
                    </span>
                    <code className="text-xs">{finding.ruleId}</code>
                    {finding.component ? (
                      <span className="rounded-sm bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                        {finding.component}
                      </span>
                    ) : null}
                  </button>

                  {/* `disposition-select` carries no styling any more -- kept as a stable
                      selector hook for tests/unit/web/findings-tab.test.ts,
                      tests/e2e/review-lifecycle.spec.ts, and tests/e2e/modal-contract.spec.ts. */}
                  {readOnly ? (
                    <span className="rounded-sm border border-border px-2 py-1 text-xs text-muted-foreground">
                      {finding.disposition.replaceAll("_", " ")}
                    </span>
                  ) : (
                    <select
                      aria-label={`Disposition for finding ${finding.ruleId}`}
                      value={finding.disposition}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        const newDisp = e.currentTarget.value as FindingDisposition;
                        if (newDisp === "accepted_risk" || newDisp === "false_positive") {
                          setModalFinding({ finding, targetDisposition: newDisp });
                        } else {
                          handleDirectDisposition(finding.fingerprint, newDisp);
                        }
                      }}
                      className="disposition-select rounded-sm border border-border bg-background px-2 py-1 text-xs text-foreground"
                    >
                      <option value="open">Open (Fix Required)</option>
                      <option value="fixed">Fixed</option>
                      <option value="accepted_risk">Accepted Risk (Waived)</option>
                      <option value="false_positive">False Positive</option>
                      <option value="not_applicable">Not Applicable</option>
                    </select>
                  )}
                </div>

                <p className="mt-2 text-sm text-foreground">{finding.message}</p>
                {recordedVirtualBomNotice(finding.ruleId, finding.message) ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {recordedVirtualBomNotice(finding.ruleId, finding.message)}
                  </p>
                ) : null}

                {/* `finding-detail-grid` carries no styling any more -- kept as a stable
                    selector hook for tests/unit/web/keyboard-triage.test.ts. */}
                <div className="finding-detail-grid mt-2 flex flex-col gap-1.5 text-xs text-muted-foreground">
                  <span>
                    📄 {finding.path} {finding.sheet ? `• Sheet: ${finding.sheet}` : ""}
                  </span>

                  {finding.decisionReason ? (
                    <div>
                      <span className="font-medium text-foreground">Decision ({finding.decisionOwner}):</span>{" "}
                      {finding.decisionReason}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2">
                    <span>Assignee:</span>
                    <span className="text-foreground">
                      {finding.assignees.length > 0 ? finding.assignees.join(", ") : "Unassigned"}
                    </span>
                    {/* `assignee-input` and `assignee-add-btn` carry no styling any more --
                        kept as stable selector hooks for tests/unit/web/findings-tab.test.ts
                        and tests/e2e/review-lifecycle.spec.ts. */}
                    {!readOnly ? (
                      <>
                        <input
                          type="text"
                          aria-label={`Add assignee for finding ${finding.ruleId}`}
                          placeholder="Add assignee…"
                          value={assigneeDraft[finding.fingerprint] ?? ""}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const value = e.currentTarget.value;
                            setAssigneeDraft((prev) => ({ ...prev, [finding.fingerprint]: value }));
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleAssign(finding.fingerprint, assigneeDraft[finding.fingerprint] ?? "");
                            }
                          }}
                          className="assignee-input rounded-sm border border-border bg-background px-2 py-1 text-xs text-foreground"
                        />
                        <button
                          type="button"
                          className="assignee-add-btn rounded-sm border border-border px-2 py-1 text-xs hover:bg-accent"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAssign(finding.fingerprint, assigneeDraft[finding.fingerprint] ?? "");
                          }}
                        >
                          Assign
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>
                {!readOnly && isSelected && reviewEvidenceKey ? (
                  <ReviewerAssistPanel
                    key={JSON.stringify([
                      reviewEvidenceKey,
                      finding.fingerprint,
                      finding.ruleId,
                      finding.severity,
                      finding.diffState,
                      finding.disposition,
                    ])}
                    finding={finding}
                  />
                ) : null}
              </article>
            );
          })
        )}
      </div>

      {!readOnly && modalFinding ? (
        <DecisionModal
          finding={modalFinding.finding}
          targetDisposition={modalFinding.targetDisposition}
          onConfirm={handleModalConfirm}
          onClose={() => setModalFinding(null)}
        />
      ) : null}
    </div>
  );
}
