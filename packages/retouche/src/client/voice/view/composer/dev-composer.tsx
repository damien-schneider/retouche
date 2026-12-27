import type { Voice } from "../../voice";
import { voiceReason } from "../problem/voice-problem";
import { devTrays } from "./pickers/dev-trays";
import { VoiceComposer } from "./voice-composer";

/** The composer on localhost, whose trays pick what listens and which agent writes. */
export function DevComposer({ voice }: { voice: Voice }) {
  return (
    <VoiceComposer
      reason={voiceReason(voice)}
      views={devTrays(voice)}
      voice={voice}
    />
  );
}
