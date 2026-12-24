import type { LiveCode } from "../../live/live-protocol";
import type { ListedTranscriber, VoiceSession } from "../../protocol";
import type { CaptureProblem, RecorderPhase, VoiceFeed } from "../voice/voice";

export interface LiveSummary {
  id: string;
  isRecording: boolean;
  /** The first words said, or null when nothing was heard. */
  label: string | null;
  page: string | null;
  passages: number;
  recordedMs: number;
  startedAt: number;
}

/** The `route-*` problems of a dev recording have no route to come from here. */
export type LiveProblem = CaptureProblem | "save-failed";

export type LiveListener =
  | { kind: "off"; problem: LiveListenerProblem | null }
  | { kind: "connecting" }
  | { hasAgent: boolean; kind: "connected" };

export type LiveListenerProblem =
  /** Nothing answers on the port, or the browser or the page's policy refused the request. */
  | "unreachable"
  | "wrong-code"
  /** It was connected, and `retouche listen` stopped or was started again. */
  | "gone";

/** What the app's own route has of the open session. Null without `sendTo`. */
export type LiveUpload = "failed" | "sending" | "sent";

export interface LiveActions {
  connect: (code: string) => Promise<void>;
  disconnect: () => void;
  download: (id: string) => Promise<void>;
  /** Shot id to an object URL. */
  loadShot: (shotId: string) => Promise<string | null>;
  pause: () => void;
  /** The source of the element, then of the nearest one around it written in another file. */
  readCode: (element: Element, signal: AbortSignal) => Promise<LiveCode>;
  remove: (id: string) => Promise<void>;
  resume: () => void;
  retry: () => void;
  setLanguage: (language: string) => void;
  start: () => void;
  stop: () => void;
  /** Adds a typed request about an element, and returns the id of its passage. Only between recordings. */
  write: (element: Element, text: string) => string;
}

export interface Live {
  actions: LiveActions;
  feed: VoiceFeed;
  /** `problem` is sure to fail a start until it is fixed outside the recorder. */
  isBlocked: boolean;
  isSettling: boolean;
  /** The one recognition listens for. Null where the app's route transcribes, which hears any language. */
  language: string | null;
  listener: LiveListener;
  phase: RecorderPhase;
  problem: LiveProblem | null;
  /** The open session, or null before the first recording of this page. */
  session: VoiceSession | null;
  /** Saved in this browser, newest first. Null while they are being read, which `retry` starts again. */
  sessions: LiveSummary[] | "unreadable" | null;
  upload: LiveUpload | null;
}

export interface LiveOptions {
  sendTo: string | null;
  /** What the route at `sendTo` turns speech into text with. */
  transcribers: readonly ListedTranscriber[];
}
