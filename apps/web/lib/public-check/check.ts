import { type BoardCheck, checkBoard, type Manufacturer } from "../board-check/check.js";
import { createMachine, type Machine, type MachineAccess } from "../board-check/machine.js";
import { hasDesign, type ProjectFile } from "../board-check/project-files.js";
import { RepositoryTooLargeError } from "../board-check/repository.js";
import { readProjectZip, ZipError } from "../board-check/zip-reader.js";
import { downloadPublicRepositoryZip, type PublicRepository, PublicRepositoryNotFoundError } from "./repository.js";

/** A check that did not happen, with a sentence for the person or assistant who asked. */
export class PublicCheckError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export type PublicCheckDependencies = Readonly<{
  download?: (repository: PublicRepository) => Promise<Uint8Array>;
  start?: () => Promise<Machine>;
}>;

async function projectFilesOf(
  repository: PublicRepository,
  download: (repository: PublicRepository) => Promise<Uint8Array>,
): Promise<ProjectFile[]> {
  try {
    return await readProjectZip(await download(repository));
  } catch (error) {
    if (error instanceof PublicRepositoryNotFoundError) {
      throw new PublicCheckError(`There is no public repository ${repository.fullName}.`, 404);
    }
    if (error instanceof RepositoryTooLargeError || error instanceof ZipError) {
      throw new PublicCheckError("This repository is too large to check here.", 413);
    }
    throw error;
  }
}

/** Reads a public repository and checks its KiCad project on a machine of its own. */
export async function checkPublicRepository(
  repository: PublicRepository,
  manufacturer: Manufacturer,
  access: MachineAccess,
  dependencies: PublicCheckDependencies = {},
): Promise<BoardCheck> {
  const files = await projectFilesOf(repository, dependencies.download ?? downloadPublicRepositoryZip);
  if (!hasDesign(files)) {
    throw new PublicCheckError(`${repository.fullName} has no KiCad board or schematic.`, 422);
  }
  return checkBoard(files, manufacturer, dependencies.start ?? (() => createMachine(access)));
}
