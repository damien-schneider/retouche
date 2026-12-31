import type { SeenSentence } from "../../../../../packages/retouche/src/server/screen/seen/seen";
import { spokenWords } from "../../../../../packages/retouche/src/voice/spoken-timeline";

/** The transcriber says when a word starts, never when it ends. Past this, the voice paused. */
const LONGEST_WORD_MS = 1000;
/** It often starts the last word where it ends the sentence. */
const SHORTEST_WORD_MS = 200;

/** From one time of a recording to another. */
export interface Span {
  fromMs: number;
  toMs: number;
}

export interface TimedWord extends Span {
  text: string;
}

/** Words said about the same element, or about none. */
export interface TimedRun {
  momentId: string | null;
  words: TimedWord[];
}

export function timedRuns({ endMs, runs, wordMs }: SeenSentence): TimedRun[] {
  let said = 0;
  return runs.map(({ momentId, text }) => {
    const words = spokenWords(text).map((word) => {
      const fromMs = wordMs[said] ?? endMs;
      said += 1;
      return { fromMs, text: word, toMs: wordEnd(fromMs, wordMs, endMs) };
    });
    return { momentId, words };
  });
}

function wordEnd(fromMs: number, wordMs: number[], endMs: number): number {
  const nextMs = wordMs.find((ms) => ms > fromMs);
  return Math.min(
    fromMs + LONGEST_WORD_MS,
    nextMs ?? Math.max(endMs, fromMs + SHORTEST_WORD_MS)
  );
}
