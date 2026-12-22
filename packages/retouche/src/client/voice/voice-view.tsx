import type { EditorId } from "../../protocol";
import { reviewItems } from "../../voice/review-items";
import { Conversation } from "./feedback/feedback-list";
import { useReviewCopy } from "./feedback/use-review-copy";
import { warmCapture } from "./record/screens/snapdom-capture";
import { AnalysisLine, WrittenRunLine, writtenRun } from "./view/analysis-line";
import { counted } from "./view/counted";
import { VoiceRecording } from "./view/live/voice-recording";
import { CopyFeedback } from "./view/session-actions";
import { showsStart, VoiceStart } from "./view/start/voice-start";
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
  return count > 0 ? counted(count, "feedback item") : "";
}

export function VoiceView({
  editor,
  voice,
}: {
  editor: EditorId | null;
  voice: Voice;
}) {
  const copier = useReviewCopy(voice);
  const { followed, phase, session } = voice;
  const { isUnderway } = PHASE_TRAITS[phase];
  const run = session && writtenRun(session);
  return (
    <div className="dt-voice" ref={warmCapture}>
      <p aria-live="polite" className="dt-sr-only">
        {news(voice)}
      </p>
      {showsStart(voice) ? (
        <VoiceStart />
      ) : (
        <>
          {session && (
            <CopyFeedback
              copier={copier}
              follow={followed}
              items={reviewItems(session)}
              voice={voice}
            />
          )}
          <div className="dt-voice-session" ref={stickToBottom}>
            <Conversation
              copier={copier}
              editor={editor}
              follow={followed}
              tail={isUnderway ? <VoiceRecording voice={voice} /> : null}
              voice={voice}
              written={run && <WrittenRunLine run={run} />}
            />
            <div className="dt-voice-params">
              <AnalysisLine voice={voice} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
