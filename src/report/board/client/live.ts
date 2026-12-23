import type { BoardPageData, LiveState } from "../types.js";
import { el, find } from "./dom.js";

const NO_CONNECTION = "No connection to BoardReadyOps";

/** Follows the checks of a watched project and hands over every new result. `version` is the one that is shown. */
export function followRuns(version: number, take: (data: BoardPageData) => void): void {
  const status = el("p", { class: "live", role: "status" });
  find(".top .end").before(status);
  const source = new EventSource("events");
  let shown = version;
  let newest = version;
  let loading = false;
  const say = (text: string, calm: boolean): void => {
    status.textContent = text;
    status.classList.toggle("calm", calm);
  };

  const load = async (): Promise<void> => {
    if (loading) return;
    loading = true;
    // A result can become old while it is on its way, also when its transfer fails.
    for (let tried = shown; tried < newest; ) {
      tried = newest;
      try {
        take(await newestResult());
        shown = tried;
      } catch {
        say(NO_CONNECTION, false);
      }
    }
    loading = false;
  };

  source.addEventListener("message", (event: MessageEvent<string>) => {
    const state = JSON.parse(event.data) as LiveState;
    say(statusText(state), state.phase === "ready");
    newest = state.version;
    if (state.phase === "stopped") source.close();
    void load();
  });
  source.addEventListener("error", () => {
    say(NO_CONNECTION, false);
  });
}

function statusText({ phase, message }: LiveState): string {
  switch (phase) {
    case "checking":
      return "Checking your changes";
    case "drawing":
      return "Drawing the new photo";
    case "failed":
      return `The last save could not be checked: ${message ?? "unknown reason"}`;
    case "stopped":
      return "Stopped. This is the last result.";
    case "ready":
      return "Follows your saves";
  }
}

async function newestResult(): Promise<BoardPageData> {
  const response = await fetch("report.json");
  if (!response.ok) throw new Error("no report");
  const data = (await response.json()) as BoardPageData;
  await Promise.all(Object.values(data.photos).map(({ src }) => decode(src)));
  return data;
}

/** Without this the board would disappear for a moment while the browser decodes the new photo. */
async function decode(source: string): Promise<void> {
  const picture = new Image();
  picture.src = source;
  await picture.decode().catch(() => undefined);
}
