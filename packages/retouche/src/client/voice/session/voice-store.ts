import type { VoiceSession } from "../../../protocol";
import type { RecorderPhase, VoiceAnalysis, VoiceProblem } from "../voice";

export interface VoiceState {
  analysis: VoiceAnalysis;
  phase: RecorderPhase;
  problem: VoiceProblem | null;
  recordStarts: number;
  session: VoiceSession | null;
  shotUrls: ReadonlyMap<string, string>;
}

const SETTLING_PROBLEMS: Partial<Record<VoiceProblem, true>> = {
  "speech-failed": true,
  "speech-network": true,
  "transcript-failed": true,
};

export class VoiceStore {
  readonly #listeners = new Set<() => void>();
  #state: VoiceState;

  constructor(shotUrls: ReadonlyMap<string, string>) {
    this.#state = {
      analysis: { kind: "idle" },
      phase: "idle",
      problem: null,
      recordStarts: 0,
      session: null,
      shotUrls,
    };
  }

  readonly read = (): VoiceState => this.#state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  set(next: Partial<VoiceState>): void {
    this.#state = { ...this.#state, ...next };
    for (const listener of this.#listeners) {
      listener();
    }
  }

  saved(isSaved: boolean): void {
    const { problem } = this.#state;
    const next = isSaved ? null : "save-failed";
    if (problem !== next && (problem === null || problem === "save-failed")) {
      this.set({ problem: next });
    }
  }

  settling(problem: VoiceProblem): void {
    if (SETTLING_PROBLEMS[problem]) {
      this.set({ problem });
    }
  }
}
