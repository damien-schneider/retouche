import { useState } from "react";

import type { EditorId } from "../../../../protocol";
import type { VoiceSpot } from "../../../use-layer-navigation";
import type { Voice } from "../../voice";
import { VoiceComposer } from "../composer/voice-composer";
import {
  BACK_TO_SESSION_NAME,
  shownSpot,
  VoiceHeadTools,
  VoiceTitle,
} from "../spots/voice-head";
import { VoiceSpotView } from "../spots/voice-spot-view";

export function VoiceHarness({
  editor,
  voice,
}: {
  editor?: EditorId | null;
  voice: Voice;
}) {
  const [spot, setSpot] = useState<VoiceSpot>("session");
  const shown = shownSpot(spot, voice);
  return (
    <>
      {shown !== "session" && (
        <button
          aria-label={BACK_TO_SESSION_NAME}
          onClick={() => {
            setSpot("session");
          }}
          type="button"
        />
      )}
      <h2>
        <VoiceTitle spot={shown} voice={voice} />
      </h2>
      <VoiceHeadTools onSpot={setSpot} spot={shown} voice={voice} />
      <VoiceSpotView
        editor={editor ?? null}
        onSpot={setSpot}
        spot={spot}
        voice={voice}
      />
      <VoiceComposer voice={voice} />
    </>
  );
}
