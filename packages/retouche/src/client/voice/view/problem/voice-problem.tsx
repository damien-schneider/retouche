import type { ReactNode } from "react";

import { ROUTE_FIXES } from "../../../route/route-fixes";
import type { Voice, VoiceProblem } from "../../voice";
import { SHARED_HINTS } from "./problem-hints";
import type { Reason } from "./problem-reason";

export const PROBLEM_HINTS: Record<VoiceProblem, ReactNode> = {
  ...SHARED_HINTS,
  "audio-failed":
    "The browser couldn’t open the microphone’s audio: reload the page, or pick another way to listen.",
  "mic-insecure":
    "Browsers only share the microphone with a secure page: open this one on localhost or over HTTPS.",
  "route-missing": ROUTE_FIXES.missing,
  "route-outdated": ROUTE_FIXES.outdated,
  "route-refused": ROUTE_FIXES.refused,
  "route-unpaired": ROUTE_FIXES.unpaired,
  "save-failed": "The recording couldn’t reach the dev server.",
  "speech-network":
    "Speech recognition couldn’t reach its service: try again, or pick another way to listen.",
  "speech-silent":
    "Your browser hears you but returns no words: pick another way to listen.",
  "transcript-failed": "The transcriber couldn’t turn what you said into text.",
  unsupported:
    "This browser can’t recognize speech: pick another way to listen, or use Chrome, Edge or Safari.",
};

export function voiceReason({
  actions,
  problem,
  routeError,
}: Voice): Reason | null {
  if (problem === null) {
    return null;
  }
  const hint = PROBLEM_HINTS[problem];
  return {
    hint: problem === "route-refused" ? (routeError ?? hint) : hint,
    onRetry: problem === "save-failed" ? actions.retrySync : null,
  };
}
