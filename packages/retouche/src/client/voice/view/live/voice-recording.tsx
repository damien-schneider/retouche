import { useHeldSpace } from "../../page/use-held-space";
import {
  PHASE_TRAITS,
  type Recorder,
  type RecorderPhase,
  type VoiceFeed,
} from "../../voice";
import { LiveCaption, SpaceHint } from "./live-caption";
import { PointedChip } from "./pointed-chip";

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

const followsLevel = (feed: VoiceFeed) => (view: HTMLElement | null) => {
  if (!view) {
    return;
  }
  const show = () => {
    view.style.setProperty("--level", feed.read().level.toFixed(2));
  };
  show();
  return feed.subscribe(show);
};

export function VoiceRecording({ voice }: { voice: Recorder }) {
  const { feed, naming, phase } = voice;
  const { isHearing } = PHASE_TRAITS[phase];
  const isHeld = useHeldSpace(isHearing);
  const look = RECORDING_LOOKS[phase];
  if (look === null) {
    return null;
  }
  return (
    <section
      aria-busy={look.isBusy}
      aria-label="Recording"
      className="dt-voice-live"
      data-phase={phase}
      ref={followsLevel(feed)}
    >
      {look.caption === null ? (
        <LiveCaption feed={feed} />
      ) : (
        <p className="dt-voice-caption" data-quiet="true">
          {look.caption}
        </p>
      )}
      <p className="dt-voice-live-meta">
        {look.isPointing && <PointedChip feed={feed} naming={naming} />}
        {isHearing && (
          <span className="dt-voice-hold" data-held={isHeld}>
            <SpaceHint isHeld={isHeld} />
          </span>
        )}
      </p>
    </section>
  );
}
