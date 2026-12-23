import crypto from "node:crypto";
import { createReadStream } from "node:fs";
import path from "node:path";
import { loadBom } from "../bom/loader.js";
import type { BomRow } from "../bom/types.js";
import type { BoardReadyOpsConfig } from "../core/config.js";
import type { PipelineOptions, ProjectContext } from "../core/context.js";
import type { FabricationSnapshot } from "../core/diff/fabrication.js";
import { HostileInputError } from "../util/errors.js";
import { toPosixPath } from "../util/path.js";
import { resolveProjectBomPaths } from "./bom/project-files.js";
import { loadProjectSchematicRows } from "./bom/schematic-rows.js";
import { projectScopedOutputFiles } from "./output-scope.js";

const manufacturingPatterns: Record<string, string[]> = {
  gerber: ["**/*.gbr", "**/*.gbrjob"],
  drill: ["**/*.drl"],
  position: ["**/*.pos", "**/*position*.csv"],
};

interface BomEvidenceCaptureError {
  project: string;
  error: unknown;
}

interface FabricationSnapshotCapture {
  snapshot: FabricationSnapshot;
  bomEvidenceErrors: BomEvidenceCaptureError[];
}

export async function captureFabricationSnapshot(
  root: string,
  projects: ProjectContext[],
  options: PipelineOptions,
  config: BoardReadyOpsConfig,
): Promise<FabricationSnapshotCapture> {
  const loadedBoms = await loadBomRows(await resolveProjectBomPaths(root, projects, options, config));
  const schematic =
    loadedBoms.paths.length > 0
      ? { rows: [] as BomRow[], errors: [] as BomEvidenceCaptureError[] }
      : await loadSchematicRows(root, projects);
  const bomRows = loadedBoms.paths.length > 0 ? loadedBoms.rows : schematic.rows;
  const snapshotBom = bomRows.map((row) => snapshotBomRow(root, row));
  const outputs = await Promise.all(
    [
      loadedBoms.paths.length > 0 ? outputFromFiles(root, "bom", loadedBoms.paths) : outputFromRows("bom", snapshotBom),
      ...Object.entries(manufacturingPatterns).map(async ([kind, patterns]) =>
        outputFromFiles(root, kind, await projectScopedOutputFiles(root, projects, patterns)),
      ),
    ].filter((entry): entry is Promise<FabricationSnapshot["outputs"][number]> => Boolean(entry)),
  );

  return {
    snapshot: {
      bom: snapshotBom.toSorted(compareSnapshotBomRows),
      outputs: outputs.toSorted((a, b) => a.kind.localeCompare(b.kind)),
    },
    bomEvidenceErrors: schematic.errors,
  };
}

async function loadBomRows(paths: string[]): Promise<{ paths: string[]; rows: BomRow[] }> {
  const loadedPaths: string[] = [];
  const rows: BomRow[] = [];
  for (const bomPath of paths) {
    try {
      rows.push(...(await loadBom(bomPath)));
      loadedPaths.push(bomPath);
    } catch {
      // Fabrication snapshots should not make non-BOM scans depend on BOM availability.
    }
  }
  return { paths: loadedPaths, rows };
}

async function loadSchematicRows(
  root: string,
  projects: ProjectContext[],
): Promise<{ rows: BomRow[]; errors: BomEvidenceCaptureError[] }> {
  const rows: BomRow[] = [];
  for (const project of projects) {
    try {
      for (const row of await loadProjectSchematicRows(root, project)) rows.push(row);
    } catch (error) {
      // An incomplete hierarchy gives no trustworthy BOM snapshot; the BOM rules report it when they are on.
      // Hostile input is never hidden, also when no BOM rule runs.
      const errors = error instanceof HostileInputError ? [{ project: toPosixPath(project.projectFile), error }] : [];
      return { rows: [], errors };
    }
  }
  return { rows, errors: [] };
}

function snapshotBomRow(root: string, row: BomRow): FabricationSnapshot["bom"][number] {
  return {
    reference: row.reference,
    sourcePath: sourcePath(root, row.sourcePath),
    value: row.value,
    footprint: row.footprint,
    manufacturer: row.manufacturer,
    mpn: row.mpn,
    suppliers: row.suppliers,
    lifecycle: row.lifecycle,
    dnp: row.dnp,
    quantity: row.quantity,
    compliance: row.compliance,
  };
}

function sourcePath(root: string, source: string): string {
  return toPosixPath(path.isAbsolute(source) ? path.relative(root, source) : source);
}

function compareSnapshotBomRows(
  left: FabricationSnapshot["bom"][number],
  right: FabricationSnapshot["bom"][number],
): number {
  return left.reference.localeCompare(right.reference) || (left.sourcePath ?? "").localeCompare(right.sourcePath ?? "");
}

async function outputFromFiles(
  root: string,
  kind: string,
  files: string[],
): Promise<FabricationSnapshot["outputs"][number]> {
  return {
    kind,
    files: await Promise.all(
      files.map(async (file) => ({
        path: toPosixPath(path.relative(root, file)),
        digest: await hashFile(file),
      })),
    ),
  };
}

async function hashFile(file: string): Promise<string> {
  const hash = crypto.createHash("sha256");
  for await (const chunk of createReadStream(file)) {
    hash.update(chunk);
  }
  return hash.digest("hex");
}

async function outputFromRows(
  kind: string,
  rows: FabricationSnapshot["bom"],
): Promise<FabricationSnapshot["outputs"][number]> {
  return {
    kind,
    files:
      rows.length === 0
        ? []
        : [
            {
              path: "schematic",
              digest: crypto.createHash("sha256").update(JSON.stringify(rows)).digest("hex"),
            },
          ],
  };
}
