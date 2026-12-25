import path from "node:path";
import type { ProjectContext, RuleCheck } from "../core/context.js";
import type { FabricationDiff } from "../core/diff/fabrication.js";
import type { RunResult } from "../core/result.js";
import {
  type BoardImages,
  type BoardLayerImage,
  type BoardPhoto,
  drawBoardImages,
  layerFileSuffix,
} from "../kicad/board-images.js";
import { type BoardPlan, readBoardPlan } from "../kicad/board-plan.js";
import type { EarlierResult } from "../report/board/comparison.js";
import { boardPageData, type DrawnBoard, projectToDraw } from "../report/board/data.js";
import type { ReportArtifact } from "../report/board/data-evidence.js";
import { boardPageHtml } from "../report/board/page.js";
import type { BoardPageData } from "../report/board/types.js";
import { timed } from "../util/run-scope.js";

export interface BoardReportOptions {
  /** The scanned directory. Board files in the result are relative to it. */
  root: string;
  checks?: readonly RuleCheck[] | undefined;
  kicadCli?: string | undefined;
  signal?: AbortSignal | undefined;
  artifacts?: readonly ReportArtifact[] | undefined;
  /** Changes since the previous release. */
  changes?: FabricationDiff | undefined;
  /** An earlier result, to show what is new and what is fixed. */
  base?: EarlierResult | undefined;
  /** The board as it was before the change, to flip between the two. */
  before?: EarlierBoard | undefined;
  /** Called before the board is drawn, which takes several seconds. */
  onDraw?: (() => void) | undefined;
}

export interface EarlierBoard {
  /** Where it comes from, for example "commit 1a2b3c4". */
  name: string;
  /** The board file, anywhere on disk. */
  file: string;
  /** Text variables of the project, so that its own 3D models are found although the file lies elsewhere. */
  variables?: Readonly<Record<string, string>>;
}

/** Draws the board of the run and returns the report as one HTML file, with the data that it shows. */
export async function createBoardReport(
  result: RunResult,
  options: BoardReportOptions,
): Promise<{ data: BoardPageData; page: string }> {
  const project = projectToDraw(result);
  const board = project ? await drawBoard(project, options) : undefined;
  const before = board && options.before ? await drawBefore(options.before, options) : undefined;
  const data = pageData(result, board && before ? { ...board, before } : board, options);
  return { data, page: boardPageHtml(data) };
}

export function pageData(result: RunResult, board: DrawnBoard | undefined, options: BoardReportOptions): BoardPageData {
  return boardPageData({
    result,
    board,
    changes: options.changes,
    base: options.base,
    ...(options.checks ? { checks: options.checks } : {}),
    ...(options.artifacts ? { artifacts: options.artifacts } : {}),
  });
}

/** Draws the board with KiCad: everything, or only the layers or the photos. */
export async function drawBoard(
  project: ProjectContext,
  options: BoardReportOptions,
  only?: "layers" | "photos",
): Promise<DrawnBoard | undefined> {
  const file = mainBoardFile(project);
  if (file === undefined) return undefined;
  options.onDraw?.();
  const boardFile = path.resolve(options.root, file);
  const plan = await readBoardPlan(boardFile);
  if (!plan) {
    const reasons = [`${file} could not be read`];
    return { project: project.projectFile, outline: "", photos: {}, layers: {}, parts: [], reasons };
  }
  const images = await timed(`draw ${path.basename(boardFile)}`, () =>
    drawBoardImages(boardFile, {
      ...(options.kicadCli ? { kicadCli: options.kicadCli } : {}),
      ...(options.signal ? { signal: options.signal } : {}),
      ...(only ? { only } : {}),
    }),
  );
  options.signal?.throwIfAborted();
  return {
    project: project.projectFile,
    ...plan,
    ...(images.kicadVersion ? { kicad: images.kicadVersion } : {}),
    photos: photos(images, plan),
    layers: layers(images, plan),
    reasons: images.reasons,
  };
}

/** Only the photos: they are what a person compares. */
async function drawBefore(before: EarlierBoard, options: BoardReportOptions): Promise<DrawnBoard["before"]> {
  const plan = await readBoardPlan(before.file);
  if (!plan) return undefined;
  const images = await timed("draw the board before the change", () =>
    drawBoardImages(before.file, {
      only: "photos",
      ...(before.variables ? { variables: before.variables } : {}),
      ...(options.kicadCli ? { kicadCli: options.kicadCli } : {}),
      ...(options.signal ? { signal: options.signal } : {}),
    }),
  );
  options.signal?.throwIfAborted();
  const drawn = photos(images, plan);
  return drawn.front || drawn.back ? { name: before.name, photos: drawn } : undefined;
}

/** The board with the name of the project; KiCad opens the same one. */
export function mainBoardFile(project: ProjectContext): string | undefined {
  const name = path.parse(project.projectFile).name;
  return project.boardFiles.find((file) => path.parse(file).name === name) ?? project.boardFiles.at(0);
}

function photos(images: BoardImages, plan: BoardPlan): DrawnBoard["photos"] {
  const front = pagePhoto(images.photo.front, plan);
  const back = pagePhoto(images.photo.back, plan);
  return { ...(front ? { front } : {}), ...(back ? { back } : {}) };
}

/** The renderer says where the board is in the picture; the page needs where the picture is around the board. */
function pagePhoto(photo: BoardPhoto | undefined, { box }: BoardPlan): DrawnBoard["photos"]["front"] {
  if (!photo?.rect || !box) return undefined;
  const width = box[2] / photo.rect.width;
  const height = box[3] / photo.rect.height;
  return {
    src: `data:image/png;base64,${photo.png.toString("base64")}`,
    rect: [box[0] - photo.rect.x * width, box[1] - photo.rect.y * height, width, height],
  };
}

const SHOWN_LAYERS = new Set<BoardLayerImage["group"]>(["copper", "mask", "silkscreen", "courtyard"]);

function layers({ layers: drawn }: BoardImages, plan: BoardPlan): DrawnBoard["layers"] {
  const shown = [...drawn.front, ...drawn.back, ...drawn.inner].filter((image) => SHOWN_LAYERS.has(image.group));
  // The edge drawing is only needed when the outline could not be read from the board file.
  if (plan.outline === "" && drawn.outline) shown.push(drawn.outline);
  return Object.fromEntries(shown.map((image) => [layerFileSuffix(image.layer), image.svg]));
}
