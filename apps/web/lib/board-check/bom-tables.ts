import { parse } from "yaml";
import { isBomTable, topFolder } from "./project-files.js";

const SETTINGS = "boardreadyops.yml";

type Named = Readonly<{ bom?: unknown; variants?: unknown }>;

/** `bom:` of every project and variant, written as the paths of the upload are. */
function namedPaths(settings: string): Set<string> {
  let config: unknown;
  try {
    config = parse(settings);
  } catch {
    // The check on the machine reads the same file and says what is wrong with it.
    return new Set();
  }
  const projects = (config as { projects?: unknown } | null | undefined)?.projects;
  const entries = (Array.isArray(projects) ? projects : []) as Array<Named | null>;
  const named = entries.flatMap((project) => [
    project?.bom,
    ...(Array.isArray(project?.variants) ? (project.variants as Array<Named | null>).map((each) => each?.bom) : []),
  ]);
  return new Set(
    named
      .filter((bom) => typeof bom === "string")
      .map((bom) =>
        bom
          .split("/")
          .filter((part) => part !== ".")
          .join("/"),
      ),
  );
}

/**
 * The BOM tables the settings file names, among everything that was chosen. `design` are the files
 * the check takes anyway; the settings file is looked for where they start. No other file is read.
 */
export async function namedBomTables<Entry extends Readonly<{ path: string }>>(
  all: readonly Entry[],
  design: readonly Entry[],
  read: (entry: Entry) => Promise<Uint8Array>,
): Promise<Entry[]> {
  const top = topFolder(design.map((entry) => entry.path));
  const settings = design.find((entry) => entry.path === `${top}${SETTINGS}`);
  if (!settings) return [];
  const named = namedPaths(new TextDecoder().decode(await read(settings)));
  return all.filter((entry) => isBomTable(entry.path) && named.has(entry.path.slice(top.length)));
}
