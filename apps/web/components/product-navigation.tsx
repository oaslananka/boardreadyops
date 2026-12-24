"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "../lib/utils.js";
import { BrandMarkLockup } from "./brand-mark.js";
import { dashboardItem, isCurrentRoute, navigationGroups } from "./navigation-model.js";
import { ProductIcon } from "./product-icons.js";
import { ThemeToggle } from "./theme-toggle.js";

const COMPACT_STORAGE_KEY = "boardreadyops.product-nav.compact";

// Group labels like "1. Get a board in" contain spaces and punctuation that are invalid
// in an HTML id, so derive a slug for the id/aria-labelledby pair instead of using the
// label verbatim.
function slugify(label: string): string {
  return label
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join("-");
}

/** The operator's menu item. The page behind it checks access again on the server. */
function useIsAdmin(): boolean {
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    if (typeof fetch !== "function") return;
    let current = true;
    void Promise.resolve(fetch("/api/auth/admin", { credentials: "same-origin" }))
      .then(async (response) => (response.ok ? ((await response.json()) as { admin?: unknown }) : undefined))
      .then((body) => {
        if (current && body?.admin === true) setIsAdmin(true);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, []);
  return isAdmin;
}

function AdminLink({
  pathname,
  compact,
  onNavigate,
}: Readonly<{ pathname: string | null; compact: boolean; onNavigate: () => void }>) {
  if (!useIsAdmin()) return null;
  return (
    <Link
      href="/admin"
      aria-current={isCurrentRoute(pathname ?? "", "/admin") ? "page" : undefined}
      title={compact ? "Admin" : undefined}
      onClick={onNavigate}
      className="flex min-h-11 items-center gap-2.5 rounded-md border-t border-border px-2.5 py-2 text-sm text-foreground hover:bg-accent md:min-h-9"
    >
      <ProductIcon name="settings" />
      {!compact && <span>Admin</span>}
    </Link>
  );
}

export function ProductNavigation() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const firstLinkRef = useRef<HTMLAnchorElement>(null);
  const wasMobileOpen = useRef(false);

  useEffect(() => {
    if (mobileOpen) {
      wasMobileOpen.current = true;
      document.body.style.overflow = "hidden";
      firstLinkRef.current?.focus();
    } else {
      document.body.style.overflow = "";
      if (wasMobileOpen.current) menuButtonRef.current?.focus();
      wasMobileOpen.current = false;
    }

    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  useEffect(() => {
    function handleDrawerKeys(event: KeyboardEvent): void {
      if (!mobileOpen) return;
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileOpen(false);
        return;
      }
      if (event.key !== "Tab") return;

      const drawer = document.getElementById("product-navigation-drawer");
      if (!drawer) return;
      const linksAndControls = drawer.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
      const first = linksAndControls.item(0);
      const last = linksAndControls.item(linksAndControls.length - 1);
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      } else if (!drawer.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleDrawerKeys);
    return () => document.removeEventListener("keydown", handleDrawerKeys);
  }, [mobileOpen]);

  useEffect(() => {
    const desktop = window.matchMedia?.("(min-width: 768px)");
    if (!desktop) return;
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setMobileOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  // Keep a deep-linked advanced page visible when arriving from the
  // command palette or browser history. Other destinations stay discoverable in
  // the palette without filling the sidebar with advanced choices.
  useEffect(() => {
    if (
      navigationGroups
        .find((group) => group.label === "Advanced")
        ?.items.some((item) => isCurrentRoute(pathname, item.href))
    ) {
      setAdvancedOpen(true);
    }
  }, [pathname]);

  // Read the persisted collapse state after mount rather than during initial
  // render, so server and first client render both start expanded (no
  // hydration mismatch) and only then adopt whatever the viewer chose last.
  useEffect(() => {
    try {
      if (window.localStorage.getItem(COMPACT_STORAGE_KEY) === "true") setCompact(true);
    } catch {
      // Storage may be unavailable (private browsing, disabled cookies); collapse just won't persist.
    }
  }, []);

  function toggleCompact() {
    setCompact((value) => {
      const next = !value;
      try {
        window.localStorage.setItem(COMPACT_STORAGE_KEY, String(next));
      } catch {
        // Non-fatal: navigation still toggles for this session even if it can't be remembered.
      }
      return next;
    });
  }

  const dashboardCurrent = isCurrentRoute(pathname, dashboardItem.href);

  return (
    <>
      <button
        ref={menuButtonRef}
        className="product-mobile-trigger fixed left-4 top-3 z-40 flex size-11 items-center justify-center rounded-md border border-border bg-card shadow-e1 md:hidden"
        type="button"
        aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
        aria-controls="product-navigation-drawer"
        aria-expanded={mobileOpen}
        onClick={() => setMobileOpen((open) => !open)}
      >
        <ProductIcon name={mobileOpen ? "close" : "menu"} />
      </button>

      {mobileOpen ? (
        <button
          className="fixed inset-0 z-30 bg-background/80 md:hidden"
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      {/* biome-ignore lint/a11y/useAriaPropsSupportedByRole: the responsive role is dialog whenever aria-modal is enabled */}
      <aside
        id="product-navigation-drawer"
        className={cn(
          // `product-rail` carries no styling any more (its styles.css rules are gone) -- it is kept
          // as a stable selector hook for tests/e2e/regression-audit-findings.spec.ts.
          "product-rail fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r border-border bg-card transition-transform md:sticky md:top-0 md:h-dvh md:translate-x-0",
          compact && "md:w-16",
          !mobileOpen && "invisible -translate-x-full md:visible md:translate-x-0",
        )}
        role={mobileOpen ? "dialog" : undefined}
        aria-modal={mobileOpen || undefined}
        aria-label={mobileOpen ? "Product navigation drawer" : undefined}
        data-compact={compact}
        data-mobile-open={mobileOpen}
      >
        <Link
          className="flex items-center gap-2 border-b border-border px-4 py-4"
          href="/"
          aria-label="BoardReadyOps home"
        >
          <BrandMarkLockup size={25} className="shrink-0" />
        </Link>

        <nav aria-label="Product navigation" className="flex-1 overflow-y-auto overscroll-contain px-2 py-3">
          <Link
            ref={firstLinkRef}
            href={dashboardItem.href}
            aria-current={dashboardCurrent ? "page" : undefined}
            title={compact ? dashboardItem.label : undefined}
            onClick={() => setMobileOpen(false)}
            className={cn(
              "mb-3 flex min-h-11 items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-bold md:min-h-9",
              dashboardCurrent ? "bg-primary/10 text-primary" : "text-foreground hover:bg-accent",
            )}
          >
            <ProductIcon name={dashboardItem.icon} />
            {!compact && <span>{dashboardItem.label}</span>}
          </Link>

          {navigationGroups.map((group) => (
            <section
              key={group.label}
              aria-labelledby={group.label === "Advanced" ? undefined : `nav-${slugify(group.label)}`}
              className="mb-4"
            >
              {group.label === "Advanced" ? (
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center rounded-md px-2.5 py-2 text-left text-xs font-bold uppercase tracking-wide text-muted-foreground hover:bg-muted md:min-h-9"
                  aria-expanded={advancedOpen}
                  aria-controls="nav-advanced-items"
                  aria-label={advancedOpen ? "Hide advanced tools" : "Show advanced tools"}
                  title={compact ? "Advanced tools" : undefined}
                  onClick={() => {
                    setAdvancedOpen((open) => !open);
                  }}
                >
                  <ProductIcon name="policies" />
                  {!compact && <span className="ml-2">Advanced tools {advancedOpen ? "−" : "+"}</span>}
                </button>
              ) : null}
              {group.label !== "Advanced" && !compact ? (
                <h2
                  id={`nav-${slugify(group.label)}`}
                  className="px-2.5 pb-1.5 text-[11px] font-bold uppercase tracking-wide text-muted-foreground"
                >
                  {group.label}
                </h2>
              ) : null}
              <ul
                id={group.label === "Advanced" ? "nav-advanced-items" : undefined}
                className="flex flex-col gap-0.5"
                hidden={group.label === "Advanced" && !advancedOpen}
                style={group.label === "Advanced" && !advancedOpen ? { display: "none" } : undefined}
              >
                {group.items.map((item) => {
                  const current = isCurrentRoute(pathname, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={current ? "page" : undefined}
                        title={compact ? item.label : undefined}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          "flex min-h-11 items-center gap-2.5 rounded-md px-2.5 py-2 text-sm md:min-h-9",
                          current ? "bg-primary/10 font-medium text-primary" : "text-foreground hover:bg-accent",
                        )}
                      >
                        <ProductIcon name={item.icon} />
                        {!compact && <span>{item.label}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </nav>

        <div className="flex flex-col gap-2 border-t border-border px-2.5 py-3">
          <a
            href="https://docs.boardreadyops.com"
            target="_blank"
            rel="noreferrer"
            className="flex min-h-11 items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground hover:bg-accent md:min-h-9"
          >
            <ProductIcon name="docs" />
            {!compact && <span>Docs</span>}
          </a>
          {!compact && <ThemeToggle variant="nav-row" />}
          <button
            type="button"
            aria-label={compact ? "Expand navigation" : "Collapse navigation"}
            title={compact ? "Expand navigation" : "Collapse navigation"}
            onClick={toggleCompact}
            // `product-compact-toggle` is an unstyled selector hook for the e2e regression spec.
            className="product-compact-toggle flex min-h-11 items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-muted-foreground hover:bg-accent md:min-h-9"
          >
            <ProductIcon name="menu" />
            {!compact && <span>Collapse</span>}
          </button>
          <AdminLink
            pathname={pathname}
            compact={compact}
            onNavigate={() => {
              setMobileOpen(false);
            }}
          />
        </div>
      </aside>
    </>
  );
}
