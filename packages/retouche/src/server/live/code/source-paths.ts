import { existsSync } from "node:fs";
import { join } from "node:path";

import { isStampedFile } from "../../../stamp/stamped-files";
import { pathsBelow } from "../../source/paths-below";
import { GitRepository } from "../resolve/git-repository";

/** The files below `root` a build can stamp: all but the ignored ones in a Git repository. */
export async function stampedPaths(root: string): Promise<string[]> {
  const paths = existsSync(join(root, ".git"))
    ? await new GitRepository(root).workingPaths()
    : await pathsBelow(root);
  return paths.filter(isStampedFile);
}
