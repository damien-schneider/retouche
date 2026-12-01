import { useHeldSpace } from "../../page/use-held-space";
import type { Voice } from "../../voice";
import { LiveCaption, PointedChip, SpaceHint } from "./live-caption";

export function VoiceRecording({ voice }: { voice: Voice }) {
  const { feed, phase, session } = voice;
  const settled = session?.passages.at(-1)?.text ?? null;
  const isHeld = useHeldSpace(phase === "recording");
  return (
    <section
      aria-busy={phase === "starting"}
      aria-label="Recording"
      className="dt-voice-live"
      data-phase={phase}
    >
      {phase === "starting" ? (
        <p className="dt-voice-caption" data-quiet="true">
          Waiting for the microphone…
        </p>
      ) : (
        <LiveCaption feed={feed} settled={settled} />
      )}
      <PointedChip feed={feed} />
      {phase === "recording" && (
        <p className="dt-voice-hold" data-held={isHeld}>
          <SpaceHint isHeld={isHeld} />
        </p>
      )}
    </section>
  );
}
