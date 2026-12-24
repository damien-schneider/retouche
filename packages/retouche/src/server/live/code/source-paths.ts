import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { join } from "node:path";

import { isStampedFile } from "../../../stamp/stamped-files";
import { GitRepository } from "../resolve/git-repository";

function isSourceFolder(name: string): boolean {
  return name !== "node_modules" && !name.startsWith(".");
}

async function pathsBelow(root: string): Promise<string[]> {
  const paths: string[] = [];
  const folders = [""];
  for (const folder of folders) {
    const entries = await readdir(join(root, folder), { withFileTypes: true });
    for (const entry of entries) {
      const path = folder === "" ? entry.name : `${folder}/${entry.name}`;
      if (entry.isFile()) {
        paths.push(path);
      } else if (entry.isDirectory() && isSourceFolder(entry.name)) {
        folders.push(path);
      }
    }
  }
  return paths;
}

/** The files below `root` a build can stamp: all but the ignored ones in a Git repository. */
export async function stampedPaths(root: string): Promise<string[]> {
  const paths = existsSync(join(root, ".git"))
    ? await new GitRepository(root).workingPaths()
    : await pathsBelow(root);
  return paths.filter(isStampedFile);
}
