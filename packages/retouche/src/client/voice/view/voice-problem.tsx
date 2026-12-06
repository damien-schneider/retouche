import type { ReactNode } from "react";

import { ROUTE_FIXES } from "../../route/route-fixes";
import { AlertIcon } from "../../shell/icons";
import type { Voice, VoiceProblem } from "../voice";

export const RETRY_NAME = "Try again";

type Remedy = "blocked" | "record" | "save";

export const PROBLEM_HINTS: Record<
  VoiceProblem,
  { remedy: Remedy; text: ReactNode }
> = {
  "audio-failed": {
    remedy: "record",
    text: "The browser couldn’t open the microphone’s audio: reload the page, or pick another way to listen.",
  },
  interrupted: {
    remedy: "record",
    text: "The page reloaded while you were recording.",
  },
  "mic-denied": {
    remedy: "record",
    text: "Microphone blocked: allow it from the address bar.",
  },
  "mic-missing": {
    remedy: "record",
    text: "No microphone found.",
  },
  "route-missing": {
    remedy: "blocked",
    text: ROUTE_FIXES.missing,
  },
  "route-outdated": {
    remedy: "blocked",
    text: ROUTE_FIXES.outdated,
  },
  "route-refused": {
    remedy: "blocked",
    text: ROUTE_FIXES.refused,
  },
  "route-unpaired": {
    remedy: "blocked",
    text: ROUTE_FIXES.unpaired,
  },
  "save-failed": {
    remedy: "save",
    text: "The recording couldn’t reach the dev server.",
  },
  "speech-download": {
    remedy: "record",
    text: "Chrome needs one more click to download this language.",
  },
  "speech-failed": {
    remedy: "record",
    text: "Speech recognition stopped.",
  },
  "speech-language": {
    remedy: "record",
    text: "Speech recognition doesn’t know this language: pick another.",
  },
  "speech-network": {
    remedy: "record",
    text: "Speech recognition couldn’t reach its service: try again, or pick another way to listen.",
  },
  "speech-pack": {
    remedy: "record",
    text: "This device can’t recognize this language: pick another.",
  },
  "speech-silent": {
    remedy: "record",
    text: "Your browser hears you but returns no words: pick another way to listen.",
  },
  "transcript-failed": {
    remedy: "record",
    text: "The transcriber couldn’t turn what you said into text.",
  },
  unsupported: {
    remedy: "blocked",
    text: "This browser can’t recognize speech: add a speech-to-text key under Listening, or use Chrome, Edge or Safari.",
  },
};

export function isBlocker(problem: VoiceProblem): boolean {
  return PROBLEM_HINTS[problem].remedy === "blocked";
}

export function ProblemReason({ id, voice }: { id: string; voice: Voice }) {
  const { actions, problem, routeError } = voice;
  if (problem === null) {
    return null;
  }
  const { remedy, text } = PROBLEM_HINTS[problem];
  return (
    <p className="dt-voice-reason" id={id}>
      <AlertIcon />
      <span>
        {problem === "route-refused" ? (routeError ?? text) : text}
        {remedy === "save" && (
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
