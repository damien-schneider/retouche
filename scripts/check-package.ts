import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, posix, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { z } from "zod";

const PACKAGE = resolve("packages/retouche");
const TARBALL = join(PACKAGE, "retouche.tgz");
// The oldest versions the package accepts: an import of a newer API fails here.
const PEERS = ["react@19.0.0", "react-dom@19.0.0", "vite@5.0.0"];
const MODULE_FILE = /\.c?js$/u;
const BUNDLED_MODULE =
  /node_modules\/\.bun\/(?<name>[^/\s]+?)@(?<version>\d[^/+\s]*)/gu;

const manifestSchema = z.object({
  bin: z.object({ retouche: z.string() }),
  exports: z.record(
    z.string(),
    z.union([
      // "./package.json", which is no module, and the loader, which nobody imports by type.
      z.string().transform(() => null),
      z.object({ default: z.string(), types: z.string() }),
    ])
  ),
  name: z.string(),
});

function bundledPackages(dist: string): Set<string> {
  const code = readdirSync(dist)
    .filter((name) => MODULE_FILE.test(name))
    .map((name) => readFileSync(join(dist, name), "utf-8"))
    .join("\n");
  return new Set(
    Array.from(
      code.matchAll(BUNDLED_MODULE),
      ([, name = "", version = ""]) =>
        `| \`${name.replace("+", "/")}\` | ${version} |`
    )
  );
}

function noticeProblems(installed: string): string[] {
  const notices = readFileSync(
    join(installed, "THIRD-PARTY-NOTICES.md"),
    "utf-8"
  );
  const bundled = bundledPackages(join(installed, "dist"));
  if (bundled.size === 0) {
    return ["dist names no bundled package: the notices cannot be checked"];
  }
  return [...bundled]
    .filter((row) => !notices.includes(row))
    .map((row) => `THIRD-PARTY-NOTICES.md: no row starts with ${row}`);
}

const CHUNK_IMPORT = /(?:from|import)\s*\(?"\.\/(?<file>[^"]+)"/gu;

function chunksFrom(dist: string, entry: string): Set<string> {
  const reached = new Set([entry]);
  for (const file of reached) {
    const code = readFileSync(join(dist, file), "utf-8");
    for (const [, imported = ""] of code.matchAll(CHUNK_IMPORT)) {
      reached.add(imported);
    }
  }
  return reached;
}

/** Importing bippy installs React's DevTools hook, which a deployed site must never get. */
function liveProblems(installed: string): string[] {
  const dist = join(installed, "dist");
  return [...chunksFrom(dist, "live.js")]
    .filter((file) => readFileSync(join(dist, file), "utf-8").includes("bippy"))
    .map((file) => `retouche-dev/live reaches bippy, in ${file}`);
}

function checkInstalled(app: string): string[] {
  const { name } = manifestSchema.parse(
    JSON.parse(readFileSync(join(PACKAGE, "package.json"), "utf-8"))
  );
  const installed = join(app, "node_modules", name);
  const manifest = manifestSchema.parse(
    JSON.parse(readFileSync(join(installed, "package.json"), "utf-8"))
  );
  const entries = Object.entries(manifest.exports).flatMap(([path, target]) =>
    target === null ? [] : [{ path, ...target }]
  );
  const cli = join(installed, manifest.bin.retouche);
  // The overlay loads its chunks on demand, so no entry's import reaches them.
  const chunks = readdirSync(join(installed, "dist"))
    .filter((file) => MODULE_FILE.test(file))
    .map((file) => join(installed, "dist", file))
    .filter((file) => file !== cli)
    .map((file) => pathToFileURL(file).href);
  const imports = [
    ...entries.map(({ path }) => posix.join(name, path)),
    ...chunks,
  ]
    .map((specifier) => `import ${JSON.stringify(specifier)};`)
    .join("\n");
  const node = (args: string[]) =>
    execFileSync("node", args, { cwd: app, encoding: "utf-8" });
  node(["--input-type=module", "--eval", imports]);
  node([cli, "prompt"]);
  return [
    ...entries
      .filter(({ types }) => !existsSync(join(installed, types)))
      .map(({ path, types }) => `${path}: no types at ${types}`),
    ...liveProblems(installed),
    ...noticeProblems(installed),
  ];
}

if (!existsSync(TARBALL)) {
  throw new Error(`No tarball at ${TARBALL}. Run: bun run pack`);
}
// Outside the workspace, where nothing the package forgot to declare resolves.
const app = mkdtempSync(join(tmpdir(), "retouche-package-"));
try {
  writeFileSync(join(app, "package.json"), '{"private":true}');
  execFileSync(process.execPath, ["add", TARBALL, ...PEERS], {
    cwd: app,
    stdio: "inherit",
  });
  const problems = checkInstalled(app);
  for (const problem of problems) {
    console.error(problem);
  }
  process.exitCode = problems.length === 0 ? 0 : 1;
} finally {
  rmSync(app, { force: true, recursive: true });
}
