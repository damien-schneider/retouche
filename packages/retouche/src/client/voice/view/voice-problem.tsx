import type { ReactNode } from "react";

import { ROUTE_FIXES } from "../../route/route-fixes";
import { AlertIcon } from "../../shell/icons";
import type { Voice, VoiceProblem } from "../voice";

export const RETRY_NAME = "Try again";

export const PROBLEM_HINTS: Record<VoiceProblem, ReactNode> = {
  "audio-failed":
    "The browser couldn’t open the microphone’s audio: reload the page, or pick another way to listen.",
  interrupted: "The page reloaded while you were recording.",
  "mic-busy": "Another app is using the microphone: close it, then try again.",
  "mic-denied": "Microphone blocked: allow it from the address bar.",
  "mic-insecure":
    "Browsers only share the microphone with a secure page: open this one on localhost or over HTTPS.",
  "mic-missing": "No microphone found.",
  "route-missing": ROUTE_FIXES.missing,
  "route-outdated": ROUTE_FIXES.outdated,
  "route-refused": ROUTE_FIXES.refused,
  "route-unpaired": ROUTE_FIXES.unpaired,
  "save-failed": "The recording couldn’t reach the dev server.",
  "speech-download": "Chrome needs one more click to download this language.",
  "speech-failed": "Speech recognition stopped.",
  "speech-language":
    "Speech recognition doesn’t know this language: pick another.",
  "speech-network":
    "Speech recognition couldn’t reach its service: try again, or pick another way to listen.",
  "speech-pack": "This device can’t recognize this language: pick another.",
  "speech-silent":
    "Your browser hears you but returns no words: pick another way to listen.",
  "transcript-failed": "The transcriber couldn’t turn what you said into text.",
  unsupported:
    "This browser can’t recognize speech: pick another way to listen, or use Chrome, Edge or Safari.",
};

export function ProblemReason({ id, voice }: { id: string; voice: Voice }) {
  const { actions, problem, routeError } = voice;
  if (problem === null) {
    return null;
  }
  const text = PROBLEM_HINTS[problem];
  return (
    <p className="dt-voice-reason" id={id} role="alert">
      <AlertIcon />
      <span>
        {problem === "route-refused" ? (routeError ?? text) : text}
        {problem === "save-failed" && (
          <button
            className="dt-voice-link"
            onClick={actions.retrySync}
            type="button"
          >
            {RETRY_NAME}
          </button>
        )}
      </span>
    </p>
  );
}
