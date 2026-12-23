import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { browserAvailable } from "./open-file.js";

interface PageRequest {
  /** An option or the configuration gives the place of the page. */
  named: boolean;
  /** A page is wanted also without a given place, if it can be opened. */
  byItself: boolean;
  /** The options and the terminal allow a browser. */
  mayOpen: boolean;
}

interface PageTarget {
  wanted: boolean;
  /** The page goes to a new temporary folder, because nobody named a place for it. */
  temporary: boolean;
  opens: boolean;
}

export function pageTarget({ named, byItself, mayOpen }: PageRequest): PageTarget {
  const opens = mayOpen && browserAvailable();
  const temporary = opens && byItself && !named;
  return { wanted: named || temporary, temporary, opens };
}

/** A folder that only this user can read, because the page shows the design. */
export async function temporaryPage(): Promise<string> {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "boardreadyops-"));
  return path.join(folder, "board-report.html");
}
