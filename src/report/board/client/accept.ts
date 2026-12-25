import type { BoardPageGroup, BoardPagePlace } from "../types.js";
import { waiverLines } from "../waiver-lines.js";
import { button, el } from "./dom.js";

/** What somebody typed. It stays when the list is built again. */
const draft = { fingerprint: "", reason: "", owner: "", open: false };

const NEW_FILE =
  "Say why, then save these lines as boardreadyops.yml in the project folder. The other checks stay as they are.";
const ADD_LINES =
  "Say why, then add these lines to boardreadyops.yml. If the file already has a waivers list, add only the lines under its name.";

/**
 * The way to say that a place is meant to be like this. The page cannot write files, so it gives the
 * lines for the settings file.
 */
export function accept(group: BoardPageGroup, place: BoardPagePlace, newFile: boolean): HTMLElement | undefined {
  // Notes do not block, and what is fixed or already accepted is one of them or not there any more.
  if (group.level === "note" || place.change === "fixed") return undefined;
  const fingerprint = place.facts.find(([name]) => name === "Fingerprint")?.[1];
  if (!fingerprint) return undefined;
  if (draft.fingerprint !== fingerprint) Object.assign(draft, { fingerprint, reason: "", open: false });

  const lines = el("pre", { tabindex: "0", "data-key": "waiver lines" });
  const status = el("span", { role: "status" });
  const copy = button(
    { class: "btn", "data-key": "copy waiver" },
    () => {
      copyText(lines, status);
    },
    "Copy",
  );
  const show = () => {
    const ready = draft.reason.trim() !== "" && draft.owner.trim() !== "";
    copy.disabled = !ready;
    lines.hidden = !ready;
    lines.textContent = ready ? waiverLines({ rule: group.key, ...draft, newFile }) : "";
    status.textContent = "";
  };
  const field = (name: string, label: string, value: string, keep: (typed: string) => void) => {
    const input = el("input", { type: "text", maxlength: "200", "data-key": `waiver ${name}` });
    input.value = value;
    input.addEventListener("input", () => {
      keep(input.value);
      show();
    });
    return el("label", {}, label, input);
  };
  const box = el(
    "details",
    { class: "accept" },
    el("summary", { "data-key": "accept" }, "This is intentional"),
    el("p", {}, newFile ? NEW_FILE : ADD_LINES),
    field("reason", "Why it is meant to be like this", draft.reason, (typed) => {
      draft.reason = typed;
    }),
    field("owner", "Your name", draft.owner, (typed) => {
      draft.owner = typed;
    }),
    lines,
    el("p", {}, copy, " ", status),
    el("p", { class: "after" }, "The next run lists this place as accepted, and it no longer blocks."),
  );
  box.open = draft.open;
  box.addEventListener("toggle", () => {
    draft.open = box.open;
  });
  show();
  return box;
}

/** A page opened from a file or in a frame may not use the clipboard. Then the lines are selected. */
function copyText(source: HTMLElement, status: HTMLElement): void {
  const select = () => {
    getSelection()?.selectAllChildren(source);
    status.textContent = "Selected. Copy it with the keyboard.";
  };
  const clipboard = navigator.clipboard as Clipboard | undefined;
  if (!clipboard) {
    select();
    return;
  }
  void clipboard.writeText(source.textContent).then(() => {
    status.textContent = "Copied";
  }, select);
}
