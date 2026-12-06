import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { failure, type RouteOutcome } from "../../json-response";
import type { RouteEnv } from "../../options";
import { NO_FOLDER, readSessionFile } from "../session-store";
import { projectFolder } from "../user-folders";
import { applyReport, type FollowReport, nextDelivery } from "./follow-feed";
import {
  BEAT_MS,
  EMPTY_FOLLOW,
  type Follower,
  followedSession,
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

export interface FollowCall {
  env: RouteEnv;
  now: () => number;
  project: string;
  reply: FollowReply;
  report: FollowReport | null;
  waitMs: number;
  workspace: string;
}

interface Turn {
  deadline: number;
  folder: string;
  heardAt: number;
}

function idleSince(
  follower: Follower | null,
  isRecording: boolean,
  now: number
): number | null {
  if (isRecording) {
    return null;
  }
  const isBack = follower === null || now - follower.seenAt >= REJOIN_MS;
  return isBack ? now : (follower.idleSince ?? now);
}

async function beat(folder: string, now: number): Promise<Follower> {
  const [follower, session] = await Promise.all([
    readFollower(folder),
    followedSession(folder),
  ]);
  const next = {
    handedAt: null,
    idleSince: idleSince(follower, session !== null, now),
    isInCall: true,
    seenAt: now,
    session: follower?.session ?? null,
  };
  await writeFollower(folder, next);
  return next;
}

async function recordReport(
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

interface Look {
  isRecording: boolean;
  text: string | null;
}

async function deliver(call: FollowCall, folder: string): Promise<Look> {
  const session = await followedSession(folder);
  if (session === null) {
    return { isRecording: false, text: null };
  }
  const stored = await readFollow(session.folder);
  const reopened =
    stored === null || (session.endedAt === null && stored.closedAt !== null)
      ? { ...(stored ?? EMPTY_FOLLOW), closedAt: null }
      : stored;
  const now = call.now();
  const isFast = await readFollowMode(folder);
  const delivery = nextDelivery({ follow: reopened, isFast, now, session });
  const follow = delivery?.follow ?? reopened;
  if (follow !== stored) {
    await writeFollow(session.folder, follow);
  }
  if (delivery === null) {
    return { isRecording: true, text: null };
  }
  await writeFollower(folder, {
    handedAt: now,
    idleSince: null,
    isInCall: true,
    seenAt: now,
    session: session.id,
  });
  const shown = await withWorkspaceShots(session, call.workspace);
  const text = eventText(delivery.event, shown, call.reply);
  return { isRecording: true, text };
}

async function waitForEvent(call: FollowCall, turn: Turn): Promise<string> {
  const now = call.now();
  const isDue = now - turn.heardAt >= BEAT_MS;
  if (isDue) {
    await beat(turn.folder, now);
  }
  const look = await deliver(call, turn.folder);
  if (look.text !== null) {
    return look.text;
  }
  if (call.now() >= turn.deadline) {
    return idleText(look.isRecording, call.reply);
  }
  await sleep(POLL_MS);
  return await waitForEvent(call, {
    ...turn,
    heardAt: isDue ? now : turn.heardAt,
  });
}

async function endCall(folder: string, now: number): Promise<void> {
  const follower = await readFollower(folder);
  if (follower !== null) {
    await writeFollower(folder, { ...follower, isInCall: false, seenAt: now });
  }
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
  const now = call.now();
  const { idleSince: idleFrom } = await beat(folder, now);
  const text =
    idleFrom !== null && now - idleFrom >= IDLE_LIMIT_MS
      ? restText(IDLE_LIMIT_MS / 60_000)
      : await waitForEvent(call, {
          deadline: now + call.waitMs,
          folder,
          heardAt: now,
        });
  await endCall(folder, call.now());
  const value = recorded === null ? text : `${recorded.value}\n\n${text}`;
  return { ok: true, value };
}
