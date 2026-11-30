import fs from "node:fs/promises";
import path from "node:path";
import type { BomRow } from "../../bom/types.js";
import type { ProjectContext } from "../../core/context.js";
import { MAX_KICAD_TEXT_BYTES } from "../../kicad/project-model.js";
import { parseBomSchematic } from "../../kicad/schematic.js";
import { mapLimit } from "../../util/async.js";
import { HostileInputError } from "../../util/errors.js";
import { isInside, normalizePathInput } from "../../util/path.js";

const MAX_SHEETS = 500;
const MAX_TOTAL_BYTES = 128 * 1024 * 1024;

interface SheetScope {
  root: string;
  canonicalRoot: string;
  projectFile: string;
}

function invalidHierarchy(): Error {
  return new Error(
    "BOM schematic hierarchy is missing, unsafe or ambiguous; verify the declared sheets or provide a verified BOM export.",
  );
}

async function validateSheet(scope: SheetScope, file: string): Promise<number> {
  if (!isInside(scope.root, file) || !/\.kicad_sch$/iu.test(file)) throw invalidHierarchy();
  const canonical = await fs.realpath(file).catch(() => undefined);
  // Reject aliases as well as escaping symlinks; never read a foreign project through a link.
  if (!canonical || canonical !== path.resolve(scope.canonicalRoot, path.relative(scope.root, file))) {
    throw invalidHierarchy();
  }
  const stat = await fs.stat(canonical);
  if (!stat.isFile()) throw invalidHierarchy();
  if (stat.size > MAX_KICAD_TEXT_BYTES) throw new HostileInputError("BOM schematic exceeds the maximum file size.");
  const companion = file.replace(/\.kicad_sch$/iu, ".kicad_pro");
  if (companion !== scope.projectFile && (await fs.stat(companion).catch(() => undefined))?.isFile()) {
    throw invalidHierarchy();
  }
  const directories: string[] = [];
  for (let directory = path.dirname(file); directory !== scope.root; directory = path.dirname(directory)) {
    directories.push(directory);
  }
  await mapLimit(directories, 1, async (directory) => {
    if ((await fs.readdir(directory)).some((entry) => entry.toLowerCase().endsWith(".kicad_pro"))) {
      throw invalidHierarchy();
    }
  });
  return stat.size;
}

interface PendingSheet {
  file: string;
  instancePath: string | null;
  ancestors: readonly string[];
}

async function createScope(workspace: string, project: ProjectContext): Promise<SheetScope> {
  const root = path.resolve(workspace, project.root);
  const canonicalWorkspace = await fs.realpath(workspace);
  const canonicalRoot = await fs.realpath(root);
  if (
    !isInside(workspace, root) ||
    canonicalRoot !== path.resolve(canonicalWorkspace, path.relative(workspace, root))
  ) {
    throw invalidHierarchy();
  }
  return { root, canonicalRoot, projectFile: path.resolve(workspace, project.projectFile) };
}

type ParsedPage = ReturnType<typeof parseBomSchematic>;
interface VisitedPage {
  resolved: boolean;
  references: Set<string>;
}

function collectInstanceRows(
  next: PendingSheet,
  parsed: ParsedPage,
  visited: Map<string, VisitedPage>,
  instancePaths: Set<string>,
  rows: BomRow[],
): void {
  // Repeated files are valid only when every instance has explicit, distinct references.
  const prior = visited.get(next.file);
  if (prior && (!prior.resolved || !parsed.instanceReferencesResolved)) throw invalidHierarchy();
  if (parsed.instancePath) {
    if (instancePaths.has(parsed.instancePath)) throw invalidHierarchy();
    instancePaths.add(parsed.instancePath);
  }
  const references = new Set<string>();
  for (const component of parsed.components) {
    if (component.inBom === false || component.reference.startsWith("#")) continue;
    if (prior?.references.has(component.reference)) throw invalidHierarchy();
    references.add(component.reference);
    rows.push(component);
  }
  if (prior) {
    for (const reference of references) prior.references.add(reference);
  } else {
    visited.set(next.file, { resolved: parsed.instanceReferencesResolved, references });
  }
}

function queueChildren(queue: PendingSheet[], next: PendingSheet, parsed: ParsedPage): void {
  for (const reference of parsed.sheetReferences) {
    const name = normalizePathInput(reference.fileName);
    if (path.isAbsolute(name) || path.win32.isAbsolute(name) || name.includes(":")) throw invalidHierarchy();
    if (queue.length >= MAX_SHEETS)
      throw new HostileInputError("BOM schematic hierarchy exceeds the maximum sheet count.");
    queue.push({
      file: path.resolve(path.dirname(next.file), name),
      instancePath: parsed.instancePath && reference.uuid ? `${parsed.instancePath}/${reference.uuid}` : "",
      ancestors: [...next.ancestors, next.file],
    });
  }
}

/** Read only declared schematic instances belonging to this project. */
export async function loadProjectSchematicRows(workspace: string, project: ProjectContext): Promise<BomRow[]> {
  if (project.schematicFiles.length === 0) return [];
  const scope = await createScope(workspace, project);
  const projectName = path.basename(scope.projectFile, ".kicad_pro");
  const queue: PendingSheet[] = project.schematicFiles.map((file) => ({
    file: path.resolve(workspace, file),
    instancePath: null,
    ancestors: [],
  }));
  if (queue.length > MAX_SHEETS)
    throw new HostileInputError("BOM schematic hierarchy exceeds the maximum sheet count.");
  const visited = new Map<string, VisitedPage>();
  const instancePaths = new Set<string>();
  const rows: BomRow[] = [];
  let totalBytes = 0;
  // The queue grows as pages are discovered. Serial traversal enforces the aggregate budget before each read.
  await mapLimit(queue, 1, async (next) => {
    if (next.ancestors.includes(next.file)) throw invalidHierarchy();
    totalBytes += await validateSheet(scope, next.file);
    if (totalBytes > MAX_TOTAL_BYTES)
      throw new HostileInputError("BOM schematic hierarchy exceeds the maximum total size.");
    const parsed = parseBomSchematic(await fs.readFile(next.file, "utf8"), next.file, projectName, next.instancePath);
    collectInstanceRows(next, parsed, visited, instancePaths, rows);
    queueChildren(queue, next, parsed);
  });
  return rows;
}
