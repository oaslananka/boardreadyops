import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { RuleCheck } from "../core/context.js";
import type { RunResult } from "../core/result.js";
import { type DrawnBoard, projectToDraw } from "../report/board/data.js";
import { type BoardReportOptions, drawBoard, mainBoardFile, pageData } from "./board-report.js";
import type { LiveServer } from "./live-server.js";

interface LiveRun {
  result: RunResult;
  checks: readonly RuleCheck[];
  signal: AbortSignal;
  /** Called as soon as the page shows this result. */
  onShown?: () => void;
}

/** Brings the results of a watched project to the open pages. */
export class LiveReport {
  readonly #server: LiveServer;
  readonly #options: BoardReportOptions;
  #drawn: { digest: string; board: DrawnBoard } | undefined;

  constructor(server: LiveServer, options: Pick<BoardReportOptions, "root" | "kicadCli">) {
    this.#server = server;
    this.#options = options;
  }

  /** Shows the findings as soon as they can be drawn. New photos follow, because KiCad needs several seconds for them. */
  async show({ result, checks, signal, onShown }: LiveRun): Promise<void> {
    const options = { ...this.#options, checks, signal };
    const publish = (board: DrawnBoard | undefined, phase: "drawing" | "ready"): void => {
      this.#server.publish(pageData(result, board, options), phase);
      onShown?.();
    };
    const project = projectToDraw(result);
    const file = project && mainBoardFile(project);
    if (!project || file === undefined) {
      publish(undefined, "ready");
      return;
    }
    const digest = await fileDigest(path.resolve(options.root, file));
    const before = this.#drawn;
    if (before?.digest === digest) {
      publish({ ...before.board, project: project.projectFile }, "ready");
      return;
    }
    const layers = await drawBoard(project, options, "layers");
    signal.throwIfAborted();
    if (!layers) return;
    publish({ ...layers, photos: before?.board.photos ?? {} }, "drawing");
    const photos = await drawBoard(project, options, "photos");
    signal.throwIfAborted();
    const board = {
      ...layers,
      photos: photos?.photos ?? {},
      reasons: [...new Set([...layers.reasons, ...(photos?.reasons ?? [])])],
    };
    this.#drawn = { digest, board };
    publish(board, "ready");
  }
}

async function fileDigest(file: string): Promise<string> {
  const content = await fs.readFile(file);
  return createHash("sha256").update(path.basename(file)).update(content).digest("hex");
}
