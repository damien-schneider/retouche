import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import type { VoiceSession } from "../../../protocol";
import { failure, type RouteOutcome } from "../../json-response";
import type { RouteEnv } from "../../options";
import { NO_FOLDER, readSessionFile, sessionChangedAt } from "../session-store";
import { projectFolder } from "../user-folders";
import {
  applyReport,
  type FollowEvent,
  type FollowReport,
  nextDelivery,
} from "./follow-feed";
import {
  BEAT_MS,
  EMPTY_FOLLOW,
  type Follower,
  followedSessions,
  readFollow,
  readFollower,
  readFollowMode,
  writeFollow,
  writeFollower,
} from "./follow-files";
import { withWorkspaceShots } from "./follow-shots";
import { eventText, type FollowReply, idleText, restText } from "./follow-text";

const POLL_MS = 1000;
const REJOIN_MS = 5 * 60_000;
export const IDLE_LIMIT_MS = 30 * 60_000;

interface FollowCall {
  env: RouteEnv;
  now: () => number;
  project: string;
  reply: FollowReply;
  report: FollowReport | null;
  /** Ends the wait early, as an MCP client that cancels its call does. */
  stop?: AbortSignal | undefined;
  waitMs: number;
  workspace: string;
}

/** One wait for the next event of the followed session, shared by `next`, `mcp` and `apply`. */
interface EventWait {
  deadline: number;
  folder: string;
  heardAt: number;
  now: () => number;
  /** Ends the wait early, as Stop in edit mode does: nothing is handed out after it. */
  stop?: AbortSignal | undefined;
  workspace: string;
}

/** `session` is the one the event came from, with its shots copied into the workspace. */
type Waited =
  | { event: FollowEvent; kind: "event"; session: VoiceSession }
  | { isRecording: boolean; kind: "idle" };

// A tab closed mid-recording leaves its session open for good, so a session
// counts as recording only while something still writes it.
function idleSince(
  follower: Follower | null,
  changedAt: number | null,
  now: number
): number | null {
  if (changedAt !== null && now - changedAt < IDLE_LIMIT_MS) {
    return null;
  }
  const isBack = follower === null || now - follower.seenAt >= REJOIN_MS;
  return isBack ? now : (follower.idleSince ?? changedAt ?? now);
}

export async function beat(folder: string, now: number): Promise<Follower> {
  const [follower, [session]] = await Promise.all([
    readFollower(folder),
    followedSessions(folder),
  ]);
  const changedAt =
    session === undefined ? null : await sessionChangedAt(session.folder);
  const next = {
    handedAt: null,
    idleSince: idleSince(follower, changedAt, now),
    isInCall: true,
    seenAt: now,
    session: follower?.session ?? null,
  };
  await writeFollower(folder, next);
  return next;
}

export function isRested(follower: Follower, now: number): boolean {
  return (
    follower.idleSince !== null && now - follower.idleSince >= IDLE_LIMIT_MS
  );
}

export async function recordReport(
  folder: string,
  report: FollowReport,
  now: number
): Promise<RouteOutcome<string>> {
  const follower = await readFollower(folder);
  const followed = follower?.session ?? null;
  const session =
    followed === null ? null : await readSessionFile(join(folder, followed));
  if (session === null) {
    return failure(
      `No feedback ${report.id} was handed out in this project.`,
      404
    );
  }
  const follow = (await readFollow(session.folder)) ?? EMPTY_FOLLOW;
  const outcome = applyReport({ follow, now, session }, report);
  if (!outcome.ok) {
    return outcome;
  }
  await writeFollow(session.folder, outcome.value);
  return { ok: true, value: `Recorded ${report.id} as ${report.outcome}.` };
}

/** Hands out what `session` has next, or null when it has nothing new. */
async function deliverFrom(
  session: VoiceSession,
  wait: EventWait
): Promise<Waited | null> {
  const { folder } = wait;
  const stored = await readFollow(session.folder);
  const reopened =
    stored === null || (session.endedAt === null && stored.closedAt !== null)
      ? { ...(stored ?? EMPTY_FOLLOW), closedAt: null }
      : stored;
  const now = wait.now();
  // Recorded in production, a session has no agent writing its cards: its words are all there is.
  const isFast = session.live === "follow" || (await readFollowMode(folder));
  const delivery = nextDelivery({ follow: reopened, isFast, now, session });
  const follow = delivery?.follow ?? reopened;
  if (follow !== stored) {
    await writeFollow(session.folder, follow);
  }
  if (delivery === null) {
    return null;
  }
  await writeFollower(folder, {
    handedAt: now,
    idleSince: null,
    isInCall: true,
    seenAt: now,
    session: session.id,
  });
  const shown = await withWorkspaceShots(session, wait.workspace);
  return { event: delivery.event, kind: "event", session: shown };
}

async function deliver(wait: EventWait): Promise<Waited> {
  const sessions = await followedSessions(wait.folder);
  for (const session of sessions) {
    const delivered = await deliverFrom(session, wait);
    if (delivered !== null) {
      return delivered;
    }
  }
  return { isRecording: sessions.length > 0, kind: "idle" };
}

export async function waitForEvent(wait: EventWait): Promise<Waited> {
  if (wait.stop?.aborted === true) {
    return { isRecording: false, kind: "idle" };
  }
  const now = wait.now();
  const isDue = now - wait.heardAt >= BEAT_MS;
  if (isDue) {
    await beat(wait.folder, now);
  }
  const look = await deliver(wait);
  if (look.kind === "event" || wait.now() >= wait.deadline) {
    return look;
  }
  await sleep(POLL_MS);
  return await waitForEvent({ ...wait, heardAt: isDue ? now : wait.heardAt });
}

async function endCall(folder: string, now: number): Promise<void> {
  const follower = await readFollower(folder);
  if (follower !== null) {
    await writeFollower(folder, { ...follower, isInCall: false, seenAt: now });
  }
}

async function nextText(call: FollowCall, folder: string): Promise<string> {
  const now = call.now();
  const follower = await beat(folder, now);
  if (isRested(follower, now)) {
    return restText(IDLE_LIMIT_MS / 60_000);
  }
  const waited = await waitForEvent({
    deadline: now + call.waitMs,
    folder,
    heardAt: now,
    now: call.now,
    stop: call.stop,
    workspace: call.workspace,
  });
  return waited.kind === "event"
    ? eventText(waited.event, waited.session, call.reply)
    : idleText(waited.isRecording, call.reply);
}

export async function followNext(
  call: FollowCall
): Promise<RouteOutcome<string>> {
  const folder = projectFolder(call.env, call.project);
  if (folder === null) {
    return failure(NO_FOLDER, 500);
  }
  const recorded =
    call.report === null
      ? null
      : await recordReport(folder, call.report, call.now());
  if (recorded?.ok === false) {
    return recorded;
  }
  const text = await nextText(call, folder);
  await endCall(folder, call.now());
  const value = recorded === null ? text : `${recorded.value}\n\n${text}`;
  return { ok: true, value };
}
