import type { EditorId } from "../../../../protocol";
import type { VoiceSpot } from "../../../use-layer-navigation";
import type { Voice } from "../../voice";
import { DevComposer } from "../composer/dev-composer";
import { DevHistory } from "../history/dev-history";
import { shownSpot } from "./voice-head";
import { VoiceView } from "./voice-view";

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
        <DevHistory
          onOpened={() => {
            onSpot("session");
          }}
          voice={voice}
        />
      ) : (
        <VoiceView editor={editor} voice={voice} />
      )}
      <DevComposer voice={voice} />
    </>
  );
}
