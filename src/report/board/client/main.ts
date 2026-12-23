import type { BoardPageData } from "../types.js";
import { find } from "./dom.js";
import { Page } from "./page.js";

new Page(JSON.parse(find("#data").textContent) as BoardPageData).start();
