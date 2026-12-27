import { type RefObject, useEffect, useRef } from "react";

import { reviewItems } from "../../voice/review-items";
import { presence } from "../motion/presence";
import { claimLostFocus } from "../shell/focused-element";
import { MicIcon, ResumeIcon, StopIcon } from "../shell/icons";
import { RESUME_NAME, STOP_NAME } from "./view/composer/voice-composer";
import { counted } from "./view/counted";
import { BarCaption } from "./view/live/live-caption";
import { LevelMeter, Timer } from "./view/live/live-values";
import {
  hasNewProblem,
  PHASE_TRAITS,
  type Recorder,
  type RecorderPhase,
} from "./voice";

export const SESSION_NAME = "Voice session";
const SESSION_HINT = `${SESSION_NAME}: talk through the page as you point at it`;

interface ToggleProps {
  isAlerting: boolean;
  isPlaceShown: boolean;
  onOpen: () => void;
  place: "bar" | "panel";
  voice: Recorder;
}

interface ToggleLook {
  face: "idle" | "live" | "paused";
  isBusy: boolean;
}

const TOGGLE_LOOKS: Record<RecorderPhase, ToggleLook> = {
  idle: { face: "idle", isBusy: false },
  paused: { face: "paused", isBusy: false },
  recording: { face: "live", isBusy: false },
  starting: { face: "idle", isBusy: true },
};

function BarIdleFace({
  count,
  isAlerting,
}: {
  count: number;
  isAlerting: boolean;
}) {
  return (
    <>
      <MicIcon />
      {isAlerting && <span className="dt-voice-alert" ref={presence} />}
      {!isAlerting && count > 0 && (
        <span className="dt-count">
          <span key={count} ref={presence}>
            {count}
          </span>
        </span>
      )}
    </>
  );
}

function PausedFace() {
  return (
    <>
      <span aria-hidden="true" className="dt-voice-rec" />
      <span className="dt-voice-paused">Paused</span>
    </>
  );
}

function BarLiveFace({ feed }: Pick<Recorder, "feed">) {
  return (
    <>
      <span aria-hidden="true" className="dt-voice-rec" />
      <Timer feed={feed} />
      <LevelMeter feed={feed} />
      <BarCaption feed={feed} />
    </>
  );
}

/* The tab reads the same in both views, so switching views never resizes the switch. The clock and stop live in the session view. */
function PanelFace({
  isAlerting,
  isTab,
  phase,
}: {
  isAlerting: boolean;
  isTab: boolean;
  phase: RecorderPhase;
}) {
  const isRecorderOn = TOGGLE_LOOKS[phase].face !== "idle";
  return (
    <>
      {isRecorderOn && <span aria-hidden="true" className="dt-voice-rec" />}
      <span className="dt-voice-label">Session</span>
      {isAlerting && !(isTab || isRecorderOn) && (
        <span className="dt-voice-alert" ref={presence} />
      )}
    </>
  );
}

function mainLabel(
  phase: RecorderPhase,
  isAlerting: boolean,
  count: number
): string {
  if (PHASE_TRAITS[phase].isUnderway) {
    return `${SESSION_NAME}: ${phase}`;
  }
  if (isAlerting) {
    return `${SESSION_NAME}: needs attention`;
  }
  return count > 0
    ? `${SESSION_NAME}: ${counted(count, "item")}`
    : SESSION_NAME;
}

function BarFace({
  count,
  isAlerting,
  voice: { feed, phase },
}: Pick<ToggleProps, "isAlerting" | "voice"> & { count: number }) {
  const { face } = TOGGLE_LOOKS[phase];
  if (face === "idle") {
    return <BarIdleFace count={count} isAlerting={isAlerting} />;
  }
  return face === "paused" ? <PausedFace /> : <BarLiveFace feed={feed} />;
}

function MainButton({
  buttonRef,
  isAlerting,
  isPlaceShown,
  onOpen,
  place,
  voice,
}: ToggleProps & { buttonRef: RefObject<HTMLButtonElement | null> }) {
  const { phase, session } = voice;
  const isTab = place === "panel" && isPlaceShown;
  const count = session && place === "bar" ? reviewItems(session).length : 0;
  const label = mainLabel(phase, isAlerting, count);
  return (
    <button
      aria-busy={TOGGLE_LOOKS[phase].isBusy}
      aria-label={label}
      aria-pressed={place === "panel" ? isTab : undefined}
      className={
        place === "panel" ? "dt-tab dt-voice-main" : "icon-btn dt-voice-main"
      }
      onClick={onOpen}
      ref={buttonRef}
      title={label === SESSION_NAME ? SESSION_HINT : label}
      type="button"
    >
      {place === "panel" ? (
        <PanelFace isAlerting={isAlerting} isTab={isTab} phase={phase} />
      ) : (
        <BarFace count={count} isAlerting={isAlerting} voice={voice} />
      )}
    </button>
  );
}

function LiveButtons({ onOpen, voice }: Pick<ToggleProps, "onOpen" | "voice">) {
  const { actions, phase } = voice;
  return (
    <>
      {TOGGLE_LOOKS[phase].face === "paused" && (
        <button
          aria-label={RESUME_NAME}
          className="icon-btn"
          disabled={voice.isBlocked}
          onClick={actions.resume}
          ref={presence}
          title={RESUME_NAME}
          type="button"
        >
          <ResumeIcon />
        </button>
      )}
      <button
        aria-label={STOP_NAME}
        className="icon-btn dt-voice-stop"
        onClick={() => {
          actions.stop();
          onOpen();
        }}
        title={STOP_NAME}
        type="button"
      >
        <StopIcon />
      </button>
    </>
  );
}

export function VoiceToggle({
  isPlaceShown,
  onOpen,
  place,
  voice,
  isAlerting = hasNewProblem(voice),
}: Omit<ToggleProps, "isAlerting"> & {
  /** Whether the person has something to look at. A new problem of the recorder, unless told otherwise. */
  isAlerting?: boolean;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { face } = TOGGLE_LOOKS[voice.phase];
  const canStop = PHASE_TRAITS[voice.phase].isUnderway;
  const couldStop = useRef(canStop);

  useEffect(() => {
    if (couldStop.current && !canStop) {
      claimLostFocus(buttonRef.current);
    }
    couldStop.current = canStop;
  }, [canStop]);

  return (
    <div
      className="dt-voice-toggle"
      data-live={face !== "idle"}
      data-phase={voice.phase}
      data-place={place}
    >
      <MainButton
        buttonRef={buttonRef}
        isAlerting={isAlerting}
        isPlaceShown={isPlaceShown}
        onOpen={onOpen}
        place={place}
        voice={voice}
      />
      {canStop && place === "bar" && (
        <LiveButtons onOpen={onOpen} voice={voice} />
      )}
    </div>
  );
}
