import { readFile, realpath, stat } from "node:fs/promises";
import { join } from "node:path";

import { blobHash } from "../../../stamp/blob-hash";
import { workspaceRelativePath } from "../../source/workspace-path";

const FILES_READ_AT_ONCE = 64;

export interface RepositoryFile {
  absolutePath: string;
  blob: string;
  code: string;
  path: string;
}

/** Null when nothing readable is there, or when a link leads out of the repository. */
export async function readRepositoryFile(
  repositoryRoot: string,
  path: string
): Promise<RepositoryFile | null> {
  try {
    const absolutePath = await realpath(join(repositoryRoot, path));
    const realRelativePath = workspaceRelativePath(
      absolutePath,
      repositoryRoot
    );
    const stats = await stat(absolutePath);
    if (realRelativePath === null || !stats.isFile()) {
      return null;
    }
    const code = await readFile(absolutePath, "utf-8");
    return { absolutePath, blob: blobHash(code), code, path: realRelativePath };
  } catch {
    return null;
  }
}

/** The readable ones among `paths`. */
export async function readRepositoryFiles(
  repositoryRoot: string,
  paths: readonly string[]
): Promise<RepositoryFile[]> {
  const files: RepositoryFile[] = [];
  // Batches, because a large repository has more files than a process may open.
  for (let from = 0; from < paths.length; from += FILES_READ_AT_ONCE) {
    const batch = paths.slice(from, from + FILES_READ_AT_ONCE);
    const read = await Promise.all(
      batch.map(async (path) => await readRepositoryFile(repositoryRoot, path))
    );
    files.push(...read.filter((file) => file !== null));
  }
  return files;
}
