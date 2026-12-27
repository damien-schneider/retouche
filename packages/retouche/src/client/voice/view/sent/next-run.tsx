import type { VoiceAnalysisPreview } from "../../../../protocol";
import { AlertIcon, EyeIcon, RetryIcon } from "../../../shell/icons";
import { useShotImage } from "../../feedback/figure/use-shot";
import { PreviewText } from "../../follow/follow-tray";
import type { Voice } from "../../voice";
import { counted } from "../counted";
import { RETRY_NAME } from "../problem/problem-reason";
import { HeadTool } from "../spots/head-tool";
import { type NextRunAnswer, useNextRun } from "./use-next-run";

export const NEXT_RUN_NAME = "What the next run sends";

function SentShot({
  id,
  index,
  voice,
}: {
  id: string;
  index: number;
  voice: Voice;
}) {
  const { isLost, url } = useShotImage(voice, id);
  const name = `Screenshot ${index + 1}`;
  return (
    <li>
      {isLost && <span>{name} didn’t load</span>}
      {url !== undefined && <img alt={name} decoding="async" src={url} />}
    </li>
  );
}

function SentPreview({
  preview,
  voice,
}: {
  preview: VoiceAnalysisPreview;
  voice: Voice;
}) {
  const { images, material, moments, passages, system, textTokens } = preview;
  return (
    <>
      <p className="dt-voice-sent-counts">
        <span>{counted(passages, "sentence")}</span>
        <span>{counted(moments, "element")}</span>
        <span>{counted(images.length, "screenshot")}</span>
        <span>~{counted(textTokens, "text token")}</span>
      </p>
      {images.length > 0 && (
        <ul className="dt-voice-sent-shots">
          {images.map((id, index) => (
            <SentShot id={id} index={index} key={id} voice={voice} />
          ))}
        </ul>
      )}
      <PreviewText label="Instructions for writing cards" text={system} />
      <PreviewText label="Session" text={material} />
    </>
  );
}

function SentBody({
  answer,
  isBusy,
  onRetry,
  voice,
}: {
  answer: NextRunAnswer | null;
  isBusy: boolean;
  onRetry: () => void;
  voice: Voice;
}) {
  if (answer === null || (isBusy && answer.kind === "failed")) {
    return <p className="dt-voice-note">Reading the session…</p>;
  }
  if (answer.kind === "failed") {
    return (
      <div className="dt-voice-analysis" data-state="failed">
        <p className="dt-error" role="alert">
          <AlertIcon />
          <span>{answer.error}</span>
        </p>
        <button className="dt-btn" onClick={onRetry} type="button">
          <RetryIcon />
          <span>{RETRY_NAME}</span>
        </button>
      </div>
    );
  }
  if (answer.preview.passages === 0) {
    return <p className="dt-voice-note">Nothing to send yet.</p>;
  }
  return <SentPreview preview={answer.preview} voice={voice} />;
}

function hasNextRun({ agents, analysis, session }: Voice): boolean {
  return (
    agents !== null &&
    agents.length > 0 &&
    analysis.kind !== "running" &&
    session !== null &&
    session.passages.length > 0
  );
}

function NextRunTray({ voice }: { voice: Voice }) {
  const { answer, isBusy, ref, retry } = useNextRun(voice);
  return (
    <section
      aria-busy={isBusy}
      aria-label={NEXT_RUN_NAME}
      className="dt-voice-sent-body"
      data-busy={isBusy}
      ref={ref}
      tabIndex={-1}
    >
      <SentBody answer={answer} isBusy={isBusy} onRetry={retry} voice={voice} />
    </section>
  );
}

export function NextRunTool({ voice }: { voice: Voice }) {
  return (
    hasNextRun(voice) && (
      <HeadTool icon={<EyeIcon />} name={NEXT_RUN_NAME}>
        <NextRunTray voice={voice} />
      </HeadTool>
    )
  );
}
