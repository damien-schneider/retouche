import type {
  VoiceMoment,
  VoicePassage,
  VoiceSession,
} from "../../../../protocol";

export interface LocalRecord {
  dismissing: ReadonlyMap<string, unknown>;
  moments: readonly VoiceMoment[];
  passages: readonly VoicePassage[];
  restoring: ReadonlySet<string>;
}

export interface SessionDraft {
  language: string;
  origin: string;
  startedAt: number;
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
    shots: [],
    undoAsked: [],
  };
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

export function newerAnalysis(
  current: VoiceSession | null,
  incoming: VoiceSession
): VoiceSession {
  const isStale =
    current !== null &&
    current.id === incoming.id &&
    (current.analysis.at ?? 0) > (incoming.analysis.at ?? 0);
  return isStale
    ? {
        ...incoming,
        analysis: current.analysis,
        dismissed: current.dismissed,
        feedback: current.feedback,
      }
    : incoming;
}

export function hasNews(session: VoiceSession | null): boolean {
  return (
    session !== null && session.passages.length > session.analysis.passageCount
  );
}
