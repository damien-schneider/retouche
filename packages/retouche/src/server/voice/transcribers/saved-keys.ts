import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import {
  TRANSCRIBER_PROVIDERS,
  type TranscriberProvider,
} from "../../../protocol";
import { failure, type RouteOutcome } from "../../json-response";
import type { RouteEnv } from "../../options";
import { createKeyedQueue } from "../keyed-queue";
import { replacePrivateFile, userConfigFolder } from "../user-folders";

const KEYS_FILE = "keys.json";

const serializeKeys = createKeyedQueue();

export type SavedKeys = Partial<Record<TranscriberProvider, string>>;

const keySchema = z.string().min(1);
const entriesSchema = z.record(z.string(), z.json());
const notFoundSchema = z.object({ code: z.literal("ENOENT") });

interface KeyChange {
  key: string | null;
  provider: TranscriberProvider;
}

/** Every entry of the file, known or not; null when it is there but can't be read. */
async function savedEntries(
  file: string
): Promise<z.infer<typeof entriesSchema> | null> {
  try {
    return entriesSchema.parse(JSON.parse(await readFile(file, "utf-8")));
  } catch (error) {
    return notFoundSchema.safeParse(error).success ? {} : null;
  }
}

export async function readSavedKeys(env: RouteEnv): Promise<SavedKeys> {
  const folder = userConfigFolder(env);
  const entries =
    folder === null ? null : await savedEntries(join(folder, KEYS_FILE));
  const keys: SavedKeys = {};
  for (const provider of TRANSCRIBER_PROVIDERS) {
    const key = keySchema.safeParse(entries?.[provider]);
    if (key.success) {
      keys[provider] = key.data;
    }
  }
  return keys;
}

export async function writeSavedKey(
  env: RouteEnv,
  change: KeyChange
): Promise<RouteOutcome<null>> {
  const folder = userConfigFolder(env);
  if (folder === null) {
    return failure("Retouche found no home folder to save the key in.", 500);
  }
  const file = join(folder, KEYS_FILE);
  return await serializeKeys(file, async () => {
    const entries = await savedEntries(file);
    if (entries === null) {
      return failure(
        `Retouche couldn’t read ${file}: fix or delete it, then save the key again.`,
        500
      );
    }
    Reflect.deleteProperty(entries, change.provider);
    const next =
      change.key === null
        ? entries
        : { ...entries, [change.provider]: change.key };
    try {
      await replacePrivateFile(file, `${JSON.stringify(next, null, 2)}\n`);
      return { ok: true, value: null };
    } catch {
      return failure(`Retouche couldn’t save the key in ${folder}.`, 500);
    }
  });
}
