import type { LiveSession } from "../../../live/live-protocol";
import type { VoicePassage } from "../../../protocol";

/** How long a request waits for the images of what it points at, before it goes on without them. */
export const SHOT_WAIT_MS = 10_000;

/** The shots of `session` that show what was pointed at while `passage` was said. */
export function shotsOf(
  { moments, shots }: LiveSession,
  { momentIds }: VoicePassage
): string[] {
  const pointed = new Set(
    moments
      .filter(({ id }) => momentIds.includes(id))
      .map(({ shotId }) => shotId)
  );
  return shots.map(({ id }) => id).filter((id) => pointed.has(id));
}
