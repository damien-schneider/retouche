import type { EditorId } from "../../../../protocol";
import { reviewItems } from "../../../../voice/review-items";
import { useReviewCopy } from "../../feedback/copy/use-review-copy";
import { Conversation } from "../../feedback/feedback-list";
import { PHASE_TRAITS, type Voice } from "../../voice";
import { AnalysisLine, WrittenRunLine, writtenRun } from "../analysis-line";
import { counted } from "../counted";
import { VoiceRecording } from "../live/voice-recording";
import { CopyFeedback } from "../session-actions";
import { SessionFrame } from "../session-frame";
import { type Keeps, showsStart, VoiceStart } from "../start/voice-start";

export const DEV_KEEPS: Keeps = {
  detail: "Outside your project, until you delete it from Sessions.",
  items: [
    "What you say",
    "What you point at and click",
    "Screenshots of what you point at",
  ],
  place: "Kept on this computer",
};

function writingNews({ analysis, session }: Voice): string {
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
    <SessionFrame
      copy={
        session && (
          <CopyFeedback
            copier={copier}
            follow={followed}
            items={reviewItems(session)}
            voice={voice}
          />
        )
      }
      news={writingNews(voice)}
      phase={phase}
      start={showsStart(voice) ? <VoiceStart keeps={DEV_KEEPS} /> : null}
    >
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
    </SessionFrame>
  );
}
