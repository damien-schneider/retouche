import type { ReactNode } from "react";

import type { Crumb } from "../../../panel/panel-head";
import { HistoryIcon } from "../../../shell/icons";
import type { VoiceSpot } from "../../../use-layer-navigation";
import { PHASE_TRAITS, type Recorder } from "../../voice";
import { dayAndTime, useNow } from "../history/time-ago";

export const NEW_SESSION_NAME = "New session";
export const SESSIONS_NAME = "Sessions";
export const BACK_TO_SESSION_NAME = "Back to the session";
export const BACK_TO_START_NAME = "Back to start";

export function shownSpot(spot: VoiceSpot, voice: Recorder): VoiceSpot {
  const isUnderway = PHASE_TRAITS[voice.phase].isUnderway;
  return spot === "history" && isUnderway ? "session" : spot;
}

function hasSaid(voice: Recorder): boolean {
  return voice.session !== null && voice.session.passages.length > 0;
}

function VoiceTitle({ spot, voice }: { spot: VoiceSpot; voice: Recorder }) {
  if (spot === "history") {
    return SESSIONS_NAME;
  }
  const { session } = voice;
  if (session === null || !hasSaid(voice)) {
    return NEW_SESSION_NAME;
  }
  return <SessionDay at={session.startedAt} />;
}

function SessionDay({ at }: { at: number }) {
  const now = useNow();
  return (
    <time className="dt-voice-day" dateTime={new Date(at).toISOString()}>
      {dayAndTime(at, now)}
    </time>
  );
}

function VoiceHeadTools({
  onSpot,
  spot,
  tool,
  voice,
}: {
  onSpot: (spot: VoiceSpot) => void;
  spot: VoiceSpot;
  tool: ReactNode;
  voice: Recorder;
}) {
  if (spot !== "session") {
    return null;
  }
  const { phase } = voice;
  // The start screen spells Sessions out; inside a session the icon stands alone beside the date.
  const isNamed = !hasSaid(voice);
  return (
    <span className="dt-crumb-tools">
      {!PHASE_TRAITS[phase].isUnderway && (
        <button
          aria-label={SESSIONS_NAME}
          className={isNamed ? "dt-voice-picker" : "icon-btn"}
          onClick={() => {
            onSpot("history");
          }}
          title={SESSIONS_NAME}
          type="button"
        >
          <HistoryIcon />
          {isNamed && (
            <span className="dt-voice-picker-label">{SESSIONS_NAME}</span>
          )}
        </button>
      )}
      {tool}
    </span>
  );
}

function startBack(
  voice: Recorder,
  onSpot: (spot: VoiceSpot) => void
): Crumb["back"] {
  if (!hasSaid(voice) || PHASE_TRAITS[voice.phase].isUnderway) {
    return null;
  }
  return {
    name: BACK_TO_START_NAME,
    onBack: () => {
      voice.actions.newSession();
      onSpot("session");
    },
  };
}

export function voiceCrumb(options: {
  onBack: () => void;
  onSpot: (spot: VoiceSpot) => void;
  spot: VoiceSpot;
  /** Shown beside Sessions while the session is. */
  tool: ReactNode;
  voice: Recorder;
}): Crumb {
  const { onBack, onSpot, tool, voice } = options;
  const spot = shownSpot(options.spot, voice);
  return {
    back:
      spot === "session"
        ? startBack(voice, onSpot)
        : { name: BACK_TO_SESSION_NAME, onBack },
    isError: false,
    stepper: null,
    tab: "session",
    title: <VoiceTitle spot={spot} voice={voice} />,
    tools: (
      <VoiceHeadTools onSpot={onSpot} spot={spot} tool={tool} voice={voice} />
    ),
  };
}
