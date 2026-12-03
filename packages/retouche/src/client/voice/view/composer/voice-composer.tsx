import { useId } from "react";

import { hoverTarget } from "../../../shell/hover-target";
import { MicIcon, PauseIcon, ResumeIcon } from "../../../shell/icons";
import { primeWave } from "../../page/wave/wave-page";
import { PHASE_TRAITS, type RecorderPhase, type Voice } from "../../voice";
import { Timer } from "../live/live-values";
import { isBlocker, StartReason } from "../voice-problem";
import { EdgeGlow } from "./glow/edge-glow";
import {
  closesOnEscape,
  ComposerTray,
  SettingsButton,
  TrayButton,
  useTrays,
} from "./pickers/composer-tray";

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

type SideButton = "pause" | "resume" | "waiting";

const primedOnIntent = (isStart: boolean) =>
  hoverTarget((isHovered) => {
    if (isStart && isHovered) {
      primeWave();
    }
  });

interface ComposerLook {
  isGlowing: boolean;
  side: SideButton | null;
}

const COMPOSER_LOOKS: Record<RecorderPhase, ComposerLook> = {
  idle: { isGlowing: false, side: null },
  paused: { isGlowing: false, side: "resume" },
  recording: { isGlowing: true, side: "pause" },
  starting: { isGlowing: true, side: "waiting" },
};

function faceOf(voice: Voice): RecordFace {
  const { actions, phase, problem, session } = voice;
  if (PHASE_TRAITS[phase].isUnderway) {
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

function SideButtonView({ side, voice }: { side: SideButton; voice: Voice }) {
  const { actions } = voice;
  const isResume = side === "resume";
  const name = isResume ? RESUME_NAME : PAUSE_NAME;
  return (
    <button
      aria-label={name}
      className="icon-btn"
      disabled={side === "waiting"}
      onClick={isResume ? actions.resume : actions.pause}
      {...primedOnIntent(isResume)}
      title={name}
      type="button"
    >
      {isResume ? <ResumeIcon /> : <PauseIcon />}
    </button>
  );
}

function LiveClock({ voice }: { voice: Voice }) {
  return (
    <span className="dt-voice-composer-clock">
      <span className="dt-voice-composer-dot" />
      <Timer feed={voice.feed} />
    </span>
  );
}

interface OrbOptions {
  face: RecordFace;
  isLive: boolean;
  reasonId: string | undefined;
}

function OrbButton({ face, isLive, reasonId }: OrbOptions) {
  return (
    <button
      aria-describedby={reasonId}
      aria-label={face.name}
      className={isLive ? "dt-voice-orb dt-voice-live-stop" : "dt-voice-orb"}
      disabled={face.isBlocked}
      onClick={face.action}
      title={face.name}
      {...primedOnIntent(!isLive)}
      type="button"
    >
      <span aria-hidden="true" className="dt-voice-orb-blob" />
      <MicIcon />
      <span aria-hidden="true" className="dt-voice-orb-stop" />
    </button>
  );
}

export function VoiceComposer({ voice }: { voice: Voice }) {
  const reasonId = useId();
  const { agents, feed, phase, problem } = voice;
  const isLive = PHASE_TRAITS[phase].isUnderway;
  const trays = useTrays(isLive);
  const { isGlowing, side } = COMPOSER_LOOKS[phase];
  const face = faceOf(voice);
  const isReasoned = face.name === START_NAME && problem !== null;
  return (
    <div
      aria-label="Recorder"
      className="dt-voice-composer"
      data-phase={phase}
      ref={closesOnEscape(trays)}
      role="group"
    >
      <EdgeGlow feed={feed} isOn={isGlowing} />
      <ComposerTray trays={trays} voice={voice} />
      {isReasoned && <StartReason id={reasonId} problem={problem} />}
      <div className="dt-voice-composer-row">
        <span className="dt-voice-composer-start">
          <SettingsButton
            buttonRef={trays.buttons.settings}
            isOpen={trays.open === "settings"}
            onToggle={() => {
              trays.toggle("settings");
            }}
          />
          {isLive ? (
            <LiveClock voice={voice} />
          ) : (
            <TrayButton id="listening" trays={trays} voice={voice} />
          )}
        </span>
        <OrbButton
          face={face}
          isLive={isLive}
          reasonId={isReasoned ? reasonId : undefined}
        />
        <span className="dt-voice-composer-end">
          {side !== null && <SideButtonView side={side} voice={voice} />}
          {!isLive && agents !== null && (
            <TrayButton id="writer" trays={trays} voice={voice} />
          )}
        </span>
      </div>
    </div>
  );
}
