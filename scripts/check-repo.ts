import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

const WORKSPACES = ["packages", "apps"];
const MAX_FILES = 8;
const TEST_FILE = /\.test\.tsx?$/u;
const GENERIC_NAME = /^(?:utils?|helpers?)\./u;

const PACKAGE_MANIFEST = "packages/retouche/package.json";
const BABEL_7 = /^[\^~]?7\./u;
const manifestSchema = z.object({
  devDependencies: z.object({ "@babel/core": z.string() }),
  sideEffects: z.unknown().optional(),
});

const SITE_SOURCE = "apps/site/src";
const SOURCE_FILE = /\.tsx?$/u;
const VIEWPORT_VARIANT = /(?<![@\w-])(?:max-)?(?:sm|md|lg|xl|2xl):/u;

function sourceFolders(): string[] {
  return WORKSPACES.flatMap((workspace) =>
    readdirSync(workspace).map((name) => join(workspace, name, "src"))
  ).filter((folder) => existsSync(folder));
}

function isCountedFile(name: string): boolean {
  return !name.startsWith(".") && !TEST_FILE.test(name);
}

function structureProblems(folder: string): string[] {
  const entries = readdirSync(folder, { withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile() && isCountedFile(entry.name))
    .map((entry) => entry.name);
  const genericNames = files
    .filter((name) => GENERIC_NAME.test(name))
    .map((name) => `${join(folder, name)}: name the file by its domain`);
  const crowded =
    files.length > MAX_FILES
      ? [
          `${folder}: ${files.length} files besides tests, at most ${MAX_FILES}: split into sub-folders`,
        ]
      : [];
  const nested = entries
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => structureProblems(join(folder, entry.name)));
  return [...genericNames, ...crowded, ...nested];
}

function manifestProblems(): string[] {
  const manifest = manifestSchema.parse(
    JSON.parse(readFileSync(PACKAGE_MANIFEST, "utf-8"))
  );
  const babel = manifest.devDependencies["@babel/core"];
  return [
    manifest.sideEffects !== undefined &&
      `${PACKAGE_MANIFEST}: no sideEffects field: Vite's pre-bundling then drops retouche-dev/instrument's hook chunk`,
    !BABEL_7.test(babel) &&
      `${PACKAGE_MANIFEST}: @babel/core stays on 7: on Babel 8 the React Compiler skips every component with a destructured default`,
  ].filter((problem) => problem !== false);
}

function viewportVariantProblems(): string[] {
  const files = readdirSync(SITE_SOURCE, { encoding: "utf-8", recursive: true })
    .filter((path) => SOURCE_FILE.test(path))
    .map((path) => join(SITE_SOURCE, path));
  return files.flatMap((file) =>
    readFileSync(file, "utf-8")
      .split("\n")
      .flatMap((line, index) =>
        VIEWPORT_VARIANT.test(line)
          ? [
              `${file}:${index + 1}: use a container query such as @2xl: the pinned panel narrows the page, which viewport breakpoints never see`,
            ]
          : []
      )
  );
}

const problems = [
  ...sourceFolders().flatMap((folder) => structureProblems(folder)),
  ...manifestProblems(),
  ...viewportVariantProblems(),
];
for (const problem of problems) {
  console.error(problem);
}
process.exitCode = problems.length === 0 ? 0 : 1;
