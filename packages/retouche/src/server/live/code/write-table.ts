import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import type { LiveCodePlace } from "../../../live/live-protocol";
import { stampedElements } from "../../../stamp/stamp-source";
import { resolveProjectRoots } from "../../source/project-roots";
import { elementOpening } from "../resolve/element-opening";
import { nearestPath } from "../resolve/nearest-path";
import {
  readRepositoryFiles,
  type RepositoryFile,
} from "../resolve/repository-file";
import type { CodeTable } from "./code-table";
import { stampedPaths } from "./source-paths";

const SHOWN = { chars: 4000, lines: 40 };

const OWN_MODULE = /^(?:[#./~]|@\/)/u;

/** Which packages the build marks is in its config, so the table has them all. */
function isPackage(module: string): boolean {
  return !OWN_MODULE.test(module);
}

function filesByBlob(
  files: readonly RepositoryFile[]
): Map<string, RepositoryFile[]> {
  const byBlob = new Map<string, RepositoryFile[]>();
  for (const file of files) {
    const same = byBlob.get(file.blob);
    if (same) {
      same.push(file);
    } else {
      byBlob.set(file.blob, [file]);
    }
  }
  return byBlob;
}

function elementPlaces(
  code: string,
  path: string
): [stamp: string, place: LiveCodePlace][] {
  return stampedElements(code, path, isPackage).map(({ element, stamp }) => [
    stamp,
    {
      ...elementOpening(code, element, SHOWN),
      component: element.component,
      line: element.line,
      path,
    },
  ]);
}

/** The code of every element a build of the app in `folder` stamps, found from the source alone. */
export async function codeTable(folder: string): Promise<CodeTable> {
  const roots = resolveProjectRoots(folder);
  const files = await readRepositoryFiles(
    roots.workspaceRoot,
    await stampedPaths(roots.workspaceRoot)
  );
  const places = [...filesByBlob(files).values()].flatMap((same) => {
    const path = nearestPath(
      roots,
      same.map((file) => file.path)
    );
    const [file] = same;
    return file === undefined || path === null
      ? []
      : elementPlaces(file.code, path);
  });
  return {
    format: "retouche-code",
    places: Object.fromEntries(places),
    version: 1,
  };
}

/** Returns how many elements the file holds the code of. */
export async function writeCodeTable(
  folder: string,
  file: string
): Promise<number> {
  const table = await codeTable(folder);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(table));
  return Object.keys(table.places).length;
}
