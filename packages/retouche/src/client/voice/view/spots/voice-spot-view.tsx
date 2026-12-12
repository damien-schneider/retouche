import type { EditorId } from "../../../../protocol";
import type { VoiceSpot } from "../../../use-layer-navigation";
import type { Voice } from "../../voice";
import { VoiceView } from "../../voice-view";
import { VoiceComposer } from "../composer/voice-composer";
import { HistorySpot } from "../history/session-history";
import { shownSpot } from "./voice-head";

export function VoiceSpotView({
  editor,
  onSpot,
  spot,
  voice,
}: {
  editor: EditorId | null;
  onSpot: (spot: VoiceSpot) => void;
  spot: VoiceSpot;
  voice: Voice;
}) {
  const shown = shownSpot(spot, voice);
  return (
    <>
      {shown === "history" ? (
        <HistorySpot
          onOpened={() => {
            onSpot("session");
          }}
          voice={voice}
        />
      ) : (
        <VoiceView editor={editor} voice={voice} />
      )}
      <VoiceComposer voice={voice} />
    </>
  );
}
