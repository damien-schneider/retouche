import { SHARED_HINTS } from "../../voice/view/problem/problem-hints";
import type { LiveProblem } from "../live";

export const LIVE_HINTS: Record<LiveProblem, string> = {
  ...SHARED_HINTS,
  "audio-failed":
    "The browser couldn’t open the microphone’s audio: reload the page, then try again.",
  "mic-insecure":
    "Browsers only share the microphone with a secure page: open this one over HTTPS.",
  "save-failed":
    "This browser couldn’t save your latest requests. It may be out of space: download the file, or delete sessions you no longer need.",
  "speech-network":
    "Speech recognition couldn’t reach its service: check your connection, then try again.",
  "speech-silent":
    "Your browser hears you but returns no words: check the language under Listening, or use Chrome, Edge or Safari.",
  "transcript-failed": "What you said couldn’t be turned into text: try again.",
  unsupported:
    "This browser can’t turn speech into text: open this page in Chrome, Edge or Safari.",
};
