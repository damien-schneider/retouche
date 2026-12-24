import { type Ref, useId } from "react";

import { claimLostFocus } from "../../shell/focused-element";
import { MicIcon, PauseIcon, ResumeIcon, StopIcon } from "../../shell/icons";
import { Ticker } from "../../voice/view/live/live-caption";
import { LevelMeter, Timer } from "../../voice/view/live/live-values";
import type { VoiceFeed } from "../../voice/voice";
import type { Live } from "../live";
import { LiveProblemNote } from "./live-problem";

export const OPEN_NAME = "Record a change";
export const OPEN_ATTENTION_NAME = `${OPEN_NAME}, needs attention`;
export const BAR_NAME = "Recorder";
export const PAUSE_NAME = "Pause";
export const RESUME_NAME = "Resume";
export const STOP_NAME = "Stop";

export function OpenButton({
  needsAttention,
  onOpen,
  ref,
}: {
  needsAttention: boolean;
  onOpen: () => void;
  ref: Ref<HTMLButtonElement>;
}) {
  const name = needsAttention ? OPEN_ATTENTION_NAME : OPEN_NAME;
  return (
    <button
      aria-haspopup="dialog"
      aria-label={name}
      className="dt-live-open glass"
      onClick={onOpen}
      ref={ref}
      title={name}
      type="button"
    >
      <MicIcon />
      {needsAttention && <span className="dt-voice-alert" />}
    </button>
  );
}

function HearingFace({ feed }: { feed: VoiceFeed }) {
  return (
    <>
      <Timer feed={feed} />
      <LevelMeter feed={feed} />
      <Ticker feed={feed} idle="Point at it and say what to change" />
    </>
  );
}

function BarFace({ feed, phase }: Pick<Live, "feed" | "phase">) {
  if (phase === "recording") {
    return <HearingFace feed={feed} />;
  }
  if (phase === "starting") {
    return <span className="dt-live-wait">Waiting for the microphone…</span>;
  }
  return (
    <>
      <Timer feed={feed} />
      <span className="dt-live-wait">Paused</span>
    </>
  );
}

function PauseToggle({ live }: { live: Live }) {
  const { actions, isBlocked, phase } = live;
  return phase === "paused" ? (
    <button
      className="dt-btn"
      disabled={isBlocked}
      onClick={actions.resume}
      type="button"
    >
      <ResumeIcon />
      <span>{RESUME_NAME}</span>
    </button>
  ) : (
    <button
      aria-label={PAUSE_NAME}
      className="icon-btn"
      disabled={phase === "starting"}
      onClick={actions.pause}
      title={PAUSE_NAME}
      type="button"
    >
      <PauseIcon />
    </button>
  );
}

// The bar itself takes the focus the panel leaves behind, never a button: a Space meant for the
// page would press it.
export function RecordingBar({
  isFocusOurs,
  live,
  onStop,
}: {
  isFocusOurs: boolean;
  live: Live;
  onStop: () => void;
}) {
  const problemId = useId();
  const { feed, phase, problem } = live;
  return (
    <div
      aria-describedby={problem === null ? undefined : problemId}
      aria-label={BAR_NAME}
      className="dt-live-bar glass"
      data-phase={phase}
      ref={isFocusOurs ? claimLostFocus : undefined}
      role="group"
      tabIndex={-1}
    >
      {problem !== null && <LiveProblemNote id={problemId} problem={problem} />}
      <div className="dt-live-bar-row">
        <span aria-hidden="true" className="dt-voice-rec" />
        <BarFace feed={feed} phase={phase} />
        <span className="dt-live-bar-tools">
          <PauseToggle live={live} />
          <button
            className="dt-btn dt-live-stop"
            onClick={onStop}
            type="button"
          >
            <StopIcon />
            <span>{STOP_NAME}</span>
          </button>
        </span>
      </div>
    </div>
  );
}
