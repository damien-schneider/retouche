import { STAMP_BLOB_LENGTH } from "../../../stamp/stamp";
import { isStampedFile } from "../../../stamp/stamped-files";
import type { ProjectRoots } from "../../source/project-roots";
import type { GitRepository } from "./git-repository";
import { nearestPath } from "./nearest-path";
import {
  readRepositoryFile,
  readRepositoryFiles,
  type RepositoryFile,
} from "./repository-file";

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
      nearestPath(this.#roots, tracked.get(blob)) ??
      lastPath ??
      nearestPath(this.#roots, await this.#pastPaths(blob));
    const file = known === null ? null : await this.#read(known);
    if (known !== null && file !== null) {
      return { file, path: known };
    }
    this.#working ??= this.#workingPaths();
    const working = await this.#working;
    const moved = nearestPath(this.#roots, working.get(blob));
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
    return pathsByBlob(
      await readRepositoryFiles(
        this.#roots.workspaceRoot,
        listed.filter(isStampedFile)
      )
    );
  }

  async #read(path: string): Promise<RepositoryFile | null> {
    return await readRepositoryFile(this.#roots.workspaceRoot, path);
  }
}
