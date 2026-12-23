import type { BoardPageData } from "../types.js";
import { find } from "./dom.js";
import { Page } from "./page.js";

const page = new Page(JSON.parse(find("#data").textContent) as BoardPageData);
page.start();
// Only a page that boardreadyops serves while it watches a project gets newer results.
addEventListener("board-data", (event) => {
  if (event instanceof CustomEvent) page.update(event.detail as BoardPageData);
});
