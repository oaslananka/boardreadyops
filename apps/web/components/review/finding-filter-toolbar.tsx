import type { Dispatch, KeyboardEvent, SetStateAction } from "react";
import { useMemo } from "react";
import type { DemoFinding } from "../../lib/demo-data.js";

const diffStateOrder = ["all", "new", "persistent", "regressed", "resolved"] as const;

const diffStatePresentation = {
  all: { label: "All", activeClass: "bg-primary text-primary-foreground" },
  new: { label: "+ New", activeClass: "bg-info-surface text-info" },
  persistent: { label: "Persistent", activeClass: "bg-secondary text-secondary-foreground" },
  regressed: { label: "⚠ Regressed", activeClass: "bg-danger-surface text-danger" },
  resolved: { label: "✓ Resolved", activeClass: "bg-success-surface text-success" },
} as const;

export function FindingFilterToolbar({
  findings,
  selectedDiffState,
  selectedSeverity,
  searchQuery,
  blockersOnly,
  blockerCount,
  visibleCount,
  setBlockersOnly,
  readOnly,
  setSelectedDiffState,
  setSelectedSeverity,
  setSearchQuery,
  setSelectedIndex,
}: Readonly<{
  findings: DemoFinding[];
  selectedDiffState: string;
  selectedSeverity: string;
  searchQuery: string;
  blockersOnly: boolean;
  blockerCount: number;
  visibleCount: number;
  setBlockersOnly: Dispatch<SetStateAction<boolean>>;
  readOnly: boolean;
  setSelectedDiffState: Dispatch<SetStateAction<string>>;
  setSelectedSeverity: Dispatch<SetStateAction<string>>;
  setSearchQuery: Dispatch<SetStateAction<string>>;
  setSelectedIndex: Dispatch<SetStateAction<number>>;
}>) {
  function handleDiffStateTabKeyDown(e: KeyboardEvent<HTMLButtonElement>, currentState: string) {
    const currentIndex = diffStateOrder.indexOf(currentState as (typeof diffStateOrder)[number]);
    let nextIndex: number | null = null;
    if (e.key === "ArrowRight") nextIndex = (currentIndex + 1) % diffStateOrder.length;
    else if (e.key === "ArrowLeft") nextIndex = (currentIndex - 1 + diffStateOrder.length) % diffStateOrder.length;
    else if (e.key === "Home") nextIndex = 0;
    else if (e.key === "End") nextIndex = diffStateOrder.length - 1;
    if (nextIndex === null) return;
    e.preventDefault();
    const nextState = diffStateOrder[nextIndex];
    if (!nextState) return;
    setSelectedDiffState(nextState);
    setSelectedIndex(0);
    document.getElementById(`diff-state-tab-${nextState}`)?.focus();
  }

  const counts = useMemo(() => {
    return {
      all: findings.length,
      new: findings.filter((f) => f.diffState === "new").length,
      persistent: findings.filter((f) => f.diffState === "persistent").length,
      regressed: findings.filter((f) => f.diffState === "regressed").length,
      resolved: findings.filter((f) => f.diffState === "resolved").length,
    };
  }, [findings]);

  return (
    <div className="findings-triage-toolbar flex flex-col gap-3 rounded-md border border-border bg-card p-4">
      <div className="flex flex-wrap gap-1" role="tablist" aria-label="Filter findings by diff state">
        {diffStateOrder.map((state) => (
          <button
            key={state}
            id={`diff-state-tab-${state}`}
            type="button"
            role="tab"
            aria-selected={selectedDiffState === state}
            tabIndex={selectedDiffState === state ? 0 : -1}
            className={`rounded-sm px-3 py-1.5 text-sm ${selectedDiffState === state ? diffStatePresentation[state].activeClass : "text-muted-foreground hover:text-foreground"}`}
            onClick={() => {
              setSelectedDiffState(state);
              setSelectedIndex(0);
            }}
            onKeyDown={(e) => handleDiffStateTabKeyDown(e, state)}
          >
            {diffStatePresentation[state].label} ({counts[state]})
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-label="Show open blockers"
          aria-pressed={blockersOnly}
          className={`rounded-sm border px-3 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${blockersOnly ? "border-danger bg-danger-surface text-danger" : "border-border bg-background text-foreground"}`}
          onClick={() => {
            setBlockersOnly((previous) => !previous);
            setSelectedIndex(0);
          }}
        >
          Open blockers ({blockerCount})
        </button>
        <input
          type="search"
          aria-label="Search findings"
          placeholder="Search rule, component, message..."
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.currentTarget.value);
            setSelectedIndex(0);
          }}
          className="min-w-48 flex-1 rounded-sm border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />

        {/* `triage-severity-select` carries no styling any more -- kept as a stable selector
              hook for tests/unit/web/findings-tab.test.ts. */}
        <select
          aria-label="Filter by severity"
          value={selectedSeverity}
          onChange={(e) => {
            setSelectedSeverity(e.currentTarget.value);
            setSelectedIndex(0);
          }}
          className="triage-severity-select rounded-sm border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <option value="all">All Severities</option>
          <option value="critical">Critical</option>
          <option value="error">Error</option>
          <option value="warning">Warning</option>
          <option value="info">Info</option>
        </select>

        <div className="text-xs text-muted-foreground">
          <span>When a finding is focused: </span>
          <kbd className="rounded-sm border border-border bg-muted px-1">j</kbd>
          {" / "}
          <kbd className="rounded-sm border border-border bg-muted px-1">k</kbd>
          {" navigate "}
          {!readOnly ? (
            <>
              <kbd className="rounded-sm border border-border bg-muted px-1">e</kbd>
              {" accept risk "}
              <kbd className="rounded-sm border border-border bg-muted px-1">f</kbd>
              {" false positive "}
              <kbd className="rounded-sm border border-border bg-muted px-1">o</kbd>
              {" open"}
            </>
          ) : null}
        </div>
      </div>
      <p role="status" className="text-xs text-muted-foreground">
        {visibleCount} of {findings.length} findings shown
      </p>
    </div>
  );
}
