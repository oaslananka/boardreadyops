/**
 * @vitest-environment happy-dom
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BoardThumbnail } from "../../../apps/web/components/board-thumbnail.js";

type TestContainer = { querySelector(selector: string): object | null; remove(): void };
type TestRuntime = {
  document: { body: { append(child: unknown): void }; createElement(tag: string): unknown };
  HTMLImageElement: { prototype: object };
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const runtime = globalThis as unknown as TestRuntime;

describe("BoardThumbnail", () => {
  let container: TestContainer;
  let root: Root;

  beforeEach(() => {
    container = runtime.document.createElement("div") as TestContainer;
    runtime.document.body.append(container);
    root = createRoot(container as unknown as Parameters<typeof createRoot>[0]);
    runtime.IS_REACT_ACT_ENVIRONMENT = true;
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    delete runtime.IS_REACT_ACT_ENVIRONMENT;
  });

  function render(complete: boolean, naturalWidth: number): void {
    vi.spyOn(runtime.HTMLImageElement.prototype as never, "complete", "get").mockReturnValue(complete as never);
    vi.spyOn(runtime.HTMLImageElement.prototype as never, "naturalWidth", "get").mockReturnValue(naturalWidth as never);
    act(() => root.render(createElement(BoardThumbnail, { runId: "run-1", label: "feather" })));
  }

  it("shows the plain symbol when the picture had already failed before the page became interactive", () => {
    render(true, 0);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("keeps a picture that is still loading or has loaded", () => {
    render(false, 0);
    expect(container.querySelector("img")).not.toBeNull();
    act(() => root.unmount());
    root = createRoot(container as unknown as Parameters<typeof createRoot>[0]);
    vi.restoreAllMocks();
    render(true, 320);
    expect(container.querySelector("img")).not.toBeNull();
  });
});
