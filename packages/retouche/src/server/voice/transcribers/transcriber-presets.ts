import {
  TRANSCRIBER_PROVIDER_NAMES,
  type TranscriberProvider,
} from "../../../protocol";
import type { EndpointConfig } from "../voice-options";
import type { ClipFormat } from "./endpoint-transcriber";

/** How an endpoint hears one whole clip. */
export interface ClipHearing {
  config: EndpointConfig;
  format: ClipFormat;
}

interface TranscriberPreset {
  baseUrl: string;
  clip: { format: ClipFormat; model: string };
  keyEnv: string;
  /** For a provider a dev page streams to: this model takes no file. */
  streamModel: string | null;
}

const PRESETS: Record<TranscriberProvider, TranscriberPreset> = {
  groq: {
    baseUrl: "https://api.groq.com/openai/v1",
    clip: { format: "verbose_json", model: "whisper-large-v3-turbo" },
    keyEnv: "GROQ_API_KEY",
    streamModel: null,
  },
  mistral: {
    baseUrl: "https://api.mistral.ai/v1",
    clip: { format: null, model: "voxtral-mini-transcribe-3" },
    keyEnv: "MISTRAL_API_KEY",
    streamModel: "voxtral-mini-transcribe-realtime-3-1",
  },
  openai: {
    baseUrl: "https://api.openai.com/v1",
    clip: { format: "json", model: "gpt-transcribe" },
    keyEnv: "OPENAI_API_KEY",
    streamModel: null,
  },
};

export const PRESET_KEY_ENVS: readonly string[] = Object.values(PRESETS).map(
  ({ keyEnv }) => keyEnv
);

export function presetConfig(
  provider: TranscriberProvider
): EndpointConfig & { apiKeyEnv: string } {
  const { baseUrl, clip, keyEnv, streamModel } = PRESETS[provider];
  return {
    apiKeyEnv: keyEnv,
    baseUrl,
    model: streamModel ?? clip.model,
    name: TRANSCRIBER_PROVIDER_NAMES[provider],
  };
}

export function presetClip(provider: TranscriberProvider): ClipHearing {
  const { format, model } = PRESETS[provider].clip;
  return { config: { ...presetConfig(provider), model }, format };
}
