import { join, relative, sep } from "node:path";

import type { ProjectRoots } from "../../source/project-roots";

/** How many folders up from the app the file's nearest shared folder is. */
function stepsUp({ root, workspaceRoot }: ProjectRoots, path: string): number {
  return relative(root, join(workspaceRoot, path))
    .split(sep)
    .filter((step) => step === "..").length;
}

/** Files with the same content can't be told apart: take the one closest to the app. */
export function nearestPath(
  roots: ProjectRoots,
  paths: readonly string[] = []
): string | null {
  const [nearest] = paths.toSorted((one, other) => {
    const steps = stepsUp(roots, one) - stepsUp(roots, other);
    const depth = one.split("/").length - other.split("/").length;
    const order = Number(one > other) - Number(one < other);
    return [steps, depth, order].find((sign) => sign !== 0) ?? 0;
  });
  return nearest ?? null;
}
