import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import type { RouteOutcome } from "../../json-response";
import type { RouteEnv } from "../../options";
import { isAlive } from "../../voice/user-folders";
import { recordedIn, type ScreenRecording } from "./recorded";

const missingFile = z.object({ code: z.literal("ENOENT") });

// Never XDG_DATA_HOME: an app opened from the Finder does not see what a shell sets.
export function recordingsFolder(env: RouteEnv): string {
  return join(
    env.HOME ?? "",
    "Library",
    "Application Support",
    "retouche",
    "screen"
  );
}

async function orWhenMissing<Value>(
  read: Promise<Value>,
  value: Value
): Promise<Value> {
  try {
    return await read;
  } catch (error) {
    if (missingFile.safeParse(error).success) {
      return value;
    }
    throw error;
  }
}

/** Oldest first. */
export async function recordingIds(folder: string): Promise<string[]> {
  const names = await orWhenMissing(readdir(folder), []);
  return names.filter((name) => !name.startsWith(".")).toSorted();
}

/** Null until the app has written its first line. */
export async function readRecording(
  recordings: string,
  id: string
): Promise<RouteOutcome<ScreenRecording | null>> {
  const folder = join(recordings, id);
  const text = readFile(join(folder, "events.jsonl"), "utf-8");
  return recordedIn(await orWhenMissing(text, ""), { folder, id, isAlive });
}
