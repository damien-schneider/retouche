import { recordedMs } from "../../../clock";
import type { VoiceAgent, VoiceSession } from "../../../protocol";
import { VoiceRecorder } from "../record/voice-recorder";
import type {
  CaptureProblem,
  HaltedPhase,
  PanelActions,
  VoiceActions,
  VoicePreferences,
} from "../voice";
import type { RunFeed } from "./sync/analysis-run";
import { AnalysisRunner } from "./sync/analysis-runner";
import { isFreshBeat, RecordingBeat } from "./sync/recording-beat";
import { type SessionLoad, SessionSync } from "./sync/session-sync";
import { hasNews, type SessionDraft } from "./sync/session-view";
import { ShotUrls } from "./sync/shot-urls";
import {
  readKeptSession,
  type StoredSession,
  storeSession,
} from "./sync/voice-storage";
import { isCapturing, type VoiceState, VoiceStore } from "./voice-store";

export interface VoiceSettings {
  agents: readonly VoiceAgent[];
  components: readonly string[];
  preferences: VoicePreferences;
}

export type ControllerActions = Omit<VoiceActions, keyof PanelActions>;

export class VoiceController {
  readonly recorder: VoiceRecorder;
  readonly actions: ControllerActions;
  readonly #sync: SessionSync;
  readonly #analysis: AnalysisRunner;
  readonly #beat: RecordingBeat;
  readonly #shotUrls = new ShotUrls(() => {
    this.#store.set({ shotUrls: this.#shotUrls.urls });
  });
  readonly #store = new VoiceStore(this.#shotUrls.urls);
  readonly read: () => VoiceState = this.#store.read;
  readonly subscribe = this.#store.subscribe;
  #settings: VoiceSettings;
  #generation = 0;
  #isAutoResume = false;
  #fallback: HaltedPhase = "idle";
  #isRestored = false;
  #isAttached = true;
  #isLeft = false;
  #stopping: Promise<void> | null = null;

  constructor(settings: VoiceSettings) {
    this.#settings = settings;
    this.recorder = this.#createRecorder();
    this.#sync = this.#createSync();
    this.#beat = new RecordingBeat({
      elapsedMs: () => this.recorder.elapsedMs,
      id: () => (this.#isLeft ? null : this.#sync.id),
      isRecording: () => this.read().capture.phase === "recording",
    });
    this.#analysis = new AnalysisRunner({
      agent: () => {
        const { agents, preferences } = this.#settings;
        return agents.find(({ id }) => id === preferences.agent) ?? null;
      },
      analyze: async (agent, onStep) => {
        const { agentSettings, images } = this.#settings.preferences;
        const settings = agentSettings[agent.id] ?? {};
        return await this.#sync.analyze(
          { agent: agent.id, images, settings },
          onStep
        );
      },
      hasNews: () => hasNews(this.#sync.session),
      onState: (analysis) => {
        this.#store.set({ analysis });
      },
    });
    this.actions = this.#createActions();
  }

  get run(): RunFeed {
    return this.#analysis.activity;
  }

  configure(settings: VoiceSettings): void {
    const { language } = settings.preferences;
    this.#settings = settings;
    if (this.read().capture.phase === "recording") {
      this.recorder.setLanguage(language);
    }
  }

  setPreferences(next: Partial<VoicePreferences>): void {
    const before = this.#settings.preferences;
    this.configure({ ...this.#settings, preferences: { ...before, ...next } });
    this.#store.dropFixedProblem(before, next);
  }

  async restore(): Promise<SessionLoad | null> {
    const stored = this.#isRestored ? null : readKeptSession();
    this.#isRestored = true;
    if (!stored) {
      return null;
    }
    const generation = this.#generation;
    const outcome = await this.#sync.load(stored.id);
    const session = this.#sync.session;
    if (generation !== this.#generation) {
      return outcome;
    }
    this.#store.set({ sync: outcome === "failed" ? "unloaded" : "saved" });
    if (outcome === "failed") {
      this.#isRestored = false;
    }
    if (outcome === "missing") {
      storeSession(null);
    }
    if (outcome === "found" && session) {
      this.#reopen(stored, session);
    }
    return outcome;
  }

  #reopen(stored: StoredSession, session: VoiceSession): void {
    this.recorder.begin({
      elapsedMs: Math.max(stored.elapsedMs, recordedMs(session)),
      shotCount: session.shots.length,
    });
    this.#store.set({ capture: { phase: "idle", problem: null }, session });
    if (!stored.isRecording) {
      return;
    }
    if (!isFreshBeat(stored.beatAt)) {
      this.#store.set({ capture: { phase: "idle", problem: "interrupted" } });
      this.#beat.store(false);
      return;
    }
    this.#isAutoResume = true;
    this.#openFrom("idle", null);
  }

  attach(): void {
    this.#isAttached = true;
  }

  dispose(): void {
    const { capture } = this.read();
    this.#generation++;
    this.#isRestored = false;
    this.#isAttached = false;
    if (capture.phase === "recording") {
      this.#beat.store(true);
    }
    this.#beat.stop();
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
    storeSession(null);
    await this.#stopping;
    this.#reset();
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
      onShot: (shot, screen) => {
        this.#shotUrls.add(shot.id, screen.blob);
        this.#sync.addShot(shot, screen.dataUrl);
      },
    });
  }

  #createSync(): SessionSync {
    return new SessionSync({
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
    });
  }

  #createActions(): ControllerActions {
    return {
      analyze: () => {
        this.#analysis.run();
      },
      dismiss: (feedbackId) => {
        void this.#sync.dismiss(feedbackId);
      },
      loadShot: async (shotId) => {
        const { id } = this.#sync;
        return id === null ? null : await this.#shotUrls.load(id, shotId);
      },
      pause: () => {
        this.#pause();
      },
      preview: async (images) => await this.#sync.preview(images),
      restore: (feedbackId) => {
        void this.#sync.restore(feedbackId);
      },
      resume: () => {
        this.#resume();
      },
      retrySync: () => {
        void this.#retrySync();
      },
      start: () => {
        this.#start();
      },
      stop: () => {
        void this.#stop();
      },
      undo: (feedbackId) => {
        void this.#sync.post({ feedbackId, kind: "undo" });
      },
      uploadFigure: async (upload) => await this.#sync.uploadFigure(upload),
    };
  }

  #start(): void {
    if (isCapturing(this.read().capture)) {
      return;
    }
    this.#isRestored = true;
    const { language } = this.#settings.preferences;
    this.#openFrom("idle", {
      language,
      origin: location.origin,
      startedAt: Date.now(),
    });
  }

  #resume(): void {
    const { capture, session } = this.read();
    if (
      capture.phase === "paused" ||
      (capture.phase === "idle" && session !== null)
    ) {
      this.#isAutoResume = false;
      this.#openFrom(capture.phase, null);
    }
  }

  #openFrom(fallback: HaltedPhase, draft: SessionDraft | null): void {
    this.#fallback = fallback;
    const { recordStarts } = this.read();
    this.#store.set({
      capture: { phase: "starting", problem: null },
      recordStarts: this.#isAutoResume ? recordStarts : recordStarts + 1,
    });
    void this.#open(draft);
  }

  async #open(draft: SessionDraft | null): Promise<void> {
    const generation = ++this.#generation;
    if (this.#stopping) {
      await this.#stopping;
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
    if (problem) {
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

  #pause(): void {
    if (this.read().capture.phase === "recording") {
      this.#halt();
      this.#store.set({ capture: { phase: "paused", problem: null } });
    }
  }

  async #stop(): Promise<void> {
    const { capture } = this.read();
    if (capture.phase === "idle") {
      return;
    }
    const endedAt = Date.now();
    this.#generation++;
    this.#halt();
    this.#store.stopCapture(capture.problem);
    if (capture.phase === "starting" && this.#stopping) {
      return;
    }
    const stopping = this.#settle(endedAt);
    this.#stopping = stopping;
    try {
      await stopping;
    } finally {
      this.#stopping = null;
      this.#store.set({ isSettling: false });
    }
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
    const isUnsaid = (this.#sync.session?.passages.length ?? 0) === 0;
    if (isUnsaid) {
      this.#reset();
      this.#store.set({ capture: { phase: "idle", problem }, session: null });
    }
    return isUnsaid;
  }

  #halt(): void {
    this.#beat.stop();
    this.recorder.close();
    this.#beat.store(false);
  }

  #restart(): void {
    this.#reset();
    storeSession(null);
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
