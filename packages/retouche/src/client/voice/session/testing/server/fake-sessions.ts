import type {
  VoiceSession,
  VoiceSessionRequest,
} from "../../../../../protocol";

export function upsert<Item extends { id: string }>(
  items: readonly Item[],
  incoming: readonly Item[]
): Item[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  for (const item of incoming) {
    byId.set(item.id, item);
  }
  return [...byId.values()];
}

export function created(
  request: Extract<VoiceSessionRequest, { kind: "create" }>,
  id: string
): VoiceSession {
  return {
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
    folder: `/tmp/retouche/${id}`,
    id,
    language: request.language,
    moments: [],
    origin: request.origin,
    passages: [],
    revision: 0,
    shots: [],
    startedAt: request.startedAt,
    undoAsked: [],
  };
}

export function changed(
  session: VoiceSession,
  request: Exclude<VoiceSessionRequest, { kind: "create" }>
): VoiceSession {
  if (request.kind === "record") {
    return {
      ...session,
      moments: upsert(session.moments, request.moments),
      passages: upsert(session.passages, request.passages),
    };
  }
  if (request.kind === "undo") {
    return {
      ...session,
      undoAsked: [...session.undoAsked, request.feedbackId],
    };
  }
  if (request.kind === "end") {
    return { ...session, endedAt: request.endedAt };
  }
  const isNamed = ({ id }: { id: string }) => id === request.feedbackId;
  if (request.kind === "restore") {
    return {
      ...session,
      dismissed: session.dismissed.filter((item) => !isNamed(item)),
      feedback: [...session.feedback, ...session.dismissed.filter(isNamed)],
    };
  }
  return {
    ...session,
    dismissed: [...session.dismissed, ...session.feedback.filter(isNamed)],
    feedback: session.feedback.filter((item) => !isNamed(item)),
  };
}
