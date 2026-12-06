import { useId } from "react";

import { FollowSection } from "../../follow/follow-tray";
import { PHASE_TRAITS, type Voice } from "../../voice";
import { InfoTip } from "../settings/info-tip";
import { StartPicture } from "./start-picture";

export const KEEPS_NAME = "What the session keeps";

export function showsStart({ phase, session }: Voice): boolean {
  const hasPassages = (session?.passages.length ?? 0) > 0;
  return !PHASE_TRAITS[phase].isUnderway && !hasPassages;
}

function SessionKeeps() {
  const tipId = useId();
  return (
    <div className="dt-voice-keeps">
      <ul aria-describedby={tipId} aria-label={KEEPS_NAME}>
        <li>What you say</li>
        <li>What you point at and click</li>
        <li>Screenshots of what you point at</li>
      </ul>
      <p className="dt-voice-kept">
        Kept on this computer
        <InfoTip about="where the session is kept" id={tipId}>
          Outside your project, until you delete it from Sessions.
        </InfoTip>
      </p>
    </div>
  );
}

export function VoiceStart({ voice }: { voice: Voice }) {
  return (
    <div className="dt-voice-start">
      <div className="dt-voice-empty">
        <StartPicture />
        <SessionKeeps />
      </div>
      {voice.follow !== null && (
        <FollowSection setup={voice.follow} voice={voice} />
      )}
    </div>
  );
}
