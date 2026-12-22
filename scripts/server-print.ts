// Run by `bun run dev` after each build. Node caches the Retouche server code
// the site's dev server imported, so restarting Vite inside its process keeps
// the old code. The site runs under `node --watch-path` on the print this
// writes: the print changes, and the process restarts, only when that code does.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const DIST = join(import.meta.dirname, "../packages/retouche/dist");
const SERVER_ENTRIES = ["vite.js", "next.js", "bun.js"];
const LOCAL_IMPORT = /(?:from|import)\s*\(?\s*"\.\/(?<file>[^"]+)"/gu;
const LAST_PRINT = join(
  import.meta.dirname,
  "../node_modules/.cache/retouche-server-print"
);

function importedFiles(name: string): string[] {
  const source = readFileSync(join(DIST, name), "utf-8");
  return [...source.matchAll(LOCAL_IMPORT)].flatMap(
    (match) => match.groups?.file ?? []
  );
}

function serverFiles(): Set<string> {
  const files = new Set<string>();
  const queue = [...SERVER_ENTRIES];
  for (const name of queue) {
    if (!files.has(name)) {
      files.add(name);
      queue.push(...importedFiles(name));
    }
  }
  return files;
}

function serverPrint(): string {
  const hash = createHash("sha256");
  for (const name of [...serverFiles()].toSorted()) {
    hash.update(name).update(readFileSync(join(DIST, name)));
  }
  return hash.digest("hex");
}

function lastPrint(): string | null {
  return existsSync(LAST_PRINT) ? readFileSync(LAST_PRINT, "utf-8") : null;
}

const print = serverPrint();
if (print !== lastPrint()) {
  mkdirSync(dirname(LAST_PRINT), { recursive: true });
  writeFileSync(LAST_PRINT, print);
}
