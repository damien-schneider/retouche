import { useId } from "react";

import { MicIcon, PauseIcon, ResumeIcon } from "../../../shell/icons";
import type { Voice } from "../../voice";
import { Timer } from "../live/live-values";
import { isBlocker, StartReason } from "../voice-problem";
import { EdgeGlow } from "./glow/edge-glow";

export const START_NAME = "Start recording";
export const RECORD_MORE_NAME = "Record more";
export const STOP_NAME = "Stop recording";
export const PAUSE_NAME = "Pause";
export const RESUME_NAME = "Resume";

interface RecordFace {
  action: () => void;
  isBlocked: boolean;
  name: string;
}

function faceOf(voice: Voice): RecordFace {
  const { actions, phase, problem, session } = voice;
  if (phase !== "idle") {
    return { action: actions.stop, isBlocked: false, name: STOP_NAME };
  }
  if ((session?.passages.length ?? 0) > 0) {
    return { action: actions.resume, isBlocked: false, name: RECORD_MORE_NAME };
  }
  return {
    action: actions.start,
    isBlocked: problem !== null && isBlocker(problem),
    name: START_NAME,
  };
}

function PauseButton({ voice }: { voice: Voice }) {
  const { actions, phase } = voice;
  const isPaused = phase === "paused";
  const name = isPaused ? RESUME_NAME : PAUSE_NAME;
  return (
    <button
      aria-label={name}
      className="icon-btn"
      disabled={phase === "starting"}
      onClick={isPaused ? actions.resume : actions.pause}
      title={name}
      type="button"
    >
      {isPaused ? <ResumeIcon /> : <PauseIcon />}
    </button>
  );
}

export function VoiceComposer({ voice }: { voice: Voice }) {
  const reasonId = useId();
  const { feed, phase, problem } = voice;
  const isLive = phase !== "idle";
  const face = faceOf(voice);
  const isReasoned = face.name === START_NAME && problem !== null;
  return (
    <div
      aria-label="Recorder"
      className="dt-voice-composer"
      data-phase={phase}
      role="group"
    >
      <EdgeGlow feed={feed} isOn={isLive && phase !== "paused"} />
      {isReasoned && <StartReason id={reasonId} problem={problem} />}
      <div className="dt-voice-composer-row">
        <span className="dt-voice-composer-clock">
          {isLive && <span className="dt-voice-composer-dot" />}
          {isLive && <Timer feed={feed} />}
        </span>
        <button
          aria-describedby={isReasoned ? reasonId : undefined}
          aria-label={face.name}
          className={
            isLive ? "dt-voice-orb dt-voice-live-stop" : "dt-voice-orb"
          }
          disabled={face.isBlocked}
          onClick={face.action}
          title={face.name}
          type="button"
        >
          <span aria-hidden="true" className="dt-voice-orb-blob" />
          <MicIcon />
          <span aria-hidden="true" className="dt-voice-orb-stop" />
        </button>
        <span className="dt-voice-composer-end">
          {isLive && <PauseButton voice={voice} />}
        </span>
      </div>
    </div>
  );
}
