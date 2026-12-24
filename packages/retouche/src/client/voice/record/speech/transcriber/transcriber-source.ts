import type { VoiceTranscript } from "../../../../../voice/transcription-wire";
import type {
  SourceContext,
  SpeechEvents,
  SpeechSource,
} from "../speech-source";
import { ClipCutter, type CutClip } from "./clip-cutter";
import {
  type HeardWords,
  type HearPassage,
  PassageQueue,
} from "./passage-queue";

/** Has a clip turned into text, by whatever server the page can ask. */
export type ClipTranscriber = (
  clip: Blob,
  signal: AbortSignal
) => Promise<VoiceTranscript>;

const TRANSCRIBING = "…";

// The transcriber detects the spoken language itself, so a clip carries none.
async function transcribe(
  clip: CutClip,
  ask: ClipTranscriber,
  signal: AbortSignal
): Promise<HeardWords> {
  const { text, wordOffsetMs = [] } = await ask(await clip.audio, signal);
  return {
    text,
    wordsAt: wordOffsetMs.map((offset) => clip.recordedAt + offset),
  };
}

export class TranscriberSource implements SpeechSource {
  readonly #events: SpeechEvents;
  readonly #cutter: ClipCutter;
  readonly #queue: PassageQueue;
  readonly #ask: ClipTranscriber;
  #aborter = new AbortController();

  constructor(context: SourceContext, ask: ClipTranscriber) {
    this.#events = context.events;
    this.#ask = ask;
    this.#queue = new PassageQueue(context.events);
    this.#cutter = new ClipCutter(context, {
      onClip: (clip) => {
        const { endAt, startAt } = clip;
        const openingId = this.#events.endUtterance();
        const hear = this.#queue.hold({ endAt, openingId, startAt });
        this.#showState();
        void this.#transcribe(clip, hear);
      },
      onLost: () => {
        this.#events.onProblem("mic-missing");
      },
      onSpeech: () => {
        this.#events.onUtterance();
        this.#showState();
      },
    });
  }

  start(): void {
    this.#queue.reset();
    this.#cutter.start();
  }

  stop(): void {
    this.#cutter.stop();
  }

  abort(): void {
    this.#cutter.abort();
    this.#aborter.abort();
    this.#aborter = new AbortController();
    this.#queue.clear();
    this.#showState();
  }

  get isTranscribing(): boolean {
    return this.#queue.isWaiting;
  }

  async settled(): Promise<void> {
    await this.#queue.settled();
  }

  async #transcribe(clip: CutClip, hear: HearPassage): Promise<void> {
    const { signal } = this.#aborter;
    let heard: HeardWords | null = null;
    try {
      heard = await transcribe(clip, this.#ask, signal);
    } catch {
      if (signal.aborted) {
        return;
      }
    }
    hear(heard);
    this.#showState();
  }

  #showState(): void {
    const isBusy = this.#cutter.isSpeaking || this.#queue.isWaiting;
    this.#events.onInterim(isBusy ? TRANSCRIBING : "");
  }
}
