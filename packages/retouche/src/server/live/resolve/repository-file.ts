import { readFile, realpath, stat } from "node:fs/promises";
import { join } from "node:path";

import { blobHash } from "../../../stamp/blob-hash";
import { workspaceRelativePath } from "../../source/workspace-path";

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
