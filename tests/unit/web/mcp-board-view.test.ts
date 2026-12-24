import { describe, expect, it } from "vitest";
import { boardView } from "../../../apps/web/mcp-board-view/render.js";

const summary = {
  verdict: "fix_before_ordering",
  rules: [
    { title: "Courtyards overlap", severity: "high", count: 3 },
    { title: "Part number missing", severity: "low", count: 1 },
  ],
  moreRules: 2,
  notChecked: ["supply.risk"],
  seeItOnTheBoard: "https://boardreadyops.com/try?github=o/b",
};

describe("assistant board view", () => {
  it("shows the picture, the problems and where to open the report", () => {
    const view = boardView({
      structuredContent: summary,
      content: [
        { type: "text", text: "{}" },
        { type: "image", data: "QUJD", mimeType: "image/png" },
      ],
    });
    expect(view).toEqual({
      headline: "Fix these before you order",
      picture: "data:image/png;base64,QUJD",
      problems: [
        { title: "Courtyards overlap", count: 3, blocks: true },
        { title: "Part number missing", count: 1, blocks: false },
      ],
      note: "2 more rules are in the full report. 1 checks could not run. Not a manufacturing approval.",
      link: "https://boardreadyops.com/try?github=o/b",
    });
  });

  it("offers no link but an https one, and works without a picture", () => {
    const view = boardView({ structuredContent: { verdict: "nothing_found", seeItOnTheBoard: "javascript:alert(1)" } });
    expect(view).toEqual({
      headline: "Nothing found that blocks an order",
      problems: [],
      note: "Not a manufacturing approval.",
    });
  });

  it("says why a check did not happen", () => {
    expect(boardView({ isError: true, content: [{ type: "text", text: "Too many checks." }] }).headline).toBe(
      "Too many checks.",
    );
    expect(boardView({ isError: true }).headline).toBe("The board could not be checked.");
  });
});
