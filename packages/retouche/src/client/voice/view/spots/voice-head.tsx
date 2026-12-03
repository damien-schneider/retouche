import type { Crumb } from "../../../panel/panel-head";
import { HistoryIcon } from "../../../shell/icons";
import type { VoiceSpot } from "../../../use-layer-navigation";
import { PHASE_TRAITS, type Voice } from "../../voice";
import { NEW_SESSION_NAME } from "../session-actions";

export const SESSIONS_NAME = "Sessions";
export const BACK_TO_SESSION_NAME = "Back to the session";
export const BACK_TO_START_NAME = "Back to start";

const SESSION_DAY = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  month: "short",
});

export function shownSpot(spot: VoiceSpot, voice: Voice): VoiceSpot {
  const isUnderway = PHASE_TRAITS[voice.phase].isUnderway;
  return spot === "history" && isUnderway ? "session" : spot;
}

function hasSaid(voice: Voice): boolean {
  return voice.session !== null && voice.session.passages.length > 0;
}

export function VoiceTitle({ spot, voice }: { spot: VoiceSpot; voice: Voice }) {
  if (spot === "history") {
    return SESSIONS_NAME;
  }
  const { session } = voice;
  if (session === null || !hasSaid(voice)) {
    return NEW_SESSION_NAME;
  }
  return (
    <time dateTime={new Date(session.startedAt).toISOString()}>
      {SESSION_DAY.format(session.startedAt)}
    </time>
  );
}

export function VoiceHeadTools({
  onSpot,
  spot,
  voice,
}: {
  onSpot: (spot: VoiceSpot) => void;
  spot: VoiceSpot;
  voice: Voice;
}) {
  if (spot !== "session" || PHASE_TRAITS[voice.phase].isUnderway) {
    return null;
  }
  return (
    <span className="dt-crumb-tools">
      <button
        className="dt-voice-picker"
        onClick={() => {
          onSpot("history");
        }}
        type="button"
      >
        <HistoryIcon />
        <span className="dt-voice-picker-label">{SESSIONS_NAME}</span>
      </button>
    </span>
  );
}

function startBack(
  voice: Voice,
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
  voice: Voice;
}): Crumb {
  const { onBack, onSpot, voice } = options;
  const spot = shownSpot(options.spot, voice);
  return {
    back:
      spot === "session"
        ? startBack(voice, onSpot)
        : { name: BACK_TO_SESSION_NAME, onBack },
    isError: false,
    stepper: null,
    title: <VoiceTitle spot={spot} voice={voice} />,
    tools: <VoiceHeadTools onSpot={onSpot} spot={spot} voice={voice} />,
  };
}
