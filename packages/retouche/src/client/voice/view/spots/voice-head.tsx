import { BACK_TO_OVERRIDES_NAME, type Crumb } from "../../../panel/panel-head";
import { HistoryIcon, SlidersIcon } from "../../../shell/icons";
import type { VoiceSpot } from "../../../use-layer-navigation";
import { PHASE_TRAITS, type Voice } from "../../voice";
import { NEW_SESSION_NAME } from "../session-actions";

export const HISTORY_NAME = "History";
export const SETTINGS_NAME = "Settings";
export const BACK_TO_SESSION_NAME = "Back to the session";

const SESSION_DAY = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  month: "short",
});

const SPOT_TITLES: Record<Exclude<VoiceSpot, "session">, string> = {
  history: HISTORY_NAME,
  settings: SETTINGS_NAME,
};

export function shownSpot(spot: VoiceSpot, voice: Voice): VoiceSpot {
  const isUnderway = PHASE_TRAITS[voice.phase].isUnderway;
  return spot === "history" && isUnderway ? "session" : spot;
}

export function VoiceTitle({ spot, voice }: { spot: VoiceSpot; voice: Voice }) {
  if (spot !== "session") {
    return SPOT_TITLES[spot];
  }
  const { session } = voice;
  if (session === null || session.passages.length === 0) {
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
  if (spot !== "session") {
    return null;
  }
  return (
    <span className="dt-crumb-tools">
      {!PHASE_TRAITS[voice.phase].isUnderway && (
        <button
          aria-label={HISTORY_NAME}
          className="icon-btn"
          onClick={() => {
            onSpot("history");
          }}
          title={HISTORY_NAME}
          type="button"
        >
          <HistoryIcon />
        </button>
      )}
      <button
        aria-label={SETTINGS_NAME}
        className="icon-btn"
        onClick={() => {
          onSpot("settings");
        }}
        title={SETTINGS_NAME}
        type="button"
      >
        <SlidersIcon />
      </button>
    </span>
  );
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
    back: {
      name: spot === "session" ? BACK_TO_OVERRIDES_NAME : BACK_TO_SESSION_NAME,
      onBack,
    },
    isError: false,
    stepper: null,
    title: <VoiceTitle spot={spot} voice={voice} />,
    tools: <VoiceHeadTools onSpot={onSpot} spot={spot} voice={voice} />,
  };
}
