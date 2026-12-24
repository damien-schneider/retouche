import { recordedMs } from "../../../clock";
import { VoiceRecorder } from "../record/voice-recorder";
import type { CaptureProblem, HaltedPhase, VoicePreferences } from "../voice";
import { type ControllerActions, sessionActions } from "./session-actions";
import { ShotUrls } from "./shot-urls";
import type { RunFeed } from "./sync/analysis-run";
import { AnalysisRunner } from "./sync/analysis-runner";
import { isResumable, RecordingBeat } from "./sync/recording-beat";
import { type SessionLoad, SessionSync } from "./sync/session-sync";
import { hasNews, newDraft, type SessionDraft } from "./sync/session-view";
import {
  readKeptSession,
  type StoredSession,
  storeSession,
} from "./sync/voice-storage";
import type { VoiceHost, VoiceSettings } from "./voice-host";
import {
  isCapturing,
  isRecording,
  type VoiceState,
  VoiceStore,
} from "./voice-store";

export class VoiceController {
  readonly recorder: VoiceRecorder;
  readonly actions: ControllerActions;
  readonly #sync: SessionSync;
  readonly #analysis: AnalysisRunner;
  readonly #beat: RecordingBeat;
  readonly #host: VoiceHost;
  readonly #shotUrls: ShotUrls;
  readonly #store = new VoiceStore();
  readonly read: () => VoiceState = this.#store.read;
  readonly subscribe = this.#store.subscribe;
  #settings: VoiceSettings;
  #generation = 0;
  #isAutoResume = false;
  #fallback: HaltedPhase = "idle";
  #isRestored = false;
  #isAttached = true;
  #isLeft = false;

  constructor(settings: VoiceSettings, host: VoiceHost) {
    this.#settings = settings;
    this.#host = host;
    this.#shotUrls = new ShotUrls(host.backend, () => {
      this.#store.set({ shotUrls: this.#shotUrls.urls });
    });
    this.recorder = this.#createRecorder();
    this.#sync = this.#createSync();
    this.#beat = new RecordingBeat({
      elapsedMs: () => this.recorder.elapsedMs,
      id: () => (this.#isLeft ? null : this.#sync.id),
      isRecording: () => isRecording(this.read().capture, this.#isAutoResume),
      slot: host.slot,
      unsent: () => {
        this.recorder.flush();
        return this.#isLeft ? null : this.#sync.unsent;
      },
    });
    this.#analysis = new AnalysisRunner({
      analyze: async (ask, onStep) => await this.#sync.analyze(ask, onStep),
      hasNews: () => hasNews(this.#sync.session),
      onState: (analysis) => {
        this.#store.set({ analysis });
      },
      settings: () => this.#settings,
    });
    this.actions = this.#createActions();
  }

  get run(): RunFeed {
    return this.#analysis.activity;
  }

  configure(settings: VoiceSettings): void {
    this.#settings = settings;
    if (this.read().capture.phase === "recording") {
      this.recorder.setLanguage(settings.preferences.language);
    }
  }

  setPreferences(next: Partial<VoicePreferences>): void {
    const before = this.#settings.preferences;
    this.configure({ ...this.#settings, preferences: { ...before, ...next } });
    this.#store.dropFixedProblem(before, next);
  }

  /** Adds a typed request about `element` to the open session, or to a new one. Only between recordings. */
  write(element: Element, text: string): string {
    if (this.read().session === null) {
      this.#generation++;
      this.#isRestored = true;
      this.#restart();
      this.#sync.begin(newDraft(this.#settings.preferences.language));
    }
    const id = this.#sync.addNote({ ...this.recorder.note(element), text });
    this.#beat.store(false);
    void this.#store.settleAfter(this.#settle(Date.now()));
    return id;
  }

  async restore(): Promise<void> {
    const stored = this.#isRestored ? null : readKeptSession(this.#host.slot);
    this.#isRestored = true;
    if (!stored) {
      return;
    }
    const generation = this.#generation;
    const outcome = await this.show(stored);
    if (generation === this.#generation && outcome === "failed") {
      this.#isRestored = false;
    } else if (generation === this.#generation && outcome === "missing") {
      storeSession(null, this.#host.slot);
    }
  }

  async show(stored: StoredSession): Promise<SessionLoad> {
    this.#isRestored = true;
    const generation = this.#generation;
    const outcome =
      stored.id === null ? "found" : await this.#sync.load(stored.id);
    if (generation === this.#generation) {
      this.#store.set({ sync: outcome === "failed" ? "unloaded" : "saved" });
      if (outcome === "found") {
        this.#reopen(stored);
      }
    }
    return outcome;
  }

  #reopen({ unsent, ...stored }: StoredSession): void {
    const saved = this.#sync.session;
    this.recorder.begin({
      elapsedMs: Math.max(stored.elapsedMs, saved ? recordedMs(saved) : 0),
      shotCount: saved?.shots.length ?? 0,
    });
    if (unsent) {
      this.#sync.adopt(unsent);
    }
    const isCut = stored.isRecording && !isResumable(stored);
    this.#store.set({
      capture: { phase: "idle", problem: isCut ? "interrupted" : null },
      session: this.#sync.session,
    });
    if (unsent || isCut) {
      this.#beat.store(false);
    }
    if (stored.isRecording && !isCut) {
      this.#isAutoResume = true;
      this.#openFrom("idle", null);
    }
    if (unsent) {
      void (unsent.end ? this.#retrySync() : this.#sync.retry());
    }
  }

  attach(): void {
    this.#isAttached = true;
    this.#beat.attach();
  }

  dispose(): void {
    const { capture } = this.read();
    this.#beat.detach();
    this.#generation++;
    this.#isRestored = false;
    this.#isAttached = false;
    this.recorder.close();
    this.#analysis.forget();
    this.#shotUrls.clear();
    if (isCapturing(capture) && !this.#endUnsaid(null)) {
      this.#store.set({ capture: { phase: "idle", problem: null } });
    }
  }

  async leave(): Promise<void> {
    this.#generation++;
    this.#isRestored = true;
    this.#isLeft = true;
    storeSession(null, this.#host.slot);
    await this.#store.saving;
    this.#reset();
  }

  /** Closes the open session for good, once nothing of it is still being saved. */
  async drop(): Promise<void> {
    this.#generation++;
    await this.#store.saving;
    this.#restart();
    this.#store.set({ capture: { phase: "idle", problem: null } });
  }

  #createRecorder(): VoiceRecorder {
    return new VoiceRecorder({
      components: () => this.#settings.components,
      onChange: () => {
        this.#store.set({ session: this.#sync.session });
      },
      onPassage: (passage) => {
        this.#isAutoResume = false;
        this.#fallback = "paused";
        this.#sync.addPassage(passage);
      },
      onProblem: (problem) => {
        this.#fail(problem);
      },
      onShot: (shot, image) => {
        this.#shotUrls.add(shot.id, image);
        this.#sync.addShot(shot, image);
      },
      page: this.#host.page,
      transcribe: this.#host.transcribe,
    });
  }

  #createSync(): SessionSync {
    return new SessionSync({
      backend: this.#host.backend,
      moments: () => this.recorder.moments,
      onChange: () => {
        this.#store.set({ session: this.#sync.session });
      },
      onCreated: () => {
        this.#beat.store(this.read().capture.phase === "recording");
      },
      onRecorded: () => {
        const { isLive } = this.#settings.preferences;
        const isUnderway = this.read().capture.phase !== "idle";
        if (isLive && isUnderway && this.#isAttached) {
          this.#analysis.schedule();
        }
      },
      onSaved: (isSaved) => {
        this.#store.set({ sync: isSaved ? "saved" : "unsaved" });
      },
      page: this.#host.page.address,
    });
  }

  #createActions(): ControllerActions {
    return {
      ...sessionActions(this.#sync, this.#shotUrls, this.#analysis),
      pause: this.#pause,
      resume: this.#resume,
      retrySync: () => {
        void this.#retrySync();
      },
      start: this.#start,
      stop: () => {
        void this.#stop();
      },
    };
  }

  readonly #start = (): void => {
    if (isCapturing(this.read().capture)) {
      return;
    }
    this.#isRestored = true;
    this.#openFrom("idle", newDraft(this.#settings.preferences.language));
  };

  readonly #resume = (): void => {
    const { capture, session } = this.read();
    if (
      capture.phase === "paused" ||
      (capture.phase === "idle" && session !== null)
    ) {
      this.#isAutoResume = false;
      this.#openFrom(capture.phase, null);
    }
  };

  #openFrom(fallback: HaltedPhase, draft: SessionDraft | null): void {
    this.#fallback = fallback;
    this.#store.startCapture(this.#isAutoResume);
    void this.#open(draft);
  }

  async #open(draft: SessionDraft | null): Promise<void> {
    const generation = ++this.#generation;
    if (this.#store.saving) {
      await this.#store.saving;
    }
    if (generation !== this.#generation) {
      return;
    }
    if (draft) {
      this.#restart();
    }
    const problem = await this.recorder.open(this.#settings.preferences);
    if (
      generation !== this.#generation ||
      this.read().capture.phase !== "starting"
    ) {
      return;
    }
    if (problem !== null) {
      this.#fail(problem);
      return;
    }
    if (draft) {
      this.#sync.begin(draft);
    } else {
      this.#sync.resumed();
    }
    this.#fallback = this.#isAutoResume ? "idle" : "paused";
    this.#store.set({
      capture: { phase: "recording", problem: null },
      session: this.#sync.session,
    });
    this.#beat.start();
  }

  readonly #pause = (): void => {
    if (this.read().capture.phase === "recording") {
      this.#halt();
      this.#store.set({ capture: { phase: "paused", problem: null } });
    }
  };

  async #stop(): Promise<void> {
    const { capture } = this.read();
    if (capture.phase === "idle") {
      return;
    }
    const endedAt = Date.now();
    this.#generation++;
    this.#halt();
    this.#store.stopCapture(capture.problem);
    if (capture.phase === "starting" && this.#store.saving) {
      return;
    }
    await this.#store.settleAfter(this.#settle(endedAt));
  }

  async #settle(endedAt: number): Promise<void> {
    await this.recorder.settled();
    await this.#sync.finish(endedAt);
    this.#analyzeNews();
  }

  async #retrySync(): Promise<void> {
    if (this.read().sync === "unloaded") {
      await this.restore();
      return;
    }
    const generation = this.#generation;
    await this.#sync.retry();
    if (
      generation === this.#generation &&
      this.read().capture.phase === "idle"
    ) {
      this.#analyzeNews();
    }
  }

  #analyzeNews(): void {
    if (hasNews(this.#sync.session) && this.read().sync === "saved") {
      this.#analysis.run();
    }
  }

  #fail(problem: CaptureProblem): void {
    const { capture } = this.read();
    if (!isCapturing(capture)) {
      this.#store.set({ capture: { phase: capture.phase, problem } });
      return;
    }
    this.#generation++;
    this.#halt();
    const cause = this.#isAutoResume ? "interrupted" : problem;
    if (!this.#endUnsaid(cause)) {
      this.#store.set({ capture: { phase: this.#fallback, problem: cause } });
      this.#isAutoResume = false;
    }
  }

  #endUnsaid(problem: CaptureProblem | null): boolean {
    if ((this.#sync.session?.passages.length ?? 0) > 0) {
      return false;
    }
    if (this.recorder.isTranscribing) {
      void this.#endUnsaidOnceHeard();
      return false;
    }
    this.#reset();
    this.#store.set({ capture: { phase: "idle", problem }, session: null });
    return true;
  }

  async #endUnsaidOnceHeard(): Promise<void> {
    const generation = this.#generation;
    await this.recorder.settled();
    if (generation === this.#generation) {
      this.#endUnsaid(this.read().capture.problem);
    }
  }

  #halt(): void {
    this.#beat.stop();
    this.recorder.close();
    this.#beat.store(false);
  }

  #restart(): void {
    this.#reset();
    storeSession(null, this.#host.slot);
    this.recorder.begin({ elapsedMs: 0, shotCount: 0 });
    this.#store.set({
      session: null,
      shotUrls: this.#shotUrls.urls,
      sync: "saved",
    });
  }

  #reset(): void {
    this.#beat.stop();
    this.recorder.abort();
    this.#analysis.forget();
    this.#sync.reset();
    this.#shotUrls.clear();
    this.#isAutoResume = false;
  }
}
