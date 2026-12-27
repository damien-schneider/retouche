import { useElementName } from "../../picker/element/element-naming";
import { AimLabel } from "../../picker/pick-layer";
import { useLive } from "../view/live/live-values";
import { PHASE_TRAITS, type Recorder, type RecorderPhase } from "../voice";
import { PointedOutline } from "./pointed-outline";
import { useHeldSpace } from "./use-held-space";
import { RecordWave, type WaveState } from "./wave/record-wave";

const PAGE_WAVES: Record<RecorderPhase, WaveState> = {
  idle: "ending",
  paused: "ending",
  recording: "launched",
  starting: "waiting",
};

export function VoicePageLayer({ voice }: { voice: Recorder }) {
  const pointed = useLive(voice.feed, (live) => live.pointed);
  const { isHearing } = PHASE_TRAITS[voice.phase];
  const wave = PAGE_WAVES[voice.phase];
  const isHidden = useHeldSpace(isHearing);
  const shown = isHearing && !isHidden ? pointed : null;
  const component = useElementName(voice.naming, shown);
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
