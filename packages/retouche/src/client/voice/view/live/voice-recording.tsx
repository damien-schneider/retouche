import { useHeldSpace } from "../../page/use-held-space";
import { PHASE_TRAITS, type RecorderPhase, type Voice } from "../../voice";
import { LiveCaption, PointedChip, SpaceHint } from "./live-caption";

interface RecordingLook {
  caption: string | null;
  isBusy: boolean;
  isPointing: boolean;
}

const RECORDING_LOOKS: Record<RecorderPhase, RecordingLook | null> = {
  idle: null,
  paused: { caption: "Paused", isBusy: false, isPointing: false },
  recording: { caption: null, isBusy: false, isPointing: true },
  starting: {
    caption: "Waiting for the microphone…",
    isBusy: true,
    isPointing: true,
  },
};

export function VoiceRecording({ voice }: { voice: Voice }) {
  const { feed, phase, session } = voice;
  const { isHearing } = PHASE_TRAITS[phase];
  const isHeld = useHeldSpace(isHearing);
  const look = RECORDING_LOOKS[phase];
  if (look === null) {
    return null;
  }
  const settled = session?.passages.at(-1)?.text ?? null;
  return (
    <section
      aria-busy={look.isBusy}
      aria-label="Recording"
      className="dt-voice-live"
      data-phase={phase}
    >
      {look.caption === null ? (
        <LiveCaption feed={feed} settled={settled} />
      ) : (
        <p className="dt-voice-caption" data-quiet="true">
          {look.caption}
        </p>
      )}
      {look.isPointing && <PointedChip feed={feed} />}
      {isHearing && (
        <p className="dt-voice-hold" data-held={isHeld}>
          <SpaceHint isHeld={isHeld} />
        </p>
      )}
    </section>
  );
}
