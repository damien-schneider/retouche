import {
  type ListedTranscriber,
  TRANSCRIBER_PROVIDER_NAMES,
  type TranscriberProvider,
} from "../../../protocol";
import { errorResponse, jsonResponse } from "../../json-response";
import { transcribe } from "../../voice/transcribers/endpoint-transcriber";
import { presetClip } from "../../voice/transcribers/transcriber-presets";
import { readLiveClip } from "../live-body";

export interface LiveTranscriberOptions {
  /** Stays on the server. Without it, browsers that can't recognize speech can't record. */
  apiKey: string | undefined;
  provider: TranscriberProvider;
}

export interface LiveTranscriber {
  /** Answers the clip a request carries with its words. */
  hear: (request: Request) => Promise<Response>;
  listed: ListedTranscriber;
}

/** Null without a key. */
export function liveTranscriber({
  apiKey,
  provider,
}: LiveTranscriberOptions): LiveTranscriber | null {
  const value = apiKey?.trim() ?? "";
  if (value === "") {
    return null;
  }
  const key = { origin: "given to createLiveRoute", value };
  const { config, format } = presetClip(provider);
  return {
    hear: async (request) => {
      const clip = await readLiveClip(request);
      if (!clip.ok) {
        return errorResponse(clip.error, clip.status);
      }
      const { signal } = request;
      const reply = await transcribe({
        audio: clip.value,
        config,
        format,
        key,
        signal,
      });
      if (reply.ok) {
        return jsonResponse(reply.value);
      }
      if (!signal.aborted) {
        console.error(
          `Retouche couldn't turn a recording into text: ${reply.error}`
        );
      }
      return errorResponse("The recording couldn't be turned into text.", 502);
    },
    listed: {
      id: provider,
      name: TRANSCRIBER_PROVIDER_NAMES[provider],
      source: "config",
    },
  };
}
