import type { EditorId } from "../../protocol";
import { reviewItems } from "../../voice/review-items";
import { FeedbackList } from "./feedback/feedback-list";
import { useReviewCopy } from "./feedback/use-review-copy";
import { FollowRow } from "./follow/follow-row";
import { useFollow } from "./follow/use-follow";
import { warmCapture } from "./record/screens/snapdom-capture";
import { AnalysisLine } from "./view/analysis-line";
import { SessionHistoryPlace } from "./view/history/session-history";
import { LiveOptions } from "./view/live/live-options";
import { VoiceRecording } from "./view/live/voice-recording";
import { RecordMore } from "./view/session-actions";
import { VoiceOptions } from "./view/settings/voice-options";
import { VoiceSettings } from "./view/settings/voice-settings";
import { PROBLEM_CHOICES, VoiceProblemHint } from "./view/voice-problem";
import { VoiceTranscript } from "./view/voice-transcript";
import type { RecorderPhase, Voice } from "./voice";

const PHASE_NEWS: Record<RecorderPhase, string> = {
  idle: "",
  paused: "Recording paused",
  recording: "Recording",
  starting: "Starting the microphone",
};

function news(voice: Voice): string {
  const { analysis, phase, session } = voice;
  if (phase !== "idle") {
    return PHASE_NEWS[phase];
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
  const hasPassages = (session?.passages.length ?? 0) > 0;
  const isStart = phase === "idle" && !hasPassages;
  const isChoiceAsked =
    problem !== null && PROBLEM_CHOICES[problem] !== undefined;
  return (
    <div className="dt-voice" ref={warmCapture}>
      <p aria-live="polite" className="dt-sr-only">
        {news(voice)}
      </p>
      {phase === "idle" && (
        <SessionHistoryPlace
          actions={<RecordMore voice={voice} />}
          current={isStart ? null : session}
          voice={voice}
        />
      )}
      {!isStart && <VoiceProblemHint voice={voice} />}
      {phase !== "idle" && <VoiceRecording voice={voice} />}
      {!isStart && isChoiceAsked && <VoiceOptions place="live" voice={voice} />}
      {isStart && <VoiceSettings voice={voice}>{followRow}</VoiceSettings>}
      {phase !== "idle" && followRow}
      {phase !== "idle" && !isChoiceAsked && <LiveOptions voice={voice} />}
      <FeedbackList
        copier={copier}
        editor={editor}
        follow={follow}
        items={session ? reviewItems(session) : []}
        voice={voice}
      >
        <AnalysisLine
          copier={copier}
          isAgentChoiceShown={isStart || isChoiceAsked || phase !== "idle"}
          voice={voice}
        />
      </FeedbackList>
      {session && <VoiceTranscript session={session} />}
    </div>
  );
}
