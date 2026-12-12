import { readdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import { VOICE_ID, type VoiceSession, voiceIdSchema } from "../../../protocol";
import {
  followCardSchema,
  followModeSchema,
} from "../../../voice/follow-cards";
import { readSessionFile } from "../session-store";
import { replacePrivateFile } from "../user-folders";

const FOLLOW_FILE = "follow.json";
const FOLLOWER_FILE = "follower.json";
const MODE_FILE = "follow-mode.json";

const sentCardSchema = z.object({
  detail: z.string(),
  quote: z.string(),
  title: z.string(),
});

export type SentCard = z.infer<typeof sentCardSchema>;

const followedCardSchema = followCardSchema.extend({
  at: z.number(),
  sent: sentCardSchema,
  undoSent: z.boolean(),
});

export type FollowedCard = z.infer<typeof followedCardSchema>;

const followFileSchema = z.object({
  cards: z.record(voiceIdSchema, followedCardSchema),
  closedAt: z.number().nullable(),
  said: z.array(voiceIdSchema).default([]),
});

export type FollowFile = z.infer<typeof followFileSchema>;

const followerSchema = z.object({
  handedAt: z.number().nullable().default(null),
  idleSince: z.number().nullable().default(null),
  isInCall: z.boolean().default(false),
  seenAt: z.number(),
  session: voiceIdSchema.nullable(),
});

export type Follower = z.infer<typeof followerSchema>;

/** A call in flight beats every few seconds, so a silent one means a closed agent. */
export const BEAT_MS = 5000;
const IN_CALL_MS = 3 * BEAT_MS;
/** An agent runs `next` again within seconds of an idle reply. */
const BETWEEN_CALLS_MS = 30_000;
/** Longest an agent is shown working on what it was handed. */
const WORKING_MS = 10 * 60_000;

export function isFollowing(follower: Follower | null, now: number): boolean {
  if (follower === null) {
    return false;
  }
  if (follower.handedAt !== null) {
    return now - follower.handedAt < WORKING_MS;
  }
  const quietFor = follower.isInCall ? IN_CALL_MS : BETWEEN_CALLS_MS;
  return now - follower.seenAt < quietFor;
}

export const EMPTY_FOLLOW: FollowFile = { cards: {}, closedAt: null, said: [] };

async function readJsonFile<T>(
  path: string,
  schema: z.ZodType<T>
): Promise<T | null> {
  try {
    const parsed = schema.safeParse(JSON.parse(await readFile(path, "utf-8")));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function readFollow(
  sessionFolder: string
): Promise<FollowFile | null> {
  return await readJsonFile(join(sessionFolder, FOLLOW_FILE), followFileSchema);
}

export async function writeFollow(
  sessionFolder: string,
  follow: FollowFile
): Promise<void> {
  await replacePrivateFile(
    join(sessionFolder, FOLLOW_FILE),
    JSON.stringify(follow)
  );
}

export async function readFollower(
  projectFolder: string
): Promise<Follower | null> {
  return await readJsonFile(join(projectFolder, FOLLOWER_FILE), followerSchema);
}

export async function writeFollower(
  projectFolder: string,
  follower: Follower
): Promise<void> {
  await replacePrivateFile(
    join(projectFolder, FOLLOWER_FILE),
    JSON.stringify(follower)
  );
}

/** A follower that quit reads as gone at once, not after its quiet window or a handed card's. */
export async function removeFollower(projectFolder: string): Promise<void> {
  await rm(join(projectFolder, FOLLOWER_FILE), { force: true });
}

export async function readFollowMode(projectFolder: string): Promise<boolean> {
  const mode = await readJsonFile(
    join(projectFolder, MODE_FILE),
    followModeSchema
  );
  return mode?.isFast ?? false;
}

export async function writeFollowMode(
  projectFolder: string,
  isFast: boolean
): Promise<void> {
  await replacePrivateFile(
    join(projectFolder, MODE_FILE),
    JSON.stringify({ isFast })
  );
}

async function newestSession(
  projectFolder: string
): Promise<VoiceSession | null> {
  const names = await readdir(projectFolder).catch((): string[] => []);
  const [newest] = names
    .filter((name) => VOICE_ID.test(name))
    .toSorted()
    .toReversed();
  return newest === undefined
    ? null
    : await readSessionFile(join(projectFolder, newest));
}

export async function followedSession(
  projectFolder: string
): Promise<VoiceSession | null> {
  const newest = await newestSession(projectFolder);
  if (newest === null) {
    return null;
  }
  if (newest.endedAt === null) {
    return newest;
  }
  const follow = await readFollow(newest.folder);
  return follow?.closedAt === null ? newest : null;
}

/**
 * Opens the feed of session `id` when it is the newest and ended before anyone
 * followed it, so a follower started on it still gets its cards. An older
 * session never reopens: a follower only takes the newest.
 */
export async function openEndedFeed(
  projectFolder: string,
  id: string
): Promise<void> {
  const newest = await newestSession(projectFolder);
  if (newest?.id !== id || newest.endedAt === null) {
    return;
  }
  if ((await readFollow(newest.folder)) === null) {
    await writeFollow(newest.folder, EMPTY_FOLLOW);
  }
}
