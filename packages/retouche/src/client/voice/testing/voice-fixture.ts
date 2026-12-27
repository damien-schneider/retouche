import { type Mock, vi } from "vitest";

import {
  type ListedAgent,
  VOICE_MAX_IMAGES,
  type VoiceAnalysisPreview,
  type VoiceAnalysisRun,
  type VoiceFeedback,
  type VoiceMoment,
  type VoicePassage,
  type VoiceSession,
  type VoiceStoredShot,
} from "../../../protocol";
import { COMPONENT_NAMING } from "../../picker/element/located-sites";
import type { Edits } from "../edits/use-edits";
import { UNFOLLOWED } from "../follow/use-follow";
import type { RunActivity, RunFeed } from "../session/sync/analysis-run";
import type { Voice, VoiceActions, VoiceFeed, VoiceLive } from "../voice";

const NO_EDITS: Edits = {
  answer: async () => await Promise.resolve(false),
  refusal: null,
  run: { kind: "off" },
  start: () => {},
  steer: () => {},
  stop: () => {},
};

export type FakeActions = {
  [Name in keyof VoiceActions]: Mock<VoiceActions[Name]>;
};

export interface FakeVoice {
  actions: FakeActions;
  live: (next: Partial<VoiceLive>) => void;
  running: (activity: RunActivity | null) => void;
  voice: Voice;
}

function fakeStore<Value>(first: Value) {
  const listeners = new Set<() => void>();
  let current = first;
  return {
    feed: {
      read: () => current,
      subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    },
    set: (next: Value) => {
      current = next;
      for (const listener of listeners) {
        listener();
      }
    },
  };
}

function fakeFeed() {
  const store = fakeStore<VoiceLive>({
    elapsedMs: 0,
    interim: "",
    isInstalling: false,
    isSpeaking: false,
    level: 0,
    pointed: null,
  });
  return {
    feed: store.feed satisfies VoiceFeed,
    live: (next: Partial<VoiceLive>) => {
      store.set({ ...store.feed.read(), ...next });
    },
  };
}

function fakeActions(): FakeActions {
  return {
    analyze: vi.fn<VoiceActions["analyze"]>(),
    cancelModel: vi.fn<VoiceActions["cancelModel"]>().mockResolvedValue(),
    deleteModel: vi.fn<VoiceActions["deleteModel"]>().mockResolvedValue(null),
    dismiss: vi.fn<VoiceActions["dismiss"]>(),
    downloadModel: vi.fn<VoiceActions["downloadModel"]>(),
    forgetKey: vi.fn<VoiceActions["forgetKey"]>().mockResolvedValue(null),
    loadShot: vi.fn<VoiceActions["loadShot"]>().mockResolvedValue(null),
    newSession: vi.fn<VoiceActions["newSession"]>(),
    openSession: vi
      .fn<VoiceActions["openSession"]>()
      .mockResolvedValue("found"),
    pause: vi.fn<VoiceActions["pause"]>(),
    preview: vi.fn<VoiceActions["preview"]>().mockResolvedValue(voicePreview()),
    restore: vi.fn<VoiceActions["restore"]>(),
    resume: vi.fn<VoiceActions["resume"]>(),
    retrySync: vi.fn<VoiceActions["retrySync"]>(),
    saveKey: vi.fn<VoiceActions["saveKey"]>().mockResolvedValue(null),
    setFollowFast: vi.fn<VoiceActions["setFollowFast"]>(),
    setPreferences: vi.fn<VoiceActions["setPreferences"]>(),
    start: vi.fn<VoiceActions["start"]>(),
    stop: vi.fn<VoiceActions["stop"]>(),
    undo: vi.fn<VoiceActions["undo"]>(),
    uploadFigure: vi.fn<VoiceActions["uploadFigure"]>().mockResolvedValue(null),
  };
}

function fakeAgents(): ListedAgent[] {
  return [
    {
      hasSettings: false,
      id: "claude",
      kind: "command",
      name: "Claude Code",
      state: "ready",
    },
    {
      hasSettings: false,
      id: "codex",
      kind: "command",
      name: "Codex",
      state: "ready",
    },
  ];
}

export function fakeVoice(
  overrides: Partial<Omit<Voice, "actions" | "feed">> = {}
): FakeVoice {
  const actions = fakeActions();
  const { feed, live } = fakeFeed();
  const run = fakeStore<RunActivity | null>(null);
  return {
    actions,
    live,
    running: run.set,
    voice: {
      actions,
      agents: fakeAgents(),
      analysis: { kind: "idle" },
      catalog: [],
      canAddKey: false,
      downloads: new Map(),
      edits: NO_EDITS,
      feed,
      follow: null,
      followed: UNFOLLOWED,
      hearings: ["browser"],
      isBlocked: false,
      isChecking: false,
      isOffered: true,
      isSettling: false,
      naming: COMPONENT_NAMING,
      phase: "idle",
      preferences: {
        agent: "claude",
        agentSettings: {},
        hearing: "browser",
        images: VOICE_MAX_IMAGES,
        isLive: false,
        language: "en-US",
        microphone: null,
        transcriber: null,
      },
      problem: null,
      recordStarts: 0,
      routeError: null,
      run: run.feed satisfies RunFeed,
      session: null,
      shotUrls: new Map(),
      transcribers: [],
      ...overrides,
    },
  };
}

export function voiceSession(
  overrides: Partial<VoiceSession> = {}
): VoiceSession {
  return {
    analysis: {
      agent: null,
      at: null,
      error: null,
      passageCount: 0,
      runs: [],
    },
    dismissed: [],
    endedAt: null,
    feedback: [],
    folder: ".retouche/voice/s1",
    id: "s1",
    language: "en-US",
    moments: [],
    origin: "http://localhost:5173",
    passages: [],
    revision: 0,
    shots: [],
    startedAt: Date.UTC(2025, 0, 1, 9),
    undoAsked: [],
    ...overrides,
  };
}

export function voicePassage(
  id: string,
  overrides: Partial<VoicePassage> = {}
): VoicePassage {
  return {
    endMs: 4000,
    id,
    momentIds: [],
    page: "/",
    startMs: 1000,
    text: `Passage ${id}`,
    ...overrides,
  };
}

export function voiceMoment(
  id: string,
  overrides: Partial<VoiceMoment> = {}
): VoiceMoment {
  return {
    atMs: 1500,
    durationMs: 600,
    element: {
      ariaLabel: null,
      callSite: {
        absolutePath: "/repo/src/App.tsx",
        line: 12,
        path: "src/App.tsx",
      },
      component: "SaveButton",
      componentSite: {
        absolutePath: "/repo/src/SaveButton.tsx",
        line: 3,
        path: "src/SaveButton.tsx",
      },
      placeholder: null,
      role: null,
      tag: "button",
      textContent: "Save",
    },
    id,
    kind: "point",
    page: "/",
    rect: { height: 40, width: 120, x: 460, y: 290 },
    shotId: null,
    ...overrides,
  };
}

export function voiceShot(id: string): VoiceStoredShot {
  return {
    atMs: 1400,
    height: 800,
    id,
    page: "/",
    path: `/tmp/retouche/session-1/shots/${id}.jpg`,
    width: 1280,
  };
}

export function voiceFeedback(
  id: string,
  overrides: Partial<VoiceFeedback> = {}
): VoiceFeedback {
  return {
    detail: `Detail ${id}`,
    figure: null,
    id,
    momentId: null,
    passageIds: [],
    quote: `Quote ${id}`,
    title: `Title ${id}`,
    ...overrides,
  };
}

export function voiceRun(
  overrides: Partial<VoiceAnalysisRun> = {}
): VoiceAnalysisRun {
  return {
    agent: { id: "claude", name: "Claude Code" },
    at: Date.UTC(2025, 0, 1, 9, 5),
    images: 0,
    model: null,
    passages: 1,
    usage: null,
    ...overrides,
  };
}

export function voicePreview(
  overrides: Partial<VoiceAnalysisPreview> = {}
): VoiceAnalysisPreview {
  return {
    images: [],
    material: "",
    moments: 0,
    passages: 0,
    system: "",
    textTokens: 0,
    ...overrides,
  };
}
