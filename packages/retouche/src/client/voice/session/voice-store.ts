import type { VoiceSession } from "../../../protocol";
import {
  type Capture,
  type CaptureProblem,
  isFixedBy,
  type VoiceAnalysis,
  type VoicePreferences,
} from "../voice";

export type SyncState = "saved" | "unloaded" | "unsaved";

export interface VoiceState {
  analysis: VoiceAnalysis;
  capture: Capture;
  isSettling: boolean;
  recordStarts: number;
  session: VoiceSession | null;
  shotUrls: ReadonlyMap<string, string>;
  sync: SyncState;
}

export function isCapturing(
  capture: Capture
): capture is Extract<Capture, { problem: null }> {
  return capture.phase === "recording" || capture.phase === "starting";
}

// A resumed recording counts from its first moment: the microphone may take a while to answer.
export function isRecording(capture: Capture, isAutoResume: boolean): boolean {
  return (
    capture.phase === "recording" ||
    (capture.phase === "starting" && isAutoResume)
  );
}

export class VoiceStore {
  readonly #listeners = new Set<() => void>();
  #state: VoiceState = {
    analysis: { kind: "idle" },
    capture: { phase: "idle", problem: null },
    isSettling: false,
    recordStarts: 0,
    session: null,
    shotUrls: new Map(),
    sync: "saved",
  };

  #saving: Promise<void> | null = null;

  readonly read = (): VoiceState => this.#state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  dropFixedProblem(
    before: VoicePreferences,
    next: Partial<VoicePreferences>
  ): void {
    const { capture } = this.#state;
    if (capture.problem !== null && isFixedBy(capture.problem, before, next)) {
      this.set({ capture: { phase: capture.phase, problem: null } });
    }
  }

  startCapture(isAutoResume: boolean): void {
    const { recordStarts } = this.#state;
    this.set({
      capture: { phase: "starting", problem: null },
      recordStarts: isAutoResume ? recordStarts : recordStarts + 1,
    });
  }

  stopCapture(problem: CaptureProblem | null): void {
    this.set({ capture: { phase: "idle", problem }, isSettling: true });
  }

  /** The save of a recording that ended, or null. */
  get saving(): Promise<void> | null {
    return this.#saving;
  }

  /** Settles once `saving` is done, unless a later recording ended since. */
  async settleAfter(saving: Promise<void>): Promise<void> {
    this.#saving = saving;
    try {
      await saving;
    } finally {
      if (this.#saving === saving) {
        this.#saving = null;
        this.set({ isSettling: false });
      }
    }
  }

  set(next: Partial<VoiceState>): void {
    this.#state = { ...this.#state, ...next };
    for (const listener of this.#listeners) {
      listener();
    }
  }
}
