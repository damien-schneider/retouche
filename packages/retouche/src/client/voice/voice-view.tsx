import type { EditorId } from "../../protocol";
import { reviewItems } from "../../voice/review-items";
import { Conversation } from "./feedback/feedback-list";
import { useReviewCopy } from "./feedback/use-review-copy";
import { FollowRow } from "./follow/follow-row";
import { useFollow } from "./follow/use-follow";
import { warmCapture } from "./record/screens/snapdom-capture";
import { AnalysisLine } from "./view/analysis-line";
import { VoiceRecording } from "./view/live/voice-recording";
import { CopyFeedback } from "./view/session-actions";
import { VoiceStart } from "./view/start/voice-start";
import { stickToBottom } from "./view/stick-to-bottom";
import { PHASE_TRAITS, type RecorderPhase, type Voice } from "./voice";

const PHASE_NEWS: Record<RecorderPhase, string | null> = {
  idle: null,
  paused: "Recording paused",
  recording: "Recording",
  starting: "Starting the microphone",
};

function news(voice: Voice): string {
  const { analysis, phase, session } = voice;
  const said = PHASE_NEWS[phase];
  if (said !== null) {
    return said;
  }
  if (analysis.kind === "running") {
    return "Writing feedback";
  }
  const count = session?.feedback.length ?? 0;
  return count > 0 ? `${count} feedback ${count === 1 ? "item" : "items"}` : "";
}

export function VoiceView({
  editor,
  voice,
}: {
  editor: EditorId | null;
  voice: Voice;
}) {
  const copier = useReviewCopy(voice);
  const follow = useFollow(voice);
  const followRow = <FollowRow copier={copier} follow={follow} voice={voice} />;
  const { phase, session } = voice;
  const { isUnderway } = PHASE_TRAITS[phase];
  const hasPassages = (session?.passages.length ?? 0) > 0;
  const isStart = !isUnderway && !hasPassages;
  return (
    <div className="dt-voice" ref={warmCapture}>
      <p aria-live="polite" className="dt-sr-only">
        {news(voice)}
      </p>
      {isStart ? (
        <VoiceStart>{followRow}</VoiceStart>
      ) : (
        <div className="dt-voice-session" ref={stickToBottom}>
          <Conversation
            copier={copier}
            editor={editor}
            follow={follow}
            tail={isUnderway ? <VoiceRecording voice={voice} /> : null}
            voice={voice}
          />
          <div className="dt-voice-params">
            <AnalysisLine copier={copier} voice={voice} />
            {session && (
              <CopyFeedback
                copier={copier}
                follow={follow}
                items={reviewItems(session)}
                voice={voice}
              />
            )}
            {isUnderway && followRow}
          </div>
        </div>
      )}
    </div>
  );
}
