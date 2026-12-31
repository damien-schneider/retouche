import { setTimeout as sleep } from "node:timers/promises";

import type { RouteOutcome } from "../json-response";
import type { ScreenRecording } from "./recording/recorded";
import { readRecording, recordingIds } from "./recording/recording-files";
import { recordingStory } from "./recording/recording-story";
import type { Look, Mark } from "./seen/seen";

const POLL_MS = 250;
const LIVE_HISTORY_MS = 2 * 60_000;
/** What someone says goes on after a pause: an agent woken at each one gets half a request. */
const PAUSE_MS = 2000;
/** How long the end of a sentence under way is worth waiting for. */
const SENTENCE_MS = 5000;

export interface LookRequest {
  /** Nothing read yet: the end of a live recording, or the whole of a finished one. */
  after: Mark | null;
  folder: string;
  now: () => number;
  waitMs: number;
}

function firstRecentLine(
  { events, isLive, startedAt }: ScreenRecording,
  now: number
) {
  if (!isLive) {
    return 0;
  }
  const sinceMs = now - startedAt - LIVE_HISTORY_MS;
  const line = events.findIndex(
    (event) =>
      (event.type === "said" && event.endMs >= sinceMs) ||
      ((event.type === "pointed" || event.type === "selected") &&
        event.atMs >= sinceMs)
  );
  return line === -1 ? events.length : line;
}

function firstNewLine(
  recording: ScreenRecording,
  request: LookRequest
): number {
  if (request.after === null) {
    return firstRecentLine(recording, request.now());
  }
  return request.after.recording === recording.id ? request.after.line : 0;
}

function hasUnread({ from, story }: Look): boolean {
  return [...story.sentences, ...story.moments, ...story.selections].some(
    ({ line }) => line >= from
  );
}

/** The first of `ids` with something new, or else the last one there is. */
async function firstUnread(
  ids: string[],
  request: LookRequest
): Promise<RouteOutcome<Look | null>> {
  const [id, ...later] = ids;
  if (id === undefined) {
    return { ok: true, value: null };
  }
  const read = await readRecording(request.folder, id);
  if (!read.ok) {
    return read;
  }
  const recording = read.value;
  if (recording === null) {
    return await firstUnread(later, request);
  }
  const seen = {
    from: firstNewLine(recording, request),
    isFirst: request.after === null,
    recording,
    story: recordingStory(recording),
  };
  if (hasUnread(seen)) {
    return { ok: true, value: seen };
  }
  const next = await firstUnread(later, request);
  return next.ok && next.value === null ? { ok: true, value: seen } : next;
}

async function lookOnce(
  request: LookRequest
): Promise<RouteOutcome<Look | null>> {
  const { after, folder } = request;
  const ids = await recordingIds(folder);
  return await firstUnread(
    after === null ? ids.slice(-1) : ids.filter((id) => id >= after.recording),
    request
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
