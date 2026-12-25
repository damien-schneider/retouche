import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { stampSource } from "../../../../stamp/stamp-source";

const STAMP = /data-rt="(?<stamp>[^"]+)"/gu;

export interface TestRepository {
  commit: () => void;
  git: (...args: string[]) => void;
  root: string;
  write: (path: string, code: string) => void;
}

export function createRepository(): TestRepository {
  // Native, because only it turns the short folder names of Windows into the full ones.
  const root = realpathSync.native(
    mkdtempSync(join(tmpdir(), "retouche-stamps-"))
  );
  // Without the variables a commit hook sets: these commands would then write to its repository.
  const outside = Object.entries(process.env).filter(
    ([name]) => !name.startsWith("GIT_")
  );
  const env = {
    ...Object.fromEntries(outside),
    GIT_CONFIG_GLOBAL: "/dev/null",
  };
  function git(...args: string[]): void {
    const identity = ["-c", "user.name=t", "-c", "user.email=t@example.com"];
    execFileSync("git", [...identity, ...args], {
      cwd: root,
      env,
      stdio: "pipe",
    });
  }
  git("init", "--quiet");
  return {
    commit: () => {
      git("add", "--all");
      git("commit", "--quiet", "--message", "change");
    },
    git,
    root,
    write: (path, code) => {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), code);
    },
  };
}

/** What a build of this code would write, in the order of the source. */
export function stampsOf(code: string): string[] {
  const stamped = stampSource(code, "/build/file.tsx")?.code ?? "";
  return [...stamped.matchAll(STAMP)].map((match) => match[1] ?? "");
}

export function stampOf(code: string, index = 0): string {
  const stamp = stampsOf(code)[index];
  if (stamp === undefined) {
    throw new Error(`The code has no stamped element ${index}.`);
  }
  return stamp;
}
