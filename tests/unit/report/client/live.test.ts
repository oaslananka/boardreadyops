// @vitest-environment happy-dom
import page from "virtual:board-report-page";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { followRuns } from "../../../../src/report/board/client/live.js";
import type { LiveState } from "../../../../src/report/board/types.js";
import { sampleData } from "./sample.js";

class Source extends EventTarget {
  static last: Source;
  closed = false;
  constructor(readonly address: string) {
    super();
    Source.last = this;
  }
  close(): void {
    this.closed = true;
  }
  say(state: LiveState): void {
    this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(state) }));
  }
}

const answers = new Map<number, string>();
let asked = 0;
let decoded: string[] = [];
let decodes = true;

beforeEach(() => {
  document.body.innerHTML = page.body;
  asked = 0;
  decoded = [];
  decodes = true;
  vi.stubGlobal("EventSource", Source);
  vi.stubGlobal("fetch", async (address: string) => {
    asked += 1;
    expect(address).toBe("report.json");
    return { ok: true, json: async () => sampleData({ project: answers.get(asked) ?? "Board" }) };
  });
  vi.stubGlobal(
    "Image",
    class {
      src = "";
      async decode(): Promise<void> {
        if (!decodes) throw new Error("not a picture");
        decoded.push(this.src);
      }
    },
  );
});

afterEach(() => {
  answers.clear();
  vi.unstubAllGlobals();
});

const status = () => document.querySelector(".top .live")?.textContent;

describe("live report", () => {
  it("says what happens and takes every new result once", async () => {
    const taken: string[] = [];
    followRuns(3, (data) => taken.push(data.project));
    expect(Source.last.address).toBe("events");
    Source.last.say({ phase: "ready", version: 3 });
    expect(status()).toBe("Follows your saves");
    Source.last.say({ phase: "checking", version: 3 });
    expect(status()).toBe("Checking your changes");
    answers.set(1, "Changed");
    Source.last.say({ phase: "drawing", version: 4 });
    expect(status()).toBe("Drawing the new photo");
    await vi.waitFor(() => expect(taken).toEqual(["Changed"]));
    expect(decoded).toHaveLength(2);
    Source.last.say({ phase: "ready", version: 4 });
    await Promise.resolve();
    expect(asked).toBe(1);
  });

  it("asks again when a newer result came during the transfer", async () => {
    const taken: string[] = [];
    answers.set(1, "Older");
    answers.set(2, "Newer");
    followRuns(1, (data) => taken.push(data.project));
    Source.last.say({ phase: "drawing", version: 2 });
    Source.last.say({ phase: "ready", version: 3 });
    await vi.waitFor(() => expect(taken).toEqual(["Older", "Newer"]));
    expect(asked).toBe(2);
  });

  it("shows a result although its photo cannot be decoded", async () => {
    decodes = false;
    const taken: string[] = [];
    followRuns(1, (data) => taken.push(data.project));
    Source.last.say({ phase: "ready", version: 2 });
    await vi.waitFor(() => expect(taken).toEqual(["Board"]));
  });

  it("says why a check failed, that the connection is lost and that it was stopped", async () => {
    followRuns(1, () => undefined);
    Source.last.say({ phase: "failed", version: 1, message: "board.kicad_pcb could not be read" });
    expect(status()).toBe("The last save could not be checked: board.kicad_pcb could not be read");
    Source.last.dispatchEvent(new Event("error"));
    expect(status()).toBe("No connection to BoardReadyOps");
    Source.last.say({ phase: "stopped", version: 1 });
    expect(status()).toBe("Stopped. This is the last result.");
    expect(Source.last.closed).toBe(true);
  });

  it("keeps the old result when the transfer fails, and tries again with the next one", async () => {
    vi.stubGlobal("fetch", async () => {
      asked += 1;
      if (asked === 1) throw new Error("offline");
      return { ok: asked > 2, json: async () => sampleData() };
    });
    const taken: string[] = [];
    followRuns(1, (data) => taken.push(data.project));
    Source.last.say({ phase: "ready", version: 2 });
    await vi.waitFor(() => expect(status()).toBe("No connection to BoardReadyOps"));
    Source.last.say({ phase: "ready", version: 3 });
    await vi.waitFor(() => expect(asked).toBe(2));
    Source.last.say({ phase: "ready", version: 4 });
    await vi.waitFor(() => expect(taken).toEqual(["Main board"]));
  });

  it("changes the open page", async () => {
    document.body.insertAdjacentHTML("beforeend", '<script type="application/json" id="data"></script>');
    const data = document.querySelector("#data");
    if (data) data.textContent = JSON.stringify(sampleData());
    document.documentElement.dataset.version = "1";
    await import("../../../../src/report/board/client/main.js");
    await import("../../../../src/report/board/client/live-main.js");
    answers.set(1, "Changed board");
    Source.last.say({ phase: "ready", version: 1 });
    expect(asked).toBe(0);
    Source.last.say({ phase: "ready", version: 2 });
    await vi.waitFor(() => expect(document.querySelector("h1")?.textContent).toBe("Changed board"));
  });
});
