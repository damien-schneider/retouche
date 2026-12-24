import {
  type ListedTranscriber,
  TRANSCRIBER_PROVIDERS,
  type TranscriberProvider,
} from "../../../protocol";
import type { RouteEnv } from "../../options";
import {
  type EndpointKey,
  endpointKey,
  isEndpointReady,
} from "../endpoint/endpoint-call";
import type { EndpointConfig } from "../voice-options";
import type { LocalSpeech } from "./local/local-speech";
import { readSavedKeys, type SavedKeys } from "./saved-keys";
import {
  type ClipHearing,
  presetClip,
  presetConfig,
} from "./transcriber-presets";

export const CONFIGURED_TRANSCRIBER = "configured";

export interface TranscriberSetting {
  env: RouteEnv;
  local: LocalSpeech | null;
  transcriber: EndpointConfig | null;
}

interface UsableTranscriber {
  clip: ClipHearing;
  config: EndpointConfig;
  key: EndpointKey | null;
  listed: ListedTranscriber;
}

function configured({
  env,
  transcriber,
}: TranscriberSetting): UsableTranscriber[] {
  if (transcriber === null || !isEndpointReady(transcriber, env)) {
    return [];
  }
  const { name } = transcriber;
  return [
    {
      clip: { config: transcriber, format: "json" },
      config: transcriber,
      key: endpointKey(transcriber, env),
      listed: { id: CONFIGURED_TRANSCRIBER, name, source: "config" },
    },
  ];
}

function preset(
  provider: TranscriberProvider,
  found: { env: RouteEnv; saved: SavedKeys }
): UsableTranscriber[] {
  const config = presetConfig(provider);
  const clip = presetClip(provider);
  const { apiKeyEnv: keyEnv, name } = config;
  const saved = found.saved[provider];
  if (saved !== undefined) {
    return [
      {
        clip,
        config,
        key: { origin: "you saved", value: saved },
        listed: { id: provider, name, source: "saved" },
      },
    ];
  }
  const key = endpointKey(config, found.env);
  const listed = { id: provider, keyEnv, name, source: "env" } as const;
  return key === null ? [] : [{ clip, config, key, listed }];
}

export async function usableTranscribers(
  setting: TranscriberSetting
): Promise<UsableTranscriber[]> {
  const { env } = setting;
  const saved = await readSavedKeys(env);
  return [
    ...configured(setting),
    ...TRANSCRIBER_PROVIDERS.flatMap((provider) =>
      preset(provider, { env, saved })
    ),
  ];
}

export async function listedTranscribers(
  setting: TranscriberSetting
): Promise<ListedTranscriber[]> {
  const usable = await usableTranscribers(setting);
  const local = (await setting.local?.listed()) ?? [];
  return [...usable.map(({ listed }) => listed), ...local];
}
