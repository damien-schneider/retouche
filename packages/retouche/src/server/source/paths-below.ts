import { readdir } from "node:fs/promises";
import { join } from "node:path";

function isSourceFolder(name: string): boolean {
  return name !== "node_modules" && !name.startsWith(".");
}

/** Every file below `root` but the installed and hidden ones, the shallowest first. */
export async function pathsBelow(root: string): Promise<string[]> {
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
