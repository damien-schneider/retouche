import {
  ENDPOINTS,
  type VoiceAnalysisRequest,
  type VoiceSession,
  voiceAnalysisPreviewSchema,
  voiceSessionSchema,
} from "../../../protocol";
import {
  type VoiceRunStep,
  voiceAnalysisLineSchema,
} from "../../../voice/analysis-wire";
import {
  callDevRoute,
  DevRouteError,
  fetchDevRouteBlob,
  streamDevRoute,
} from "../../route/dev-route";
import { blobDataUrl } from "../record/screens/blob-data-url";
import {
  AnalysisRefusedError,
  type FeedbackBackend,
  type SessionBackend,
} from "./session-backend";

async function streamAnalysis(
  body: VoiceAnalysisRequest,
  onStep: (step: VoiceRunStep) => void
): Promise<VoiceSession> {
  const done: VoiceSession[] = [];
  await streamDevRoute({
    body,
    endpoint: ENDPOINTS.voiceAnalysis,
    onLine: (line) => {
      if (line.kind === "failed") {
        throw new DevRouteError(line.error, line.status);
      }
      if (line.kind === "step") {
        onStep(line.step);
        return;
      }
      done.push(line.session);
    },
    schema: voiceAnalysisLineSchema,
  });
  const [session] = done;
  if (session === undefined) {
    throw new DevRouteError(
      "The dev server stopped before the feedback was written.",
      502
    );
  }
  return session;
}

async function analysis(
  body: VoiceAnalysisRequest,
  onStep: (step: VoiceRunStep) => void
): Promise<VoiceSession> {
  try {
    return await streamAnalysis(body, onStep);
  } catch (error) {
    throw error instanceof DevRouteError
      ? new AnalysisRefusedError(error.message, error)
      : error;
  }
}

const DEV_FEEDBACK: FeedbackBackend = {
  addFigure: async (upload, signal) =>
    await callDevRoute({
      body: upload,
      endpoint: ENDPOINTS.voiceFigure,
      schema: voiceSessionSchema,
      signal,
    }),
  analyze: analysis,
  preview: async ({ images, session }, signal) =>
    await callDevRoute({
      endpoint: ENDPOINTS.voiceAnalysis,
      schema: voiceAnalysisPreviewSchema,
      search: new URLSearchParams({ images: String(images), session }),
      signal,
    }),
};

async function readSession(
  id: string,
  signal: AbortSignal
): Promise<VoiceSession | null> {
  try {
    return await callDevRoute({
      endpoint: ENDPOINTS.voiceSession,
      schema: voiceSessionSchema,
      search: new URLSearchParams({ id }),
      signal,
    });
  } catch (error) {
    if (error instanceof DevRouteError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

/** The dev server keeps the recording, in the project's voice data folder. */
export const DEV_BACKEND: SessionBackend = {
  addShot: async ({ image, session, shot }, signal) =>
    await callDevRoute({
      body: { image: await blobDataUrl(image), session, shot },
      endpoint: ENDPOINTS.voiceShot,
      schema: voiceSessionSchema,
      signal,
    }),
  change: async (request, signal) =>
    await callDevRoute({
      body: request,
      endpoint: ENDPOINTS.voiceSession,
      schema: voiceSessionSchema,
      signal,
    }),
  feedback: DEV_FEEDBACK,
  read: readSession,
  readShot: async ({ session, shot }, signal) =>
    await fetchDevRouteBlob({
      endpoint: ENDPOINTS.voiceShot,
      search: new URLSearchParams({ session, shot }),
      signal,
    }),
};
