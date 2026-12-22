import type {
  VoiceStream,
  VoiceStreamRequest,
} from "../../../../../voice/transcription-wire";
import { WordClock } from "../word-clock";
import type { HeardWords } from "./passage-queue";

const SEND_EVERY_MS = 250;
const STREAM_LAG_MS = 700;

type StreamOpening = Extract<VoiceStreamRequest, { action: "open" }>;

interface LiveStreamOptions {
  call: (body: VoiceStreamRequest) => Promise<VoiceStream>;
  onLost: () => void;
  onText: () => void;
  opening: StreamOpening;
}

export class LiveStream {
  text = "";
  readonly openedAt = Date.now();
  readonly #call: LiveStreamOptions["call"];
  readonly #onLost: () => void;
  readonly #onText: () => void;
  #stream: string | null = null;
  #last: Promise<boolean>;
  #isSending = false;
  #sentAt = 0;
  readonly #words = new WordClock(STREAM_LAG_MS);

  constructor(options: LiveStreamOptions) {
    this.#call = options.call;
    this.#onLost = options.onLost;
    this.#onText = options.onText;
    this.#last = this.#send(options.opening);
  }

  pump(audio: () => string): void {
    const stream = this.#stream;
    const isDue = Date.now() - this.#sentAt >= SEND_EVERY_MS;
    if (stream !== null && !this.#isSending && isDue) {
      this.#last = this.#send({ action: "append", audio: audio(), stream });
    }
  }

  async end(audio: string): Promise<boolean> {
    await this.#last;
    const stream = this.#stream;
    return (
      stream !== null && (await this.#send({ action: "end", audio, stream }))
    );
  }

  takeWords(): HeardWords {
    return { text: this.text, wordsAt: this.#words.take(this.text) };
  }

  async #send(body: VoiceStreamRequest): Promise<boolean> {
    this.#isSending = true;
    this.#sentAt = Date.now();
    try {
      const heard = await this.#call(body);
      this.#stream = heard.stream;
      this.text = heard.text;
      this.#words.hear(heard.text);
      this.#onText();
      return true;
    } catch {
      this.#stream = null;
      if (body.action !== "end") {
        this.#onLost();
      }
      return false;
    } finally {
      this.#isSending = false;
    }
  }
}
