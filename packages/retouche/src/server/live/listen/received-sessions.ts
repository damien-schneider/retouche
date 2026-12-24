import type { LiveSession } from "../../../live/live-protocol";
import type { VoicePassage, VoiceSession } from "../../../protocol";
import { createKeyedQueue } from "../../voice/keyed-queue";
import type { LiveImports, LiveShots } from "../import/live-import";
import { shotsOf } from "../import/passage-shots";

interface Received {
  /** When each request that waits for its images arrived. */
  arrivedAt: Map<string, number>;
  latest: LiveSession;
  /** Shots whose image is here. */
  shots: Set<string>;
  timer: NodeJS.Timeout | null;
  /** Requests already saved. They stay, so an agent never sees one come and go. */
  written: Set<string>;
}

export interface ReceivedOptions {
  imports: LiveImports;
  onError: (reason: string) => void;
  onRequest: (passage: VoicePassage, session: VoiceSession) => void;
  /** The one site listened to, whatever a page says it is. */
  origin: string;
  shotWaitMs: number;
}

// Past the wait, not at it: a timer can fire a moment early, and would find nothing ready.
const TIMER_SLACK_MS = 20;

const NO_SHOTS: LiveShots = new Map();

/** Saves what the page sends, each request once the images it points at are here. */
export class ReceivedSessions {
  readonly #options: ReceivedOptions;
  readonly #received = new Map<string, Received>();
  readonly #serialize = createKeyedQueue();

  constructor(options: ReceivedOptions) {
    this.#options = options;
  }

  async receive(
    session: LiveSession
  ): Promise<{ missingShots: string[]; revision: number }> {
    return await this.#serialize(session.id, async () => {
      const received = await this.#open(session);
      if (session.revision >= received.latest.revision) {
        received.latest = session;
        await this.#save(received, NO_SHOTS);
      }
      const { latest, shots } = received;
      return {
        missingShots: latest.shots
          .map(({ id }) => id)
          .filter((id) => !shots.has(id)),
        revision: latest.revision,
      };
    });
  }

  /** False when no session this listener received lists the shot. */
  async receiveShot(
    { session, shot }: { session: string; shot: string },
    bytes: Uint8Array
  ): Promise<boolean> {
    return await this.#serialize(session, async () => {
      const received = this.#received.get(session);
      if (received?.latest.shots.some(({ id }) => id === shot) !== true) {
        return false;
      }
      received.shots.add(shot);
      await this.#save(received, new Map([[shot, bytes]]));
      return true;
    });
  }

  /** Saves the requests still waiting for an image, without it. */
  async close(): Promise<void> {
    await Promise.all(
      [...this.#received].map(async ([id, received]) => {
        await this.#serialize(id, async () => {
          if (received.timer === null) {
            return;
          }
          received.arrivedAt = new Map(
            received.latest.passages.map((passage) => [passage.id, 0])
          );
          await this.#save(received, NO_SHOTS);
        });
      })
    );
  }

  #keyOf({ id }: LiveSession): string {
    return `listen ${this.#options.origin} ${id}`;
  }

  async #open(session: LiveSession): Promise<Received> {
    const known = this.#received.get(session.id);
    if (known !== undefined) {
      return known;
    }
    // Saved before this listener started: the same requests must not be announced again.
    const saved = await this.#options.imports.find(this.#keyOf(session));
    const received: Received = {
      arrivedAt: new Map(),
      latest: session,
      shots: new Set(saved?.shots.map(({ id }) => id)),
      timer: null,
      written: new Set(saved?.passages.map(({ id }) => id)),
    };
    this.#received.set(session.id, received);
    return received;
  }

  #isReady(received: Received, passage: VoicePassage): boolean {
    const { arrivedAt, latest, shots, written } = received;
    if (
      written.has(passage.id) ||
      shotsOf(latest, passage).every((shot) => shots.has(shot))
    ) {
      return true;
    }
    const since = arrivedAt.get(passage.id) ?? Date.now();
    arrivedAt.set(passage.id, since);
    return Date.now() - since >= this.#options.shotWaitMs;
  }

  async #save(received: Received, shots: LiveShots): Promise<void> {
    const { imports, onRequest, origin } = this.#options;
    const { latest, written } = received;
    const ready = latest.passages.filter((passage) =>
      this.#isReady(received, passage)
    );
    const isWhole = ready.length === latest.passages.length;
    const saved = await imports.save({
      isPart: false,
      key: this.#keyOf(latest),
      live: "follow",
      session: {
        ...latest,
        endedAt: isWhole ? latest.endedAt : null,
        origin,
        passages: ready,
      },
      shots,
    });
    this.#comeBack(received, isWhole);
    for (const passage of ready.filter(({ id }) => !written.has(id))) {
      written.add(passage.id);
      onRequest(passage, saved);
    }
  }

  #comeBack(received: Received, isWhole: boolean): void {
    if (received.timer !== null) {
      clearTimeout(received.timer);
    }
    received.timer = isWhole
      ? null
      : setTimeout(() => {
          void this.#saveLate(received);
        }, this.#options.shotWaitMs + TIMER_SLACK_MS);
  }

  async #saveLate(received: Received): Promise<void> {
    try {
      await this.#serialize(received.latest.id, async () => {
        await this.#save(received, NO_SHOTS);
      });
    } catch (error) {
      this.#options.onError(
        error instanceof Error ? error.message : String(error)
      );
    }
  }
}
