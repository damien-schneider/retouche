import { createHash, randomBytes } from "node:crypto";
import { chmod, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { z } from "zod";

import type { RouteEnv } from "../options";

const OWN_FOLDER = "retouche";
const NON_WORD = /[^\w-]+/g;

const PLATFORM_DATA: Partial<Record<NodeJS.Platform, string>> = {
  darwin: join("Library", "Application Support"),
};

function isSet(value: string | undefined): value is string {
  return value !== undefined && value !== "";
}

// The XDG spec: a relative path is invalid and ignored. Followed, it would keep
// sessions and keys inside whichever repo the dev server runs in.
function xdgFolder(value: string | undefined): string | undefined {
  return isSet(value) && isAbsolute(value) ? value : undefined;
}

function ownFolder(bases: (string | undefined)[]): string | null {
  const base = bases.find(isSet);
  return base === undefined ? null : join(base, OWN_FOLDER);
}

export function userConfigFolder(env: RouteEnv): string | null {
  const home = isSet(env.HOME) ? join(env.HOME, ".config") : undefined;
  return ownFolder([xdgFolder(env.XDG_CONFIG_HOME), env.APPDATA, home]);
}

export function userDataFolder(env: RouteEnv): string | null {
  const data = PLATFORM_DATA[process.platform] ?? join(".local", "share");
  const home = isSet(env.HOME) ? join(env.HOME, data) : undefined;
  return ownFolder([xdgFolder(env.XDG_DATA_HOME), env.LOCALAPPDATA, home]);
}

export function projectId(root: string): string {
  const name = basename(root).replaceAll(NON_WORD, "-").slice(0, 48);
  const hash = createHash("sha256").update(root).digest("hex").slice(0, 8);
  return `${name === "" ? "project" : name}-${hash}`;
}

export function projectFolder(env: RouteEnv, project: string): string | null {
  const folder = userDataFolder(env);
  return folder === null ? null : join(folder, project);
}

export async function writePrivateFile(
  path: string,
  data: string | Uint8Array
): Promise<void> {
  await mkdir(dirname(path), { mode: 0o700, recursive: true });
  await writeFile(path, data, { mode: 0o600 });
  await chmod(path, 0o600);
}

const HELD_OPEN = z.object({ code: z.enum(["EACCES", "EBUSY", "EPERM"]) });
const RENAME_TRIES = 10;
const RENAME_RETRY_MS = 20;

// Windows refuses to replace a file another process reads at that moment, and
// the dev server, the harness and an agent's CLI all poll these files.
async function replaceFile(
  draft: string,
  path: string,
  triesLeft = process.platform === "win32" ? RENAME_TRIES : 0
): Promise<void> {
  try {
    await rename(draft, path);
  } catch (error) {
    if (triesLeft === 0 || !HELD_OPEN.safeParse(error).success) {
      throw error;
    }
    await sleep(RENAME_RETRY_MS);
    await replaceFile(draft, path, triesLeft - 1);
  }
}

export async function replacePrivateFile(
  path: string,
  data: string | Uint8Array
): Promise<void> {
  const draft = `${path}.${randomBytes(4).toString("hex")}.tmp`;
  try {
    await writePrivateFile(draft, data);
    await replaceFile(draft, path);
  } catch (error) {
    await rm(draft, { force: true });
    throw error;
  }
}

/** Whether the process `pid` still runs, for files that name the process holding them. */
export function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}
