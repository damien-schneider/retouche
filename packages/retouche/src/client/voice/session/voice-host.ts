import type { VoiceAgent } from "../../../protocol";
import type { PageReader } from "../record/page-reader";
import type { SpeechSourceMaker } from "../record/speech/speech-source";
import type { VoicePreferences } from "../voice";
import type { SessionBackend } from "./session-backend";
import type { SessionSlot } from "./sync/voice-storage";

export interface VoiceSettings {
  agents: readonly VoiceAgent[];
  components: readonly string[];
  preferences: VoicePreferences;
}

/** What differs between a page in development and one in production. */
export interface VoiceHost {
  backend: SessionBackend;
  page: PageReader;
  slot: SessionSlot;
  /** Null where nothing transcribes a recording for the page. */
  transcribe: SpeechSourceMaker | null;
}
