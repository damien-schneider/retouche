import type {
  CatalogAgent,
  FollowSetup,
  ListedAgent,
  ListedTranscriber,
  TranscriberProvider,
  VoiceAgent,
  VoiceAnalysisPreview,
  VoiceFigureUpload,
  VoiceSession,
} from "../../protocol";
import type { RunFeed } from "./session/sync/analysis-run";
import type { SessionLoad } from "./session/sync/session-sync";

export type CaptureProblem =
  | "interrupted"
  | "mic-denied"
  | "mic-missing"
  | "speech-download"
  | "speech-failed"
  | "speech-language"
  | "speech-network"
  | "speech-pack"
  | "speech-silent"
  | "transcript-failed"
  | "unsupported";

const HALTED_PHASES = ["idle", "paused"] as const;

const CAPTURING_PHASES = ["starting", "recording"] as const;

export const RECORDER_PHASES = [...HALTED_PHASES, ...CAPTURING_PHASES] as const;

export type HaltedPhase = (typeof HALTED_PHASES)[number];

export type Capture =
  | { phase: HaltedPhase; problem: CaptureProblem | null }
  | { phase: (typeof CAPTURING_PHASES)[number]; problem: null };

export type RecorderPhase = (typeof RECORDER_PHASES)[number];

export interface PhaseTraits {
  isHearing: boolean;
  isUnderway: boolean;
}

export const PHASE_TRAITS: Record<RecorderPhase, PhaseTraits> = {
  idle: { isHearing: false, isUnderway: false },
  paused: { isHearing: false, isUnderway: true },
  recording: { isHearing: true, isUnderway: true },
  starting: { isHearing: false, isUnderway: true },
};

export const SPEECH_HEARINGS = ["browser", "device"] as const;

export const HEARINGS = [...SPEECH_HEARINGS, "transcriber"] as const;

export type Hearing = (typeof HEARINGS)[number];

export type SpeechHearing = (typeof SPEECH_HEARINGS)[number];

export type VoiceProblem =
  | CaptureProblem
  | "route-missing"
  | "route-outdated"
  | "route-unpaired"
  | "save-failed";

export type ProblemChoice = "hearing" | "language";

export const PROBLEM_CHOICES: Partial<Record<VoiceProblem, ProblemChoice>> = {
  "speech-language": "language",
  "speech-network": "hearing",
  "speech-pack": "language",
  "speech-silent": "hearing",
};

export interface VoiceLive {
  elapsedMs: number;
  interim: string;
  isInstalling: boolean;
  isSpeaking: boolean;
  level: number;
  pointed: Element | null;
}

export interface VoiceFeed {
  read: () => VoiceLive;
  subscribe: (listener: () => void) => () => void;
}

export type VoiceAnalysis =
  | { kind: "idle" }
  | { agent: VoiceAgent; kind: "running" }
  | { agent: VoiceAgent; error: string; kind: "failed" };

export type AgentChoices = Record<string, Record<string, string>>;

export interface VoicePreferences {
  agent: string | null;
  agentSettings: AgentChoices;
  hearing: Hearing;
  images: number;
  isLive: boolean;
  language: string;
  microphone: string | null;
  transcriber: string | null;
}

const CHOICE_PREFERENCES: Record<
  ProblemChoice,
  readonly (keyof VoicePreferences)[]
> = {
  hearing: ["hearing", "transcriber"],
  language: ["language"],
};

export function isFixedBy(
  problem: VoiceProblem,
  before: VoicePreferences,
  next: Partial<VoicePreferences>
): boolean {
  const choice = PROBLEM_CHOICES[problem];
  return (
    choice !== undefined &&
    CHOICE_PREFERENCES[choice].some(
      (key) => key in next && next[key] !== before[key]
    )
  );
}

export interface VoiceActions {
  analyze: () => void;
  dismiss: (feedbackId: string) => void;
  forgetKey: (provider: TranscriberProvider) => Promise<string | null>;
  loadShot: (shotId: string) => Promise<string | null>;
  newSession: () => void;
  openSession: (id: string) => Promise<SessionLoad>;
  pause: () => void;
  preview: (images: number) => Promise<VoiceAnalysisPreview>;
  resume: () => void;
  retrySync: () => void;
  saveKey: (
    provider: TranscriberProvider,
    key: string
  ) => Promise<string | null>;
  setPreferences: (next: Partial<VoicePreferences>) => void;
  start: () => void;
  stop: () => void;
  undo: (feedbackId: string) => void;
  uploadFigure: (
    upload: Omit<VoiceFigureUpload, "session">
  ) => Promise<string | null>;
}

export interface VoiceListeningOffer {
  canAddKey: boolean;
  hearings: readonly SpeechHearing[];
  transcribers: readonly ListedTranscriber[];
}

export interface Voice extends VoiceListeningOffer {
  actions: VoiceActions;
  agents: ListedAgent[] | null;
  analysis: VoiceAnalysis;
  catalog: CatalogAgent[];
  feed: VoiceFeed;
  isOffered: boolean;
  follow: FollowSetup | null;
  phase: RecorderPhase;
  preferences: VoicePreferences;
  problem: VoiceProblem | null;
  recordStarts: number;
  run: RunFeed;
  session: VoiceSession | null;
  shotUrls: ReadonlyMap<string, string>;
}
