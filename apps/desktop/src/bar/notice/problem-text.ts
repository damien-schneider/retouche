import type { Failure, RecorderProblem } from "../../app/contract.gen";

const KEPT = "What you said before is kept.";
const PICK_ANOTHER = "Record again, or pick another model.";

/** What happened, then what to do about it. */
export function problemText(problem: RecorderProblem): string {
  switch (problem.kind) {
    case "disk": {
      return "The recording can't be saved. Check the free space on your disk, then record again.";
    }
    case "language": {
      return "This language didn't download. Check your connection, then record again.";
    }
    case "localModel": {
      return `Mistral stopped on this Mac. ${KEPT} ${PICK_ANOTHER}`;
    }
    case "microphone": {
      return "No microphone answers. Plug one in or pick one in System Settings, then record again.";
    }
    case "mistral": {
      return `Mistral stopped: ${problem.reason}. ${KEPT} ${PICK_ANOTHER}`;
    }
    case "mistralKeyRefused": {
      return "Mistral refused your key. Pick Mistral to paste another one.";
    }
    case "mistralKeyUnreadable": {
      return "macOS kept your Mistral key from Retouche. Record again, and allow it if macOS asks.";
    }
    case "mistralUnreachable": {
      return `Mistral can't be reached. ${KEPT} Check your connection, then record again.`;
    }
    case "speech": {
      return "Your words can't be written in this language. Pick another one, or record again.";
    }
  }
}

const FAILURES: Record<Failure, string> = {
  mistralKeyNotForgotten:
    "The Mistral key can't be deleted. Delete “Retouche Mistral key” in Keychain Access.",
  promptNotCopied:
    "The prompt couldn't be copied. Try again, or restart Retouche if it keeps failing.",
};

export function failureText(failure: Failure): string {
  return FAILURES[failure];
}
