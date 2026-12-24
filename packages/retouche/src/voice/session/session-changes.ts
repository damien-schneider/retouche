import type {
  VoiceMoment,
  VoicePassage,
  VoiceSession,
  VoiceStoredShot,
} from "../../protocol";

interface Identified {
  id: string;
}

function upsert<T extends Identified>(
  items: readonly T[],
  incoming: readonly T[],
  order: (item: T) => number
): T[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  for (const item of incoming) {
    byId.set(item.id, item);
  }
  return [...byId.values()].toSorted((a, b) => order(a) - order(b));
}

export function recordSpeech(
  session: VoiceSession,
  record: { moments: VoiceMoment[]; passages: VoicePassage[] }
): VoiceSession {
  return {
    ...session,
    moments: upsert(session.moments, record.moments, (moment) => moment.atMs),
    passages: upsert(
      session.passages,
      record.passages,
      (passage) => passage.startMs
    ),
  };
}

export function recordShot(
  session: VoiceSession,
  shot: VoiceStoredShot
): VoiceSession {
  return {
    ...session,
    shots: upsert(session.shots, [shot], (item) => item.atMs),
  };
}
