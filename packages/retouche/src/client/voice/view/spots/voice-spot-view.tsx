import type { EditorId } from "../../../../protocol";
import type { VoiceSpot } from "../../../use-layer-navigation";
import type { Voice } from "../../voice";
import { VoiceView } from "../../voice-view";
import { HistorySpot } from "../history/session-history";
import { VoiceOptions } from "../settings/voice-options";
import { SETTINGS_NAME, shownSpot } from "./voice-head";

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
  if (shown === "settings") {
    return (
      <section aria-label={SETTINGS_NAME} className="dt-voice-spot">
        <VoiceOptions voice={voice} />
      </section>
    );
  }
  return <VoiceView editor={editor} voice={voice} />;
}
