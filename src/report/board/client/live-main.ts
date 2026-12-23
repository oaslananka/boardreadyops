import { followRuns } from "./live.js";

followRuns(Number(document.documentElement.dataset.version), (data) => {
  dispatchEvent(new CustomEvent("board-data", { detail: data }));
});
