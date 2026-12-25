import { LIVE_MAX_SHOTS, LIVE_SHOT_TYPE } from "../../../live/live-protocol";
import type {
  VoiceMoment,
  VoiceSession,
  VoiceStoredShot,
} from "../../../protocol";
import { ACCENT } from "../../../theme";
import { isMarkedFor } from "../../../voice/review-items";
import { passageRuns } from "../../../voice/spoken-timeline";
import { markedImage } from "../../voice/feedback/figure/figure-compose";
import { planFigure } from "../../voice/feedback/figure/figure-geometry";
import type { RecordingSource } from "./live-sender";

// Elements share plain screenshots, so a recording too long to mark them all still shows the rest.
const MAX_MARKED = LIVE_MAX_SHOTS / 2;
const MAX_PLAIN = LIVE_MAX_SHOTS - MAX_MARKED;

/** The moments the agent is shown a picture of. */
function saidAbout({ moments, passages }: VoiceSession): Set<string | null> {
  return new Set(
    passages
      .flatMap((passage) => passageRuns(passage, moments))
      .map(({ momentId }) => momentId)
  );
}

/** The session as it leaves the page: one marked picture per element, and none of what nothing was said about. */
function withMarkedShots(session: VoiceSession): VoiceSession {
  const linked = new Set(
    session.passages.flatMap(({ momentIds }) => momentIds)
  );
  const said = saidAbout(session);
  const taken = new Map(session.shots.map((shot) => [shot.id, shot]));
  const sent = new Map<string, VoiceStoredShot>();
  let marked = 0;

  const sentShot = (moment: VoiceMoment): VoiceStoredShot | null => {
    const shot = taken.get(moment.shotId ?? "");
    if (shot === undefined || !linked.has(moment.id)) {
      return null;
    }
    if (said.has(moment.id) && marked < MAX_MARKED) {
      marked += 1;
      return { ...shot, id: moment.id };
    }
    const plain = sent.size - marked;
    return sent.has(shot.id) || plain < MAX_PLAIN ? shot : null;
  };

  const moments = session.moments.map((moment) => {
    const shot = sentShot(moment);
    if (shot !== null) {
      sent.set(shot.id, shot);
    }
    return { ...moment, shotId: shot?.id ?? null };
  });
  return { ...session, moments, shots: [...sent.values()] };
}

/** The recordings of `source`, with an outline and an arrow drawn on what the person pointed at. */
export function markedSource(source: RecordingSource): RecordingSource {
  const markedShot = async (
    { id, shots }: VoiceSession,
    moment: VoiceMoment
  ): Promise<Blob | null> => {
    const shot = shots.find((taken) => taken.id === moment.shotId);
    if (shot === undefined) {
      return null;
    }
    const image = await source.readShot({ session: id, shot: shot.id });
    const marked = await markedImage({
      accent: ACCENT,
      image,
      plan: planFigure({ moment, seed: moment.id, shot }),
      shot,
      type: LIVE_SHOT_TYPE,
    });
    return marked ?? image;
  };

  return {
    read: async (id) => {
      const session = await source.read(id);
      return session === null ? null : withMarkedShots(session);
    },
    readShot: async (address) => {
      const session = await source.read(address.session);
      const moment = session?.moments.find((each) =>
        isMarkedFor({ id: address.shot }, each)
      );
      const marked =
        session && moment ? await markedShot(session, moment) : null;
      return marked ?? (await source.readShot(address));
    },
  };
}
