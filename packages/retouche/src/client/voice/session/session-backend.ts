import type {
  VoiceAnalysisPreview,
  VoiceAnalysisRequest,
  VoiceFigureUpload,
  VoiceSession,
  VoiceSessionRequest,
  VoiceShot,
} from "../../../protocol";
import type { VoiceRunStep } from "../../../voice/analysis-wire";

export interface ShotAddress {
  session: string;
  shot: string;
}

export interface ShotUpload {
  image: Blob;
  session: string;
  shot: VoiceShot;
}

/** The reason an analysis failed, in words the panel shows. */
export class AnalysisRefusedError extends Error {
  constructor(message: string, cause: Error) {
    super(message, { cause });
    this.name = "AnalysisRefusedError";
  }
}

/** What agents write about a session, and what the panel sends them. */
export interface FeedbackBackend {
  addFigure: (
    upload: VoiceFigureUpload,
    signal: AbortSignal
  ) => Promise<VoiceSession>;
  analyze: (
    request: VoiceAnalysisRequest,
    onStep: (step: VoiceRunStep) => void
  ) => Promise<VoiceSession>;
  preview: (
    query: { images: number; session: string },
    signal: AbortSignal
  ) => Promise<VoiceAnalysisPreview>;
}

/** Where a recording is kept. Every write answers with the session as it now stands. */
export interface SessionBackend {
  addShot: (upload: ShotUpload, signal: AbortSignal) => Promise<VoiceSession>;
  change: (
    request: VoiceSessionRequest,
    signal: AbortSignal
  ) => Promise<VoiceSession>;
  /** Null where no agent can run. */
  feedback: FeedbackBackend | null;
  /** Null when the session is gone. */
  read: (id: string, signal: AbortSignal) => Promise<VoiceSession | null>;
  readShot: (address: ShotAddress, signal: AbortSignal) => Promise<Blob>;
}
