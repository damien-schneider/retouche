import type { EditorId } from "../../protocol";
import { reviewItems } from "../../voice/review-items";
import { FeedbackList } from "./feedback/feedback-list";
import { useReviewCopy } from "./feedback/use-review-copy";
import { FollowRow } from "./follow/follow-row";
import { useFollow } from "./follow/use-follow";
import { warmCapture } from "./record/screens/snapdom-capture";
import { AnalysisLine } from "./view/analysis-line";
import { VoiceRecording } from "./view/live/voice-recording";
import { ProblemChoice } from "./view/settings/voice-options";
import { VoiceStart } from "./view/start/voice-start";
import { PROBLEM_CHOICES, VoiceProblemHint } from "./view/voice-problem";
import { VoiceTranscript } from "./view/voice-transcript";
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
  const { phase, problem, session } = voice;
  const { isUnderway } = PHASE_TRAITS[phase];
  const hasPassages = (session?.passages.length ?? 0) > 0;
  const isStart = !isUnderway && !hasPassages;
  const isChoiceAsked =
    problem !== null && PROBLEM_CHOICES[problem] !== undefined;
  return (
    <div className="dt-voice" ref={warmCapture}>
      <p aria-live="polite" className="dt-sr-only">
        {news(voice)}
      </p>
      {!isStart && <VoiceProblemHint voice={voice} />}
      <VoiceRecording voice={voice} />
      {!isStart && isChoiceAsked && <ProblemChoice voice={voice} />}
      {isStart && <VoiceStart voice={voice}>{followRow}</VoiceStart>}
      {isUnderway && followRow}
      <FeedbackList
        copier={copier}
        editor={editor}
        follow={follow}
        items={session ? reviewItems(session) : []}
        voice={voice}
      >
        <AnalysisLine copier={copier} voice={voice} />
      </FeedbackList>
      {session && <VoiceTranscript session={session} />}
    </div>
  );
}
