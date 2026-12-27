import type {
  AgentChoices,
  CatalogAgent,
  FollowSetup,
  ListedAgent,
  ListedTranscriber,
  LocalModel,
  TranscriberProvider,
  VoiceAgent,
  VoiceAnalysisPreview,
  VoiceFigureUpload,
  VoiceSession,
} from "../../protocol";
import type { VoiceFollow } from "../../voice/follow-cards";
import type { ElementNaming } from "../picker/element/element-naming";
import type { Edits } from "./edits/use-edits";
import type { RunFeed } from "./session/sync/analysis-run";
import type { SessionLoad } from "./session/sync/session-sync";

export type CaptureProblem =
  | "audio-failed"
  | "interrupted"
  | "mic-denied"
  | "mic-busy"
  | "mic-insecure"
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

interface PhaseTraits {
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

// Browser and on-device speech need the spoken language up front; transcribers take none.
export function needsLanguage(hearing: Hearing): boolean {
  return hearing !== "transcriber";
}

export type VoiceProblem =
  | CaptureProblem
  | "route-missing"
  | "route-outdated"
  | "route-refused"
  | "route-unpaired"
  | "save-failed";

export type ProblemChoice = "hearing" | "language";

export const PROBLEM_CHOICES: Partial<Record<VoiceProblem, ProblemChoice>> = {
  "audio-failed": "hearing",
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

/** What every recorder does, on localhost and on a deployed site. */
export interface RecorderActions {
  loadShot: (shotId: string) => Promise<string | null>;
  newSession: () => void;
  openSession: (id: string) => Promise<SessionLoad>;
  pause: () => void;
  resume: () => void;
  start: () => void;
  stop: () => void;
}

export interface Recorder {
  actions: RecorderActions;
  feed: VoiceFeed;
  // `problem` is sure to fail a start or resume until it is fixed outside the recorder.
  isBlocked: boolean;
  isSettling: boolean;
  naming: ElementNaming;
  phase: RecorderPhase;
  problem: VoiceProblem | null;
  recordStarts: number;
  session: VoiceSession | null;
  shotUrls: ReadonlyMap<string, string>;
}

/** Whether something went wrong that the person may not have seen. A blocker is said where recording starts. */
export function hasNewProblem({
  isBlocked,
  problem,
}: Pick<Recorder, "isBlocked" | "problem">): boolean {
  return problem === "save-failed" || (problem !== null && !isBlocked);
}

export type VoiceAnalysis =
  | { kind: "idle" }
  | { agent: VoiceAgent; kind: "running" }
  | { agent: VoiceAgent; error: string; kind: "failed" };

export interface VoicePreferences {
  agent: string | null;
  agentSettings: Record<string, AgentChoices>;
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

export type ModelDownload =
  | { kind: "downloading"; received: number; total: number }
  | { error: string; kind: "failed" };

export interface ListeningActions {
  cancelModel: (model: LocalModel) => Promise<void>;
  deleteModel: (model: LocalModel) => Promise<string | null>;
  downloadModel: (model: LocalModel) => void;
  forgetKey: (provider: TranscriberProvider) => Promise<string | null>;
  saveKey: (
    provider: TranscriberProvider,
    key: string
  ) => Promise<string | null>;
}

export interface PanelActions
  extends
    ListeningActions,
    Pick<RecorderActions, "newSession" | "openSession"> {
  setFollowFast: (isFast: boolean) => void;
  setPreferences: (next: Partial<VoicePreferences>) => void;
}

export interface VoiceActions extends PanelActions, RecorderActions {
  analyze: () => void;
  dismiss: (feedbackId: string) => void;
  preview: (images: number) => Promise<VoiceAnalysisPreview>;
  restore: (feedbackId: string) => void;
  retrySync: () => void;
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

export type FollowView = VoiceFollow;

export interface Voice extends Recorder, VoiceListeningOffer {
  actions: VoiceActions;
  agents: ListedAgent[] | null;
  analysis: VoiceAnalysis;
  catalog: CatalogAgent[];
  downloads: ReadonlyMap<LocalModel, ModelDownload>;
  edits: Edits;
  // The dev route has not answered yet, so the agents and transcribers on offer are unknown.
  isChecking: boolean;
  isOffered: boolean;
  follow: FollowSetup | null;
  followed: FollowView;
  preferences: VoicePreferences;
  routeError: string | null;
  run: RunFeed;
}
