import { AlertIcon } from "../../shell/icons";
import { SHARED_HINTS } from "../../voice/view/problem-hints";
import type { LiveProblem } from "../live";

export const LIVE_HINTS: Record<LiveProblem, string> = {
  ...SHARED_HINTS,
  "audio-failed":
    "The browser couldn’t open the microphone’s audio: reload the page, then try again.",
  "mic-insecure":
    "Browsers only share the microphone with a secure page: open this one over HTTPS.",
  "save-failed":
    "This browser couldn’t save your latest requests. It may be out of space: download the file now, or delete recordings you no longer need.",
  "speech-network":
    "Speech recognition couldn’t reach its service: check your connection, then try again.",
  "speech-silent":
    "Your browser hears you but returns no words: check the language below, or use Chrome, Edge or Safari.",
  "transcript-failed": "What you said couldn’t be turned into text: try again.",
  unsupported:
    "This browser can’t turn speech into text: open this page in Chrome, Edge or Safari.",
};

export function LiveProblemNote({
  id,
  problem,
}: {
  id: string;
  problem: LiveProblem;
}) {
  return (
    <p className="dt-voice-reason dt-live-problem" id={id} role="alert">
      <AlertIcon />
      <span>{LIVE_HINTS[problem]}</span>
    </p>
  );
}
