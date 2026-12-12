import { type RefObject, useEffect, useRef } from "react";

import { reviewItems } from "../../voice/review-items";
import { presence } from "../motion/presence";
import { claimLostFocus } from "../shell/focused-element";
import { MicIcon, ResumeIcon, StopIcon } from "../shell/icons";
import { RESUME_NAME, STOP_NAME } from "./view/composer/voice-composer";
import { counted } from "./view/counted";
import { BarCaption } from "./view/live/live-caption";
import { LevelMeter, Timer } from "./view/live/live-values";
import { PHASE_TRAITS, type RecorderPhase, type Voice } from "./voice";

export const SESSION_NAME = "Voice session";
const SESSION_HINT = `${SESSION_NAME}: talk through the page as you point at it`;

interface ToggleProps {
  isPlaceShown: boolean;
  onOpen: () => void;
  place: "bar" | "panel";
  voice: Voice;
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

function needsAttention(voice: Voice): boolean {
  return voice.problem !== null && !voice.isBlocked;
}

function BarIdleFace({ count, voice }: { count: number; voice: Voice }) {
  const isAlerting = needsAttention(voice);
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

function BarLiveFace({ voice }: { voice: Voice }) {
  return (
    <>
      <span aria-hidden="true" className="dt-voice-rec" />
      <Timer feed={voice.feed} />
      <LevelMeter feed={voice.feed} />
      <BarCaption feed={voice.feed} />
    </>
  );
}

/* The tab reads the same in both views, so switching views never resizes the switch. The clock and stop live in the session view. */
function PanelFace({ isTab, voice }: { isTab: boolean; voice: Voice }) {
  const isRecorderOn = TOGGLE_LOOKS[voice.phase].face !== "idle";
  const isAlerting = !(isTab || isRecorderOn) && needsAttention(voice);
  return (
    <>
      {isRecorderOn && <span aria-hidden="true" className="dt-voice-rec" />}
      <span className="dt-voice-label">Session</span>
      {isAlerting && <span className="dt-voice-alert" ref={presence} />}
    </>
  );
}

function mainLabel(voice: Voice, count: number): string {
  const { phase } = voice;
  if (PHASE_TRAITS[phase].isUnderway) {
    return `${SESSION_NAME}: ${phase}`;
  }
  if (needsAttention(voice)) {
    return `${SESSION_NAME}: needs attention`;
  }
  return count > 0
    ? `${SESSION_NAME}: ${counted(count, "item")}`
    : SESSION_NAME;
}

function BarFace({ count, voice }: { count: number; voice: Voice }) {
  const { face } = TOGGLE_LOOKS[voice.phase];
  if (face === "idle") {
    return <BarIdleFace count={count} voice={voice} />;
  }
  return face === "paused" ? <PausedFace /> : <BarLiveFace voice={voice} />;
}

function MainButton({
  buttonRef,
  isPlaceShown,
  onOpen,
  place,
  voice,
}: ToggleProps & { buttonRef: RefObject<HTMLButtonElement | null> }) {
  const { phase, session } = voice;
  const isTab = place === "panel" && isPlaceShown;
  const count = session && place === "bar" ? reviewItems(session).length : 0;
  const label = mainLabel(voice, count);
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
        <PanelFace isTab={isTab} voice={voice} />
      ) : (
        <BarFace count={count} voice={voice} />
      )}
    </button>
  );
}

function LiveButtons({
  onOpen,
  voice,
}: Omit<ToggleProps, "isPlaceShown" | "place">) {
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

export function VoiceToggle(props: ToggleProps) {
  const { onOpen, place, voice } = props;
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

  if (!voice.isOffered) {
    return null;
  }
  return (
    <div
      className="dt-voice-toggle"
      data-live={face !== "idle"}
      data-phase={voice.phase}
      data-place={place}
    >
      <MainButton buttonRef={buttonRef} {...props} />
      {canStop && place === "bar" && (
        <LiveButtons onOpen={onOpen} voice={voice} />
      )}
    </div>
  );
}
