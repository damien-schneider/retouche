import type { Dirent } from "node:fs";
import { readdir, readFile, rm, rmdir } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";

import { z } from "zod";

import { replacePrivateFile } from "../../voice/user-folders";

/**
 * Where the route keeps what it receives. Keys are 1 to 5 segments of
 * `A-Z a-z 0-9 _ - .` joined by `/`, each at most 80 characters long, none of
 * them `.` or `..`, and case matters:
 *
 *   <owner>/<session>/session.json
 *   <owner>/<session>/shots/<shot>.jpg
 *   <owner>/<session>/at/<startedAt>-<revision>
 *
 * A request makes at most one `list`.
 */
export interface LiveStore {
  /** Succeeds when nothing is there. */
  delete: (key: string) => Promise<void>;
  get: (key: string) => Promise<Uint8Array | null>;
  /** Every key that starts with `prefix`, which is empty or ends in `/`. */
  list: (prefix: string) => Promise<string[]>;
  /** Replaces what is there. */
  put: (key: string, bytes: Uint8Array) => Promise<void>;
}

const MISSING = z.object({ code: z.literal("ENOENT") });
const NOT_REMOVABLE = z.object({
  code: z.enum(["EBUSY", "EEXIST", "ENOENT", "ENOTEMPTY", "EPERM"]),
});

async function entriesUnder(folder: string): Promise<Dirent[]> {
  try {
    return await readdir(folder, { recursive: true, withFileTypes: true });
  } catch (error) {
    if (MISSING.safeParse(error).success) {
      return [];
    }
    throw error;
  }
}

async function removeIfEmpty(folder: string): Promise<void> {
  try {
    await rmdir(folder);
  } catch (error) {
    if (!NOT_REMOVABLE.safeParse(error).success) {
      throw error;
    }
  }
}

/** Keeps sessions as files under `path`, for an app that runs on its own server. */
export function folderStore(path: string): LiveStore {
  return {
    delete: async (key) => {
      const file = join(path, key);
      await rm(file, { force: true });
      await removeIfEmpty(dirname(file));
    },
    get: async (key) => {
      try {
        return await readFile(join(path, key));
      } catch (error) {
        if (MISSING.safeParse(error).success) {
          return null;
        }
        throw error;
      }
    },
    list: async (prefix) => {
      const entries = await entriesUnder(join(path, prefix));
      return entries
        .filter((entry) => entry.isFile())
        .map((entry) =>
          relative(path, join(entry.parentPath, entry.name))
            .split(sep)
            .join("/")
        );
    },
    put: async (key, bytes) => {
      await replacePrivateFile(join(path, key), bytes);
    },
  };
}
