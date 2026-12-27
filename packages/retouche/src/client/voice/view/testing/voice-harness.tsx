import { useState } from "react";

import type { EditorId } from "../../../../protocol";
import { OverlayRoot } from "../../../shell/portal/overlay-root";
import type { VoiceSpot } from "../../../use-layer-navigation";
import type { Voice } from "../../voice";
import { NextRunTool } from "../sent/next-run";
import { voiceCrumb } from "../spots/voice-head";
import { VoiceSpotView } from "../spots/voice-spot-view";

export function VoiceHarness({
  editor,
  voice,
}: {
  editor?: EditorId | null;
  voice: Voice;
}) {
  const [spot, setSpot] = useState<VoiceSpot>("session");
  const { back, title, tools } = voiceCrumb({
    onBack: () => {
      setSpot("session");
    },
    onSpot: setSpot,
    spot,
    tool: <NextRunTool voice={voice} />,
    voice,
  });
  return (
    <OverlayRoot keys={() => {}} theme="light">
      {back && (
        <button aria-label={back.name} onClick={back.onBack} type="button" />
      )}
      <h2>{title}</h2>
      {tools}
      <VoiceSpotView
        editor={editor ?? null}
        onSpot={setSpot}
        spot={spot}
        voice={voice}
      />
    </OverlayRoot>
  );
}
