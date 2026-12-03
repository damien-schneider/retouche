import type { EditorId } from "../../../../protocol";
import type { VoiceSpot } from "../../../use-layer-navigation";
import type { Voice } from "../../voice";
import { VoiceView } from "../../voice-view";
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
  if (shown === "history") {
    return (
      <HistorySpot
        onOpened={() => {
          onSpot("session");
        }}
        voice={voice}
      />
    );
  }
  return <VoiceView editor={editor} voice={voice} />;
}
