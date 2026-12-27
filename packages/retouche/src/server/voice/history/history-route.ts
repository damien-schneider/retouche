import {
  type VoiceHistory,
  voiceHistoryRequestSchema,
  type VoiceSession,
} from "../../../protocol";
import { sessionSummary } from "../../../voice/session/session-summary";
import { failure, type RouteOutcome } from "../../json-response";
import { readJson } from "../../request-body";
import type { SessionStore } from "../session-store";

const LEFT_AFTER_MS = 60 * 60 * 1000;

function isLeftEmpty(session: VoiceSession, now: number): boolean {
  const { endedAt, feedback, passages, startedAt } = session;
  const isOver = endedAt !== null || now - startedAt > LEFT_AFTER_MS;
  return isOver && passages.length === 0 && feedback.length === 0;
}

async function clearLeft(store: SessionStore, id: string): Promise<void> {
  try {
    await store.remove(id);
  } catch {
    // An empty session that can't be deleted now stays out of the list, and the next listing tries again.
  }
}

export async function getHistory(store: SessionStore): Promise<VoiceHistory> {
  const now = Date.now();
  const sessions = await store.list();
  const kept: VoiceSession[] = [];
  for (const session of sessions) {
    if (isLeftEmpty(session, now)) {
      await clearLeft(store, session.id);
    } else {
      kept.push(session);
    }
  }
  return { sessions: kept.map(sessionSummary) };
}

export async function postHistory(
  store: SessionStore,
  request: Request
): Promise<RouteOutcome<VoiceHistory>> {
  const body = await readJson(request, voiceHistoryRequestSchema);
  if (!body.ok) {
    return body;
  }
  const removed = await store.remove(body.value.delete);
  return removed.ok
    ? { ok: true, value: await getHistory(store) }
    : failure(removed.error, removed.status);
}
