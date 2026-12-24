import {
  type LiveReceipt,
  liveSessionSchema,
} from "../../../live/live-protocol";
import type { VoiceSession } from "../../../protocol";
import type { LiveUpload } from "../live";
import {
  type Receiver,
  ReceiverError,
  sendSession,
  sendShot,
} from "./receiver";

/** Where the sender reads recordings: the browser's storage, so that it needs no queue of its own. */
export interface RecordingSource {
  read: (id: string) => Promise<VoiceSession | null>;
  readShot: (address: { session: string; shot: string }) => Promise<Blob>;
}

interface SenderEvents {
  onFailed: (failure: ReceiverError) => void;
  onReceipt: (receipt: LiveReceipt) => void;
  onUpload: (upload: LiveUpload) => void;
}

const FIRST_WAIT_MS = 2000;
const LONGEST_WAIT_MS = 30_000;

/** Keeps one receiver up to date with the recordings it is told about, one request at a time. */
export class LiveSender {
  readonly #aborter = new AbortController();
  readonly #events: SenderEvents;
  readonly #receiver: Receiver;
  readonly #source: RecordingSource;
  readonly #due = new Set<string>();
  #isRunning = false;
  #retryTimer: number | null = null;
  #upload: LiveUpload = "sent";
  #waitMs = FIRST_WAIT_MS;

  constructor(
    receiver: Receiver,
    source: RecordingSource,
    events: SenderEvents
  ) {
    this.#receiver = receiver;
    this.#source = source;
    this.#events = events;
    window.addEventListener(
      "online",
      () => {
        this.#runNow();
      },
      { signal: this.#aborter.signal }
    );
  }

  /** Tells that recording `id` has something new. A failing receiver hears of it at the next attempt. */
  send(id: string): void {
    this.#due.add(id);
    if (this.#retryTimer === null) {
      void this.#run();
    }
  }

  retry(): void {
    if (this.#due.size > 0) {
      this.#show("sending");
      this.#runNow();
    }
  }

  close(): void {
    this.#aborter.abort();
    this.#cancelRetry();
  }

  #runNow(): void {
    this.#cancelRetry();
    void this.#run();
  }

  async #run(): Promise<void> {
    if (this.#isRunning || this.#due.size === 0) {
      return;
    }
    this.#isRunning = true;
    // A failure stays on show until something gets through.
    if (this.#upload === "sent") {
      this.#show("sending");
    }
    // One request at a time, on whatever line the person has.
    const isDelivered = await this.#deliverAll();
    this.#isRunning = false;
    if (this.#aborter.signal.aborted) {
      return;
    }
    if (!isDelivered) {
      this.#show("failed");
      this.#retryLater();
      return;
    }
    this.#waitMs = FIRST_WAIT_MS;
    if (this.#due.size > 0) {
      void this.#run();
      return;
    }
    this.#show("sent");
  }

  // Whatever is recorded meanwhile makes its session due again, so the loop ends once nothing moved.
  async #deliverAll(): Promise<boolean> {
    const failed = new Set<string>();
    for (const id of this.#due) {
      this.#due.delete(id);
      failed.delete(id);
      try {
        await this.#deliver(id);
      } catch (error) {
        failed.add(id);
        // Anything else went wrong in this browser, such as storage that can't be read.
        if (!(error instanceof ReceiverError)) {
          continue;
        }
        if (this.#aborter.signal.aborted) {
          break;
        }
        this.#events.onFailed(error);
        if (error.status === null) {
          break;
        }
      }
    }
    for (const id of failed) {
      this.#due.add(id);
    }
    return failed.size === 0;
  }

  async #deliver(id: string): Promise<void> {
    const { signal } = this.#aborter;
    const session = await this.#source.read(id);
    if (session === null) {
      return;
    }
    const receipt = await sendSession(
      this.#receiver,
      liveSessionSchema.parse(session),
      signal
    );
    if (signal.aborted) {
      return;
    }
    this.#events.onReceipt(receipt);
    await this.#deliverShots(id, receipt.missingShots);
  }

  // A picture the receiver refuses keeps none of the others back. A lost line keeps them all.
  async #deliverShots(
    session: string,
    shots: readonly string[]
  ): Promise<void> {
    let refusal: ReceiverError | null = null;
    for (const shot of shots) {
      try {
        const image = await this.#source.readShot({ session, shot });
        await sendShot(
          this.#receiver,
          { image, session, shot },
          this.#aborter.signal
        );
      } catch (error) {
        if (!(error instanceof ReceiverError) || error.status === null) {
          throw error;
        }
        refusal = error;
      }
    }
    if (refusal !== null) {
      throw refusal;
    }
  }

  #show(upload: LiveUpload): void {
    this.#upload = upload;
    this.#events.onUpload(upload);
  }

  #retryLater(): void {
    this.#retryTimer = window.setTimeout(() => {
      this.#retryTimer = null;
      void this.#run();
    }, this.#waitMs);
    this.#waitMs = Math.min(this.#waitMs * 2, LONGEST_WAIT_MS);
  }

  #cancelRetry(): void {
    if (this.#retryTimer !== null) {
      window.clearTimeout(this.#retryTimer);
      this.#retryTimer = null;
    }
  }
}
