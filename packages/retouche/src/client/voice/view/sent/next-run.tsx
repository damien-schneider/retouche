import { useEffect } from "react";

import type { VoiceAnalysisPreview } from "../../../../protocol";
import { AlertIcon, RetryIcon } from "../../../shell/icons";
import { type ReviewCopy, useReviewCopy } from "../../feedback/use-review-copy";
import { PreviewText } from "../../follow/follow-tray";
import type { Voice } from "../../voice";
import { RETRY_NAME } from "../voice-problem";
import { type NextRunAnswer, useNextRun } from "./use-next-run";

export const NEXT_RUN_NAME = "What the next run sends";
export const COPY_INSTRUCTIONS_NAME = "Copy the instructions";
export const COPY_MATERIAL_NAME = "Copy the session text";

const COUNT = new Intl.NumberFormat();

function counted(count: number, noun: string): string {
  return `${COUNT.format(count)} ${count === 1 ? noun : `${noun}s`}`;
}

function SentShot({
  id,
  index,
  voice,
}: {
  id: string;
  index: number;
  voice: Voice;
}) {
  const url = voice.shotUrls.get(id);
  const missing = url === undefined ? id : null;
  const { loadShot } = voice.actions;

  useEffect(() => {
    if (missing !== null) {
      void loadShot(missing);
    }
  }, [loadShot, missing]);

  return (
    <li>
      {url !== undefined && (
        <img alt={`Screenshot ${index + 1}`} decoding="async" src={url} />
      )}
    </li>
  );
}

function SentPreview({
  copier,
  preview,
  voice,
}: {
  copier: ReviewCopy;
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
        <span>~{counted(textTokens, "token")} of text, estimated</span>
      </p>
      {images.length > 0 && (
        <ul className="dt-voice-sent-shots">
          {images.map((id, index) => (
            <SentShot id={id} index={index} key={id} voice={voice} />
          ))}
        </ul>
      )}
      <PreviewText
        copy={{ copier, label: COPY_INSTRUCTIONS_NAME }}
        label="Instructions"
        text={system}
      />
      <PreviewText
        copy={{ copier, label: COPY_MATERIAL_NAME }}
        label="Session"
        text={material}
      />
    </>
  );
}

function SentBody({
  answer,
  copier,
  isBusy,
  onRetry,
  voice,
}: {
  answer: NextRunAnswer | null;
  copier: ReviewCopy;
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
        <p className="dt-error">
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
  return <SentPreview copier={copier} preview={answer.preview} voice={voice} />;
}

export function hasNextRun({ agents, analysis, session }: Voice): boolean {
  return (
    agents !== null &&
    agents.length > 0 &&
    analysis.kind !== "running" &&
    session !== null &&
    session.passages.length > 0
  );
}

export function NextRunTray({ voice }: { voice: Voice }) {
  const { answer, isBusy, ref, retry } = useNextRun(voice);
  const copier = useReviewCopy(voice);
  return (
    <section
      aria-busy={isBusy}
      aria-label={NEXT_RUN_NAME}
      className="dt-voice-sent-body"
      data-busy={isBusy}
      ref={ref}
    >
      <SentBody
        answer={answer}
        copier={copier}
        isBusy={isBusy}
        onRetry={retry}
        voice={voice}
      />
    </section>
  );
}
