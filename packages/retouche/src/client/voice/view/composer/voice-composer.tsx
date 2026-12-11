import { useId } from "react";

import { hoverTarget } from "../../../shell/hover-target";
import { OrbMicIcon, PauseIcon, ResumeIcon } from "../../../shell/icons";
import { primeWave } from "../../page/wave/wave-page";
import {
  PHASE_TRAITS,
  type RecorderPhase,
  type Voice,
  type VoiceFeed,
} from "../../voice";
import { Timer } from "../live/live-values";
import { closesOnEscape } from "../tray-dismiss";
import { ProblemReason } from "../voice-problem";
import { EdgeGlow } from "./glow/edge-glow";
import { OrbBall } from "./orb/orb-ball";
import {
  ComposerTrays,
  isOffered,
  TrayButton,
  type Trays,
  useRemedyTray,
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
  const { actions, isBlocked, phase, session } = voice;
  if (PHASE_TRAITS[phase].isUnderway) {
    return { action: actions.stop, isBlocked: false, name: STOP_NAME };
  }
  if ((session?.passages.length ?? 0) > 0) {
    return { action: actions.resume, isBlocked, name: RECORD_MORE_NAME };
  }
  return { action: actions.start, isBlocked, name: START_NAME };
}

// Alone on its side, Pause carries its name; beside the listening picker it is an icon.
function SideButtonView({
  isNamed,
  side,
  voice,
}: {
  isNamed: boolean;
  side: SideButton;
  voice: Voice;
}) {
  const { actions } = voice;
  const isResume = side === "resume";
  const name = isResume ? RESUME_NAME : PAUSE_NAME;
  return (
    <button
      aria-label={name}
      className={isNamed ? "dt-voice-picker" : "icon-btn"}
      disabled={side === "waiting" || (isResume && voice.isBlocked)}
      onClick={isResume ? actions.resume : actions.pause}
      {...primedOnIntent(isResume)}
      title={name}
      type="button"
    >
      {isResume ? <ResumeIcon /> : <PauseIcon />}
      {isNamed && <span className="dt-voice-picker-label">{name}</span>}
    </button>
  );
}

interface OrbOptions {
  face: RecordFace;
  feed: VoiceFeed;
  isLive: boolean;
  reasonId: string | undefined;
}

// While recording, the time sits in the notch under the stop square.
function OrbButton({ face, feed, isLive, reasonId }: OrbOptions) {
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
      <OrbBall />
      <OrbMicIcon />
      <span aria-hidden="true" className="dt-voice-orb-stop" />
      <span aria-hidden="true" className="dt-voice-orb-time">
        <Timer feed={feed} />
      </span>
    </button>
  );
}

interface ComposerRowProps {
  reasonId: string;
  trays: Trays;
  voice: Voice;
}

// Keeps the closed dock hugging the controls bar as it changes. The first fit lands unanimated; later ones glide.
function hugsControls(row: HTMLDivElement | null) {
  const bar = row?.querySelector<HTMLElement>(".dt-voice-composer-bar");
  if (!(row && bar) || typeof ResizeObserver === "undefined") {
    return;
  }
  const observer = new ResizeObserver(() => {
    const slack = (row.clientWidth - bar.offsetWidth) / 2;
    row.style.setProperty("--dock-fit", `${slack}px`);
    if (row.dataset.fitted === undefined) {
      requestAnimationFrame(() => {
        row.dataset.fitted = "true";
      });
    }
  });
  observer.observe(row);
  observer.observe(bar);
  return () => {
    observer.disconnect();
  };
}

function ComposerRow({ reasonId, trays, voice }: ComposerRowProps) {
  const { feed, phase, problem } = voice;
  const { side } = COMPOSER_LOOKS[phase];
  const isListening = isOffered("listening", voice);
  return (
    <div className="dt-voice-composer-row" ref={hugsControls}>
      <span aria-hidden="true" className="dt-voice-dock">
        <span className="dt-voice-dock-fill" />
      </span>
      <div className="dt-voice-composer-bar">
        <span className="dt-voice-composer-start">
          {side !== null && (
            <SideButtonView isNamed={!isListening} side={side} voice={voice} />
          )}
          {isListening && (
            <TrayButton id="listening" trays={trays} voice={voice} />
          )}
        </span>
        <OrbButton
          face={faceOf(voice)}
          feed={feed}
          isLive={PHASE_TRAITS[phase].isUnderway}
          reasonId={problem === null ? undefined : reasonId}
        />
        <span className="dt-voice-composer-end">
          {isOffered("writer", voice) && (
            <TrayButton id="writer" trays={trays} voice={voice} />
          )}
        </span>
      </div>
    </div>
  );
}

export function VoiceComposer({ voice }: { voice: Voice }) {
  const reasonId = useId();
  const { feed, phase } = voice;
  const trays = useTrays(voice);
  useRemedyTray(trays, voice);
  return (
    <div
      aria-label="Recorder"
      className="dt-voice-composer"
      data-phase={phase}
      ref={closesOnEscape(trays)}
      role="group"
    >
      <EdgeGlow feed={feed} isOn={COMPOSER_LOOKS[phase].isGlowing} />
      <ComposerTrays trays={trays} voice={voice}>
        <ComposerRow reasonId={reasonId} trays={trays} voice={voice} />
        <ProblemReason id={reasonId} voice={voice} />
      </ComposerTrays>
    </div>
  );
}
