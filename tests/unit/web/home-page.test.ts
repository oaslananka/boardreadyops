import { Window } from "happy-dom";
import { isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import HomePage, { metadata as homeMetadata } from "../../../apps/web/app/page.js";
import { PUBLIC_STRUCTURED_DATA } from "../../../apps/web/components/public-structured-data.js";

function collectText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(collectText).join(" ");
  if (isValidElement(node)) {
    return collectText((node.props as { children?: ReactNode }).children);
  }
  return "";
}

function collectLinks(node: ReactNode, hrefs: string[] = []): string[] {
  if (Array.isArray(node)) {
    for (const child of node) collectLinks(child, hrefs);
    return hrefs;
  }
  if (isValidElement(node)) {
    const props = node.props as { href?: string; children?: ReactNode; fallback?: ReactNode };
    if (typeof props.href === "string") hrefs.push(props.href);
    // Suspense keeps its fallback in a prop rather than children. The landing page's primary
    // calls to action are session-dependent and live behind one, so a walker that skipped the
    // fallback would report the page as having no primary action at all.
    if (props.fallback !== undefined) collectLinks(props.fallback, hrefs);
    collectLinks(props.children, hrefs);
  }
  return hrefs;
}

describe("HomePage", () => {
  it("publishes homepage-only canonical and Markdown alternate metadata", () => {
    expect(homeMetadata.alternates?.canonical).toBe("/");
    expect(homeMetadata.alternates?.types?.["text/markdown"]).toBe("/index.md");
  });

  it("links visible terminology and the public OpenAPI contract", () => {
    const text = collectText(HomePage());
    const links = collectLinks(HomePage());
    for (const term of ["DRC", "ERC", "BOM", "manufacturing package", "release evidence", "Check Run"]) {
      expect(text.toLowerCase()).toContain(term.toLowerCase());
    }
    expect(text).toContain("Glossary");
    expect(links).toContain("#glossary");
    expect(links).toContain("/openapi.json");
  });

  it("publishes conservative structured data for the visible product", () => {
    const graph = PUBLIC_STRUCTURED_DATA["@graph"] as Array<Record<string, unknown>>;
    expect(graph.map((item) => item["@type"])).toEqual(["WebSite", "SoftwareApplication", "WebPage", "BreadcrumbList"]);
    const webPage = graph.find((item) => item["@type"] === "WebPage");
    expect(webPage).toMatchObject({
      headline: "Know what stands between your board and production.",
      description: expect.any(String),
      url: "https://boardreadyops.com/",
      dateModified: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      breadcrumb: { "@id": "https://boardreadyops.com/#breadcrumbs" },
    });
    const serialized = JSON.stringify(PUBLIC_STRUCTURED_DATA);
    expect(serialized).not.toMatch(/aggregateRating|review|offers|price/);
  });
  it("shows the primary headline", () => {
    const text = collectText(HomePage());
    expect(text).toContain("Know what stands between your board and production.");
  });

  it("leads with a picture of a real board report that the visitor can open", () => {
    const html = renderToStaticMarkup(HomePage());
    expect(html).toContain('src="/demo/royalblue54l-report.webp"');
    expect(html).toContain('srcSet="/demo/royalblue54l-report-phone.webp"');
    expect(html).toContain('href="/demo/royalblue54l-report.html"');
    expect(html).toContain('width="1400"');
    expect(html).toContain("RoyalBlue54L Feather");
    expect(html).toContain('aria-label="Engineering glossary"');
    expect(html).toContain("Connect");
    expect(html).toContain("Review");
  });

  it("names the board of the picture, its author and its licence", () => {
    const text = collectText(HomePage()).replace(/\s+/gu, " ");
    expect(text).toContain("RoyalBlue54L Feather");
    expect(text).toContain("by LordsBoards (CERN-OHL-P-2.0)");
  });

  it("shows the command before the GitHub App", () => {
    const html = renderToStaticMarkup(HomePage());
    expect(html).toContain("npx boardreadyops");
    expect(html).toContain('aria-label="Copy the command"');
    expect(html.indexOf("npx boardreadyops")).toBeLessThan(html.indexOf("Install on GitHub", html.indexOf("<main")));
  });

  it("reconciles manufacturing generation and validation in the release FAQ", () => {
    const text = collectText(HomePage());
    expect(text).toContain("boardreadyops generate");
  });

  it("shows the three feature-grid headings", () => {
    const text = collectText(HomePage());
    expect(text).toContain("Decision first");
    expect(text).toContain("Finding things");
    expect(text).toContain("Back to the source");
  });

  it("explains the returning-customer path without asking them to reinstall", () => {
    const text = collectText(HomePage());
    expect(text).toContain("Already using BoardReadyOps?");
    expect(text).toContain("without reinstalling the GitHub App");
  });

  it("offers a signed-out reader somewhere to install from", () => {
    const links = collectLinks(HomePage());
    const installLinks = links.filter((href) => href === "https://github.com/apps/boardreadyops/installations/new");

    // A signed-in reader gets "Open dashboard" in both of these places instead; asking somebody
    // who already installed to install again is what this page used to do.
    expect(installLinks.length).toBeGreaterThanOrEqual(2);
  });

  it("links the secondary CTA to the setup preview", () => {
    const links = collectLinks(HomePage());
    expect(links).toContain("/setup");
  });

  it("links the landing navigation to product and how-it-works sections", () => {
    const links = collectLinks(HomePage());
    expect(links).toContain("#product");
    expect(links).toContain("#how-it-works");
  });

  it("shows real product proof without fabricated social proof", () => {
    const text = collectText(HomePage());
    expect(text).toContain("Pull request evidence");
    expect(text).toContain("Manufacturing readiness");
    expect(text).toContain("Your repository stays the source of truth");
    expect(text).not.toMatch(/trusted by|customers|teams worldwide|10,000|fortune 500/iu);
  });

  it("links documentation and security assurance from the premium landing navigation", () => {
    const links = collectLinks(HomePage());
    expect(links).toContain("https://docs.boardreadyops.com");
    expect(links).toContain("https://docs.boardreadyops.com/security/assurance-case/");
  });

  it("keeps trust, documentation and setup discoverable in mobile primary navigation", () => {
    const window = new Window({ url: "https://boardreadyops.com/" });
    try {
      window.document.write(renderToStaticMarkup(HomePage()));
      const nav = window.document.querySelector('nav[aria-label="Mobile navigation"]');
      expect(nav).not.toBeNull();
      expect(nav?.className).toContain("lg:hidden");
      const links = [...(nav?.querySelectorAll("a") ?? [])];
      expect(links.map((link) => [link.textContent?.trim(), link.getAttribute("href")])).toEqual([
        ["Product", "#product"],
        ["Trust", "https://docs.boardreadyops.com/security/assurance-case/"],
        ["Docs", "https://docs.boardreadyops.com"],
        ["Setup", "/setup"],
      ]);
      expect(window.document.querySelectorAll('nav[aria-label="Global navigation"]')).toHaveLength(1);
    } finally {
      void window.close();
    }
  });

  it("no longer ships a separate landing.css and uses the shared design tokens instead", async () => {
    const { access, readFile } = await import("node:fs/promises");
    await expect(access("apps/web/app/landing.css")).rejects.toThrow();
    const page = await readFile("apps/web/app/page.tsx", "utf8");
    expect(page).not.toContain("landing.css");
    expect(page).not.toMatch(/trusted by|customers|teams worldwide/i);
  });
});
