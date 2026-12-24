import {
  type SessionSlot,
  type StoredSession,
  storeSession,
  type UnsentRecord,
} from "./voice-storage";

interface BeatHost {
  elapsedMs: () => number;
  id: () => string | null;
  isRecording: () => boolean;
  slot: SessionSlot;
  unsent: () => UnsentRecord | null;
}

const BEAT_MS = 2000;
const FRESH_BEAT_MS = 20_000;

export function isResumable(
  stored: Pick<StoredSession, "beatAt" | "isHandedOver">
): boolean {
  return stored.isHandedOver && Date.now() - stored.beatAt < FRESH_BEAT_MS;
}

export class RecordingBeat {
  readonly #host: BeatHost;
  #timer = 0;

  constructor(host: BeatHost) {
    this.#host = host;
  }

  attach(): void {
    window.addEventListener("pagehide", this.#pageHidden);
  }

  detach(): void {
    window.removeEventListener("pagehide", this.#pageHidden);
    this.#handOver(null);
    this.stop();
  }

  start(): void {
    this.store(true);
    window.clearInterval(this.#timer);
    this.#timer = window.setInterval(() => {
      this.store(true);
    }, BEAT_MS);
  }

  stop(): void {
    window.clearInterval(this.#timer);
  }

  store(isRecording: boolean): void {
    this.#write({ isHandedOver: false, isRecording, unsent: null });
  }

  // The page or the overlay is going away: whatever loads next in this tab takes over from here.
  #handOver(unsent: UnsentRecord | null): void {
    const isRecording = this.#host.isRecording();
    if (isRecording || unsent !== null) {
      this.#write({ isHandedOver: true, isRecording, unsent });
    }
  }

  #write(beat: {
    isHandedOver: boolean;
    isRecording: boolean;
    unsent: UnsentRecord | null;
  }): void {
    const id = this.#host.id();
    if (id !== null || beat.unsent !== null) {
      storeSession(
        {
          ...beat,
          beatAt: Date.now(),
          elapsedMs: this.#host.elapsedMs(),
          id,
        },
        this.#host.slot
      );
    }
  }

  readonly #pageHidden = (): void => {
    this.#handOver(this.#host.unsent());
  };
}
