import type { CaptureProblem } from "../../voice";

// The hints that hold wherever Retouche records: none names a remedy only the dev overlay has.
export const SHARED_HINTS = {
  interrupted: "The page reloaded while you were recording.",
  "mic-busy": "Another app is using the microphone: close it, then try again.",
  "mic-denied": "Microphone blocked: allow it from the address bar.",
  "mic-missing": "No microphone found.",
  "speech-download": "Chrome needs one more click to download this language.",
  "speech-failed": "Speech recognition stopped.",
  "speech-language":
    "Speech recognition doesn’t know this language: pick another.",
  "speech-pack": "This device can’t recognize this language: pick another.",
} satisfies Partial<Record<CaptureProblem, string>>;
