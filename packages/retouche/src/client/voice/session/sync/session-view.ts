import type { z } from "zod";

import {
  type VoiceMoment,
  type VoicePassage,
  type VoiceSession,
  type VoiceSessionRequest,
  voiceSessionSchema,
} from "../../../../protocol";

export type SessionChange =
  Exclude<VoiceSessionRequest, { kind: "create" }> extends infer Change
    ? Change extends unknown
      ? Omit<Change, "id">
      : never
    : never;

interface LocalRecord {
  dismissing: ReadonlyMap<string, unknown>;
  moments: readonly VoiceMoment[];
  passages: readonly VoicePassage[];
  restoring: ReadonlySet<string>;
}

export const sessionDraftSchema = voiceSessionSchema.pick({
  language: true,
  origin: true,
  startedAt: true,
});

export type SessionDraft = z.infer<typeof sessionDraftSchema>;

export function newDraft(language: string): SessionDraft {
  return { language, origin: location.origin, startedAt: Date.now() };
}

export function draftSession(draft: SessionDraft): VoiceSession {
  return {
    ...draft,
    analysis: {
      agent: null,
      at: null,
      error: null,
      passageCount: 0,
      runs: [],
    },
    dismissed: [],
    endedAt: null,
    feedback: [],
    folder: "",
    id: "",
    moments: [],
    passages: [],
    revision: 0,
    shots: [],
    undoAsked: [],
  };
}

// The moments these passages link to, each with its screenshot only where that one was saved.
export function linkedMoments(
  passages: readonly VoicePassage[],
  moments: readonly VoiceMoment[],
  saved: VoiceSession | null
): VoiceMoment[] {
  const linked = new Set(passages.flatMap(({ momentIds }) => momentIds));
  const shots = new Set(saved?.shots.map(({ id }) => id));
  return moments
    .filter(({ id }) => linked.has(id))
    .map((moment) =>
      moment.shotId === null || shots.has(moment.shotId)
        ? moment
        : { ...moment, shotId: null }
    );
}

function overlaid<Item extends { id: string }>(
  confirmed: readonly Item[],
  local: readonly Item[]
): Item[] {
  const byId = new Map(confirmed.map((item) => [item.id, item]));
  for (const item of local) {
    byId.set(item.id, item);
  }
  return [...byId.values()];
}

export function mergeSession(
  server: VoiceSession,
  local: LocalRecord
): VoiceSession {
  const isRestoring = ({ id }: { id: string }) => local.restoring.has(id);
  const isDismissing = (item: { id: string }) =>
    local.dismissing.has(item.id) && !isRestoring(item);
  return {
    ...server,
    dismissed: [
      ...server.dismissed.filter((item) => !isRestoring(item)),
      ...server.feedback.filter(isDismissing),
    ],
    feedback: [
      ...server.feedback.filter((item) => !isDismissing(item)),
      ...server.dismissed.filter(isRestoring),
    ],
    moments: overlaid(server.moments, local.moments).toSorted(
      (first, second) => first.atMs - second.atMs
    ),
    passages: overlaid(server.passages, local.passages).toSorted(
      (first, second) => first.startMs - second.startMs
    ),
    shots: server.shots.toSorted((first, second) => first.atMs - second.atMs),
  };
}

// Answers can arrive out of order: a screenshot's upload outlasts the dismissal sent after it.
export function newerSession(
  current: VoiceSession | null,
  incoming: VoiceSession
): VoiceSession {
  return current !== null &&
    current.id === incoming.id &&
    current.revision > incoming.revision
    ? current
    : incoming;
}

export function hasNews(session: VoiceSession | null): boolean {
  return (
    session !== null && session.passages.length > session.analysis.passageCount
  );
}
