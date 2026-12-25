import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { noOrderReason } from "../../../apps/web/components/try-board.js";
import { AppShell } from "../../../apps/web/components/ui.js";

vi.mock("next/navigation", () => ({ usePathname: () => "/try" }));

describe("a first visit to the check in the browser", () => {
  it("does not send someone with two projects in one folder to a folder of their own", () => {
    const reason = noOrderReason("2");

    expect(reason).toContain("Upload the files of one project only.");
    expect(reason).not.toContain("folder");
  });

  it("does not claim there is something to fix when a check could not run", () => {
    expect(noOrderReason("1")).toBe(
      "No order package yet: the report shows what to fix, or which checks could not run.",
    );
  });

  it("leaves no separator behind where a phone hides the earlier crumbs", () => {
    const markup = renderToStaticMarkup(
      createElement(
        AppShell,
        { breadcrumbs: [{ href: "/", label: "Home" }, { label: "Check a board" }] },
        createElement("main", { id: "main-content" }, "content"),
      ),
    );

    expect(markup).toContain(" [&amp;_li&gt;[aria-hidden]]:hidden ");
    expect(markup).toContain("sm:[&amp;_li&gt;[aria-hidden]]:inline");
  });
});
