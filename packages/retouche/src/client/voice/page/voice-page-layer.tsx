import { useComponentName } from "../../picker/notes/element-context";
import { AimLabel } from "../../picker/pick-layer";
import { useLive } from "../view/live/live-values";
import { PHASE_TRAITS, type RecorderPhase, type Voice } from "../voice";
import { PointedOutline } from "./pointed-outline";
import { useHeldSpace } from "./use-held-space";
import { RecordWave, type WaveState } from "./wave/record-wave";

const PAGE_WAVES: Record<RecorderPhase, WaveState> = {
  idle: "ending",
  paused: "ending",
  recording: "launched",
  starting: "waiting",
};
export function VoicePageLayer({ voice }: { voice: Voice }) {
  const pointed = useLive(voice.feed, (live) => live.pointed);
  const { isHearing } = PHASE_TRAITS[voice.phase];
  const wave = PAGE_WAVES[voice.phase];
  const isHidden = useHeldSpace(isHearing);
  const shown = isHearing && !isHidden ? pointed : null;
  const component = useComponentName(shown);
  return (
    <>
      <PointedOutline
        label={shown && <AimLabel component={component} element={shown} />}
        node={shown}
      />
      {voice.recordStarts > 0 && (
        <RecordWave key={voice.recordStarts} state={wave} />
      )}
    </>
  );
}
