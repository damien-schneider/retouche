import { readFile, realpath, stat } from "node:fs/promises";
import { basename, dirname, extname, isAbsolute, join } from "node:path";

import { CONFIG_FILE, isServerFrame, type SourceFile } from "../../protocol";
import { elementPlace } from "../../source/jsx-range";
import { failure, type RouteOutcome } from "../json-response";
import { pathsBelow } from "./paths-below";
import type { ProjectRoots } from "./project-roots";
import { mapServerFrame, QUERY_OR_HASH } from "./server-frame";
import { workspaceRelativePath } from "./workspace-path";

const MAX_SOURCE_BYTES = 1_048_576;
const MAX_FILE_NAME_LENGTH = 2048;
const MAX_NORMALIZE_PASSES = 8;
const SOURCE_EXTENSIONS = [
  ".astro",
  ".cjs",
  ".js",
  ".jsx",
  ".mdx",
  ".mjs",
  ".svelte",
  ".ts",
  ".tsx",
  ".vue",
];
const EXTENSION_REFUSAL = `Retouche only reads source files (${SOURCE_EXTENSIONS.join(", ")}).`;
const OUTSIDE_WORKSPACE_REFUSAL =
  "Retouche only reads files inside your repository.";
const NODE_MODULES_REFUSAL =
  "Retouche does not read files inside node_modules.";
const TURBOPACK_MODULE_SUFFIX = /(?: \[[\w-]+\])+(?: \([\w-]+\))*$/;
const URL_PREFIXES = [/^file:\/\//, /^https?:\/\/[^/]*/];
const SLASH_BEFORE_DRIVE = /^\/(?=[a-z]:[\\/])/i;
const BUNDLER_PREFIXES = [
  /^rsc:\/\/React\/[^/]+\//,
  /^webpack-internal:\/{2,}/,
  /^webpack:\/\/[^/]*\//,
  /^turbopack:\/{2,}/,
  /^\[project\]\//,
  /^\(app-pages-browser\)\//,
  /^\([\w-]+\)\/(?=\.\/)/,
  /^\/@fs(?=\/)/,
  /^\.\//,
];

interface LocatedFile {
  realPath: string;
  relativePath: string;
  size: number;
}

type CandidateCheck =
  | ({ kind: "found" } & LocatedFile)
  | { kind: "missing" }
  | { kind: "refused"; reason: string };

export interface SourceRequest {
  column: number | null;
  fileName: string;
  line: number | null;
}

function decodePath(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

function stripFirstPrefix(fileName: string, prefixes: RegExp[]): string {
  for (const prefix of prefixes) {
    if (prefix.test(fileName)) {
      return fileName.replace(prefix, "");
    }
  }
  return fileName;
}

export function normalizeSourceFileName(rawFileName: string): string {
  let fileName = rawFileName
    .trim()
    .replace(QUERY_OR_HASH, "")
    .replace(TURBOPACK_MODULE_SUFFIX, "");
  let isUrlEncoded = false;

  for (let pass = 0; pass < MAX_NORMALIZE_PASSES; pass += 1) {
    const withoutUrl = stripFirstPrefix(fileName, URL_PREFIXES);
    isUrlEncoded ||= withoutUrl !== fileName;
    const stripped = stripFirstPrefix(withoutUrl, BUNDLER_PREFIXES);
    if (stripped === fileName) {
      break;
    }
    fileName = stripped;
  }

  const path = isUrlEncoded ? decodePath(fileName) : fileName;
  return path.replace(SLASH_BEFORE_DRIVE, "");
}

function foldersUpToWorkspace(roots: ProjectRoots): string[] {
  const folders = [roots.root];
  let folder = roots.root;
  while (folder !== roots.workspaceRoot && dirname(folder) !== folder) {
    folder = dirname(folder);
    folders.push(folder);
  }
  return folders;
}

// A bundler's `[project]` is the folder of its lockfile, anywhere between the app and the repository.
function candidatePaths(fileName: string, roots: ProjectRoots): string[] {
  const candidates = foldersUpToWorkspace(roots).map((folder) =>
    join(folder, fileName)
  );
  return isAbsolute(fileName) ? [fileName, ...candidates] : candidates;
}

// Under a Vite `base` of `/app/`, modules are named `/app/src/App.tsx` and `/app/@fs/repo/ui.tsx`.
function namesUnderBase(fileName: string, urlBase: string): string[] {
  return urlBase !== "/" && fileName.startsWith(urlBase)
    ? [normalizeSourceFileName(`/${fileName.slice(urlBase.length)}`), fileName]
    : [fileName];
}

function isSourceExtension(path: string): boolean {
  return SOURCE_EXTENSIONS.includes(extname(path).toLowerCase());
}

async function checkCandidate(
  candidate: string,
  workspaceRoot: string
): Promise<CandidateCheck> {
  let realPath: string;
  let size: number;
  try {
    realPath = await realpath(candidate);
    const stats = await stat(realPath);
    if (!stats.isFile()) {
      return { kind: "missing" };
    }
    size = stats.size;
  } catch {
    return { kind: "missing" };
  }

  const relativePath = workspaceRelativePath(realPath, workspaceRoot);
  if (relativePath === null) {
    return { kind: "refused", reason: OUTSIDE_WORKSPACE_REFUSAL };
  }
  if (relativePath.split("/").includes("node_modules")) {
    return { kind: "refused", reason: NODE_MODULES_REFUSAL };
  }
  if (!isSourceExtension(realPath)) {
    return { kind: "refused", reason: EXTENSION_REFUSAL };
  }
  return { kind: "found", realPath, relativePath, size };
}

async function firstReadable(
  candidates: string[],
  workspaceRoot: string
): Promise<CandidateCheck> {
  let outcome: CandidateCheck = { kind: "missing" };
  for (const candidate of candidates) {
    const check = await checkCandidate(candidate, workspaceRoot);
    if (check.kind === "found") {
      return check;
    }
    if (outcome.kind === "missing") {
      outcome = check;
    }
  }
  return outcome;
}

// The page asks for the config by its name alone: only the app knows which folder it keeps it in.
async function configsBelow(root: string): Promise<string[]> {
  const paths = await pathsBelow(root);
  return paths
    .filter((path) => basename(path) === CONFIG_FILE)
    .map((path) => join(root, path));
}

async function locateSourceFile(
  fileName: string,
  roots: ProjectRoots,
  urlBase: string
): Promise<RouteOutcome<LocatedFile>> {
  const candidates = namesUnderBase(fileName, urlBase).flatMap((name) =>
    candidatePaths(name, roots)
  );
  const named = await firstReadable(candidates, roots.workspaceRoot);
  const check =
    named.kind === "missing" && fileName === CONFIG_FILE
      ? await firstReadable(await configsBelow(roots.root), roots.workspaceRoot)
      : named;
  if (check.kind === "found") {
    return { ok: true, value: check };
  }
  if (check.kind === "refused") {
    return failure(check.reason, 403);
  }
  return failure(`Could not find ${fileName} in ${roots.workspaceRoot}.`, 404);
}

async function namedRequest(
  frame: SourceRequest,
  roots: ProjectRoots
): Promise<RouteOutcome<{ fileName: string; request: SourceRequest }>> {
  if (
    frame.fileName.length > MAX_FILE_NAME_LENGTH ||
    frame.fileName.includes("\0")
  ) {
    return failure("That source file name is not a valid path.", 400);
  }
  const mapped = isServerFrame(frame.fileName)
    ? await mapServerFrame(frame, roots.workspaceRoot)
    : { ok: true as const, value: frame };
  if (!mapped.ok) {
    return mapped;
  }
  const fileName = normalizeSourceFileName(mapped.value.fileName);
  if (fileName === "") {
    return failure("A source file name is required.", 400);
  }
  if (!isSourceExtension(fileName)) {
    return failure(EXTENSION_REFUSAL, 403);
  }
  return { ok: true, value: { fileName, request: mapped.value } };
}

export async function readSourceFile(
  frame: SourceRequest,
  roots: ProjectRoots,
  urlBase = "/"
): Promise<RouteOutcome<SourceFile>> {
  const named = await namedRequest(frame, roots);
  if (!named.ok) {
    return named;
  }
  const { fileName, request } = named.value;

  const located = await locateSourceFile(fileName, roots, urlBase);
  if (!located.ok) {
    return located;
  }
  const { realPath, relativePath, size } = located.value;
  if (size > MAX_SOURCE_BYTES) {
    return failure(
      `${relativePath} is larger than 1 MB, too big to preview.`,
      413
    );
  }

  const code = await readFile(realPath, "utf-8");
  return {
    ok: true,
    value: {
      absolutePath: realPath,
      code,
      ...elementPlace(code, request),
      line: request.line,
      path: relativePath,
    },
  };
}
