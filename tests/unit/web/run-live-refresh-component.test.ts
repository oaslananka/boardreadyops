/**
 * @vitest-environment happy-dom
 */
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RunLiveRefresh } from "../../../apps/web/components/run-live-refresh.js";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => {
  const router = { refresh };
  return { useRouter: () => router };
});

describe("live refresh connection indicator", () => {
  const runtime = globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;
  let online: boolean;
  beforeEach(() => {
    runtime.IS_REACT_ACT_ENVIRONMENT = true;
    online = true;
    vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    refresh.mockClear();
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    delete runtime.IS_REACT_ACT_ENVIRONMENT;
  });
  it("shows a paused status on disconnect and resumes on reconnect", () => {
    act(() => root.render(createElement(RunLiveRefresh, { enabled: true })));
    expect(container.textContent).toContain("Live status updates");
    online = false;
    act(() => window.dispatchEvent(new Event("offline")));
    expect(container.textContent).toContain("Live updates paused");
    expect(container.textContent).toContain("Last loaded status");
    expect(container.querySelector(".animate-pulse")).toBeNull();
    expect(refresh).not.toHaveBeenCalled();
    online = true;
    act(() => window.dispatchEvent(new Event("online")));
    expect(container.textContent).toContain("Live status updates");
    expect(refresh).toHaveBeenCalledTimes(1);
  });
  it("does not imply live updates when initially offline", () => {
    online = false;
    act(() => root.render(createElement(RunLiveRefresh, { enabled: true })));
    expect(container.textContent).toContain("Live updates paused");
    expect(refresh).not.toHaveBeenCalled();
  });
});
