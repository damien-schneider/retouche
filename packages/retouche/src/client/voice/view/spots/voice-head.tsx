import type { Crumb } from "../../../panel/panel-head";
import { EyeIcon, HistoryIcon, LinkIcon } from "../../../shell/icons";
import type { VoiceSpot } from "../../../use-layer-navigation";
import {
  FOLLOW_GROUP_NAME,
  FOLLOWING_NAME,
  FollowTray,
} from "../../follow/follow-tray";
import { PHASE_TRAITS, type Voice } from "../../voice";
import { dayAndTime, useNow } from "../history/time-ago";
import { hasNextRun, NEXT_RUN_NAME, NextRunTray } from "../sent/next-run";
import { NEW_SESSION_NAME } from "../session-actions";
import { showsStart } from "../start/voice-start";
import { HeadTool } from "./head-tool";

export const SESSIONS_NAME = "Sessions";
export const BACK_TO_SESSION_NAME = "Back to the session";
export const BACK_TO_START_NAME = "Back to start";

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
  const { follow, followed, phase } = voice;
  return (
    <span className="dt-crumb-tools">
      {!PHASE_TRAITS[phase].isUnderway && (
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
      )}
      {hasNextRun(voice) && (
        <HeadTool icon={<EyeIcon />} name={NEXT_RUN_NAME} status={null}>
          <NextRunTray voice={voice} />
        </HeadTool>
      )}
      {follow !== null && !showsStart(voice) && (
        <HeadTool
          icon={<LinkIcon />}
          name={FOLLOW_GROUP_NAME}
          status={followed.isFollowing ? FOLLOWING_NAME : null}
        >
          <FollowTray setup={follow} voice={voice} />
        </HeadTool>
      )}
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
