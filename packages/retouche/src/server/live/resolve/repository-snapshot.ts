import { join, relative, sep } from "node:path";

import { STAMP_BLOB_LENGTH } from "../../../stamp/stamp";
import { isStampedFile } from "../../../stamp/stamped-files";
import type { ProjectRoots } from "../../source/project-roots";
import type { GitRepository } from "./git-repository";
import { readRepositoryFile, type RepositoryFile } from "./repository-file";

const FILES_READ_AT_ONCE = 64;

/** The start of a blob hash, as a stamp has it, to the paths of the files with that content. */
type PathsByBlob = ReadonlyMap<string, string[]>;

export interface BlobPlace {
  /** The file as it is now, or null when it is gone. */
  file: RepositoryFile | null;
  path: string;
}

function pathsByBlob(files: Iterable<{ blob: string; path: string }>) {
  const paths = new Map<string, string[]>();
  for (const { blob, path } of files) {
    const key = blob.slice(0, STAMP_BLOB_LENGTH);
    paths.set(key, [...(paths.get(key) ?? []), path]);
  }
  return paths;
}

/** The repository at one moment: each part is read once, when first asked for. */
export class RepositorySnapshot {
  readonly #git: GitRepository;
  readonly #places = new Map<string, Promise<BlobPlace | null>>();
  readonly #roots: ProjectRoots;
  #tracked: Promise<PathsByBlob> | null = null;
  #working: Promise<PathsByBlob> | null = null;

  constructor(git: GitRepository, roots: ProjectRoots) {
    this.#git = git;
    this.#roots = roots;
  }

  /** `lastPath` is where an earlier snapshot found the blob: it spares the walk through history. */
  async place(
    blob: string,
    lastPath: string | null
  ): Promise<BlobPlace | null> {
    const place = this.#places.get(blob) ?? this.#findPlace(blob, lastPath);
    this.#places.set(blob, place);
    return await place;
  }

  async #findPlace(
    blob: string,
    lastPath: string | null
  ): Promise<BlobPlace | null> {
    this.#tracked ??= this.#trackedPaths();
    const tracked = await this.#tracked;
    const known =
      this.#nearest(tracked.get(blob)) ??
      lastPath ??
      this.#nearest(await this.#pastPaths(blob));
    const file = known === null ? null : await this.#read(known);
    if (known !== null && file !== null) {
      return { file, path: known };
    }
    this.#working ??= this.#workingPaths();
    const working = await this.#working;
    const moved = this.#nearest(working.get(blob));
    if (moved !== null) {
      return { file: await this.#read(moved), path: moved };
    }
    return known === null ? null : { file: null, path: known };
  }

  async #trackedPaths(): Promise<PathsByBlob> {
    const files = await this.#git.trackedFiles();
    return pathsByBlob(
      files
        .filter(({ path }) => isStampedFile(path))
        .map(({ oid, path }) => ({ blob: oid, path }))
    );
  }

  async #pastPaths(blob: string): Promise<string[]> {
    const oid = await this.#git.blob(blob);
    const paths = oid === null ? [] : await this.#git.pathsInHistory(oid);
    return paths.filter(isStampedFile);
  }

  /** Every source file as it is on disk, for a build made from code nobody committed. */
  async #workingPaths(): Promise<PathsByBlob> {
    const listed = await this.#git.workingPaths();
    const paths = listed.filter(isStampedFile);
    const files: RepositoryFile[] = [];
    // Batches, because a large repository has more files than a process may open.
    for (let from = 0; from < paths.length; from += FILES_READ_AT_ONCE) {
      const batch = paths.slice(from, from + FILES_READ_AT_ONCE);
      const read = await Promise.all(
        batch.map(async (path) => await this.#read(path))
      );
      files.push(...read.filter((file) => file !== null));
    }
    return pathsByBlob(files);
  }

  async #read(path: string): Promise<RepositoryFile | null> {
    return await readRepositoryFile(this.#roots.workspaceRoot, path);
  }

  /** Files with the same content can't be told apart: take the one closest to the app. */
  #nearest(paths: readonly string[] = []): string | null {
    const [nearest] = paths.toSorted((one, other) => {
      const stepsUp = this.#stepsUp(one) - this.#stepsUp(other);
      const depth = one.split("/").length - other.split("/").length;
      const order = Number(one > other) - Number(one < other);
      return [stepsUp, depth, order].find((sign) => sign !== 0) ?? 0;
    });
    return nearest ?? null;
  }

  /** How many folders up from the app the file's nearest shared folder is. */
  #stepsUp(path: string): number {
    const { root, workspaceRoot } = this.#roots;
    return relative(root, join(workspaceRoot, path))
      .split(sep)
      .filter((step) => step === "..").length;
  }
}
