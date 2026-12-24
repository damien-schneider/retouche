import type { LiveMoment, LiveSession } from "../../../live/live-protocol";
import type {
  VoiceMoment,
  VoiceSession,
  VoiceStoredShot,
} from "../../../protocol";
import {
  recordShot,
  recordSpeech,
} from "../../../voice/session/session-changes";
import { openFeed } from "../../voice/follow/follow-files";
import { findShot, shotPath } from "../../voice/image-files";
import { SessionFiles } from "../../voice/session-store";
import { writePrivateFile } from "../../voice/user-folders";
import type { ResolvedElement, StampResolver } from "../resolve/stamp-resolver";
import { lookedUpStamps } from "./looked-up-stamps";
import { shownMoment, shownSession } from "./shown-words";

export type LiveShots = ReadonlyMap<string, Uint8Array>;

export interface LiveArrival {
  /** Adds to what is saved and never changes it. Without it, the session takes the place of what is saved. */
  isPart: boolean;
  /**
   * The channel and the sender's id. The channel is in it so a file can't pass
   * for a session that already goes to an agent.
   */
  key: string;
  live: NonNullable<VoiceSession["live"]>;
  session: LiveSession;
  /** Checked JPEG bytes of the shots that came along. */
  shots: LiveShots;
}

/** Turns what a production page recorded into voice sessions of the project at `folder`. */
export class LiveImports {
  readonly #files: SessionFiles;
  readonly #resolver: StampResolver;

  constructor(folder: string, resolver: StampResolver) {
    this.#files = new SessionFiles(() => folder);
    this.#resolver = resolver;
  }

  async find(key: string): Promise<VoiceSession | null> {
    return await this.#files.readLive(key);
  }

  /** `moments` as they are, or will be, saved under `key`. */
  async located(
    key: string,
    moments: readonly LiveMoment[]
  ): Promise<VoiceMoment[]> {
    const stored = await this.#files.readLive(key);
    const kept = new Map(stored?.moments.map((moment) => [moment.id, moment]));
    const placed = await this.#placed(moments.map(shownMoment));
    return placed.map((moment) => kept.get(moment.id) ?? moment);
  }

  async save(received: LiveArrival): Promise<VoiceSession> {
    const arrival = { ...received, session: shownSession(received.session) };
    const { key, live, session } = arrival;
    const { language, origin, startedAt } = session;
    const saved = await this.#files.saveLive(
      { key, language, origin, startedAt },
      async (stored) => {
        await writeShots(stored.folder, arrival);
        // Before the session itself: a session in "follow" always has its feed.
        if (live === "follow") {
          await openFeed(stored.folder);
        }
        return await this.#arrived(stored, arrival);
      }
    );
    if (!saved.ok) {
      throw new Error(saved.error);
    }
    return saved.value;
  }

  async handOver({ folder, id }: VoiceSession): Promise<void> {
    await openFeed(folder);
    const updated = await this.#files.update(id, (session) => ({
      ok: true,
      value: { ...session, live: "follow" },
    }));
    if (!updated.ok) {
      throw new Error(updated.error);
    }
  }

  async #arrived(
    stored: VoiceSession,
    { isPart, live, session }: LiveArrival
  ): Promise<VoiceSession> {
    const { endedAt, language, origin, passages } = session;
    const moments = await this.#placed(session.moments);
    const shots = await receivedShots(stored.folder, session);
    const blank: VoiceSession = {
      ...stored,
      moments: [],
      passages: [],
      shots: [],
    };
    const kept = isPart ? stored : blank;
    // Recorded last, what is kept wins over what arrives under the same id.
    const spoken = recordSpeech(
      recordSpeech(blank, { moments, passages }),
      kept
    );
    let next: VoiceSession = { ...spoken, endedAt, language, live, origin };
    for (const shot of [...shots, ...kept.shots]) {
      next = recordShot(next, shot);
    }
    return next;
  }

  // Never from the page: it could name any file.
  async #placed(moments: readonly LiveMoment[]): Promise<VoiceMoment[]> {
    const places = new Map<string, ResolvedElement>();
    const placed: VoiceMoment[] = [];
    const lookedUp = lookedUpStamps(moments);
    for (const [index, moment] of moments.entries()) {
      const stamps = lookedUp[index] ?? [];
      const known = stamps.join(" ");
      const place = places.get(known) ?? (await this.#resolver.resolve(stamps));
      places.set(known, place);
      const { around, callSite, component } = place;
      placed.push({
        ...moment,
        element: {
          ...moment.element,
          around,
          callSite,
          component,
          componentSite: null,
        },
      });
    }
    return placed;
  }
}

async function writeShots(
  folder: string,
  { session, shots }: LiveArrival
): Promise<void> {
  for (const { id } of session.shots) {
    const bytes = shots.get(id);
    if (bytes !== undefined) {
      await writePrivateFile(shotPath(folder, id, "jpeg"), bytes);
    }
  }
}

/** The shots whose image is here: an agent is never sent to a file that is not. */
async function receivedShots(
  folder: string,
  { shots }: LiveSession
): Promise<VoiceStoredShot[]> {
  const found = await Promise.all(
    shots.map(async (shot) => {
      const image = await findShot(folder, shot.id);
      return image === null ? null : { ...shot, path: image.path };
    })
  );
  return found.filter((shot) => shot !== null);
}
