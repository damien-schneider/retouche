import { STREAMED_TRANSCRIBERS } from "../../../protocol";
import { DEV_PAGE } from "../record/dev-page";
import type {
  SourceContext,
  SpeechSource,
} from "../record/speech/speech-source";
import { StreamSource } from "../record/speech/transcriber/stream-source";
import { TranscriberSource } from "../record/speech/transcriber/transcriber-source";
import { DEV_BACKEND } from "./dev-backend";
import { DEV_SLOT } from "./sync/voice-storage";
import type { VoiceHost } from "./voice-host";

function transcribed(context: SourceContext): SpeechSource {
  const { transcriber } = context;
  return transcriber !== null && STREAMED_TRANSCRIBERS.includes(transcriber)
    ? new StreamSource(context, transcriber)
    : new TranscriberSource(context);
}

export const DEV_HOST: VoiceHost = {
  backend: DEV_BACKEND,
  page: DEV_PAGE,
  slot: DEV_SLOT,
  transcribe: transcribed,
};
