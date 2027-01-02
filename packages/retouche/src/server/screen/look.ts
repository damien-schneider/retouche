import { setTimeout as sleep } from "node:timers/promises";

import { failure, type RouteOutcome } from "../json-response";
import type { ScreenRecording } from "./recording/recorded";
import { readRecording, recordingIds } from "./recording/recording-files";
import { recordingStory } from "./recording/recording-story";
import type { Mark } from "./seen/mark";
import type { Look } from "./seen/seen";

const POLL_MS = 250;
/** What someone says goes on after a pause: an agent woken at each one gets half a request. */
const PAUSE_MS = 2000;
/** How long the end of a sentence under way is worth waiting for. */
const SENTENCE_MS = 5000;

export interface LookRequest {
  /** Nothing read yet: the last conversation, from its start. */
  after: Mark | null;
  /** The one to read instead of the last, by the id of its first recording. */
  conversation: string | null;
  folder: string;
  now: () => number;
  waitMs: number;
}

const nothingJoined = { ok: true, value: null } as const;

/** What an agent goes through, recording after recording. */
interface Reading {
  after: Mark | null;
  folder: string;
  /** The last recording of the conversation it came into late, until it gets there. */
  joined: ScreenRecording | null;
}

/** The recording an agent at `recording` still has to get to, past what was recorded about something else. */
function catchingUpWith(
  recording: ScreenRecording,
  { joined }: Reading
): ScreenRecording | null {
  return joined !== null && recording.id < joined.id ? joined : null;
}

function hasUnread({ from, story }: Look): boolean {
  return [...story.sentences, ...story.moments, ...story.selections].some(
    ({ line }) => line >= from
  );
}

/** The first of `ids` with something new, or else the last one there is. */
async function firstUnread(
  ids: string[],
  reading: Reading
): Promise<RouteOutcome<Look | null>> {
  const [id, ...later] = ids;
  if (id === undefined) {
    return { ok: true, value: null };
  }
  const read = await readRecording(reading.folder, id);
  if (!read.ok) {
    return read;
  }
  const recording = read.value;
  if (recording === null) {
    return await firstUnread(later, reading);
  }
  const ahead = catchingUpWith(recording, reading);
  const isAboutSomethingElse =
    ahead !== null && ahead.conversationId !== recording.conversationId;
  if (isAboutSomethingElse) {
    return await firstUnread(later, reading);
  }
  const { after } = reading;
  const seen = {
    from: after?.recording === id ? after.line : 0,
    joinedAt: ahead?.id ?? null,
    recording,
    story: recordingStory(recording),
  };
  if (hasUnread(seen)) {
    return { ok: true, value: seen };
  }
  const next = await firstUnread(later, reading);
  return next.ok && next.value === null ? { ok: true, value: seen } : next;
}

async function lastRecordingOf(
  conversation: string,
  folder: string,
  ids: string[]
): Promise<RouteOutcome<ScreenRecording>> {
  const id = ids.at(-1);
  if (id === undefined) {
    return failure(
      `No recording of the conversation ${conversation} is left. Each one is deleted after a week.`,
      404
    );
  }
  const read = await readRecording(folder, id);
  if (!read.ok) {
    return read;
  }
  return read.value?.conversationId === conversation
    ? { ok: true, value: read.value }
    : await lastRecordingOf(conversation, folder, ids.slice(0, -1));
}

async function joinedRecording(
  { after, conversation, folder }: LookRequest,
  ids: string[]
): Promise<RouteOutcome<ScreenRecording | null>> {
  if (conversation !== null) {
    return await lastRecordingOf(conversation, folder, ids);
  }
  const joinedAt = (after === null ? ids.at(-1) : after.joinedAt) ?? null;
  return joinedAt === null
    ? nothingJoined
    : await readRecording(folder, joinedAt);
}

async function lookOnce(
  request: LookRequest
): Promise<RouteOutcome<Look | null>> {
  const { after, conversation, folder } = request;
  const ids = await recordingIds(folder);
  const joined = await joinedRecording(request, ids);
  if (!joined.ok) {
    return joined;
  }
  const first = after?.recording ?? joined.value?.conversationId;
  // Nothing said in the one asked for never leads to what was said since about something else.
  const last = conversation === null ? undefined : joined.value?.id;
  return await firstUnread(
    first === undefined
      ? []
      : ids.filter((id) => id >= first && (last === undefined || id <= last)),
    { after, folder, joined: joined.value }
  );
}

function isWorthReturning(
  seen: Look | null,
  request: LookRequest,
  elapsedMs: number
): boolean {
  const isLate = elapsedMs >= request.waitMs;
  if (seen === null) {
    return isLate;
  }
  const { recording, story } = seen;
  if (!recording.isLive) {
    return isLate || hasUnread(seen);
  }
  if (story.isSpeaking) {
    return elapsedMs >= request.waitMs + SENTENCE_MS;
  }
  const last = story.sentences.at(-1);
  const hasPaused =
    last !== undefined &&
    last.line >= seen.from &&
    request.now() - recording.startedAt - last.said.endMs >= PAUSE_MS;
  return isLate || hasPaused;
}

/** What is new on screen, as soon as there is something said to the end, or after the wait. Null without any recording. */
export async function look(
  request: LookRequest,
  startedAt = request.now()
): Promise<RouteOutcome<Look | null>> {
  const seen = await lookOnce(request);
  if (
    !seen.ok ||
    isWorthReturning(seen.value, request, request.now() - startedAt)
  ) {
    return seen;
  }
  await sleep(POLL_MS);
  return await look(request, startedAt);
}
