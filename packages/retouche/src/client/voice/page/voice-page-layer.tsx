import { useRef } from "react";

import { ElementOutline } from "../../dots/element-outline";
import { useComponentName } from "../../picker/notes/element-context";
import { AimLabel } from "../../picker/pick-layer";
import { useLive } from "../view/live/live-values";
import { PHASE_TRAITS, type RecorderPhase, type Voice } from "../voice";
import { useHeldSpace } from "./use-held-space";
import { RecordWave } from "./wave/record-wave";

const PAGE_WAVES: Record<RecorderPhase, "launched" | "waiting" | null> = {
  idle: null,
  paused: null,
  recording: "launched",
  starting: "waiting",
};
export function VoicePageLayer({ voice }: { voice: Voice }) {
  const layerRef = useRef<HTMLDivElement>(null);
  const pointed = useLive(voice.feed, (live) => live.pointed);
  const { isHearing } = PHASE_TRAITS[voice.phase];
  const wave = PAGE_WAVES[voice.phase];
  const isHidden = useHeldSpace(isHearing);
  const shown = isHearing && !isHidden ? pointed : null;
  const component = useComponentName(shown);
  return (
    <>
      <div aria-hidden="true" className="dt-voice-page" ref={layerRef}>
        <ElementOutline
          kind="pick"
          label={shown && <AimLabel component={component} element={shown} />}
          layerRef={layerRef}
          node={shown}
          tone="override"
        />
      </div>
      {wave !== null && voice.recordStarts > 0 && (
        <RecordWave isLaunched={wave === "launched"} key={voice.recordStarts} />
      )}
    </>
  );
}
