import { ENDPOINTS, STREAMED_TRANSCRIBERS } from "../../../protocol";
import { voiceTranscriptSchema } from "../../../voice/transcription-wire";
import { callDevRoute } from "../../route/dev-route";
import { DEV_PAGE } from "../record/dev-page";
import { blobDataUrl } from "../record/screens/blob-data-url";
import type {
  SourceContext,
  SpeechSource,
} from "../record/speech/speech-source";
import { StreamSource } from "../record/speech/transcriber/stream-source";
import { throughOutage } from "../record/speech/transcriber/through-outage";
import {
  type ClipTranscriber,
  TranscriberSource,
} from "../record/speech/transcriber/transcriber-source";
import { DEV_BACKEND } from "./dev-backend";
import { DEV_SLOT } from "./sync/voice-storage";
import type { VoiceHost } from "./voice-host";

function devTranscriber(transcriber: string | null): ClipTranscriber {
  return async (clip, signal) => {
    const audio = await blobDataUrl(clip);
    if (audio === null) {
      throw new Error("The clip could not be read.");
    }
    return await throughOutage(
      async () =>
        await callDevRoute({
          body: { audio, transcriber },
          endpoint: ENDPOINTS.voiceTranscript,
          schema: voiceTranscriptSchema,
          signal,
        }),
      signal
    );
  };
}

function transcribed(context: SourceContext): SpeechSource {
  const { transcriber } = context;
  return transcriber !== null && STREAMED_TRANSCRIBERS.includes(transcriber)
    ? new StreamSource(context, transcriber)
    : new TranscriberSource(context, devTranscriber(transcriber));
}

export const DEV_HOST: VoiceHost = {
  backend: DEV_BACKEND,
  page: DEV_PAGE,
  slot: DEV_SLOT,
  transcribe: transcribed,
};
