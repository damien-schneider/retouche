import { type ReactNode, useId } from "react";

import { InfoTip } from "../settings/info-tip";
import { StartPicture } from "./start-picture";

export const KEEPS_NAME = "What the session keeps";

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

export function VoiceStart({ children }: { children: ReactNode }) {
  return (
    <div className="dt-voice-start">
      {children}
      <div className="dt-voice-empty">
        <StartPicture />
        <SessionKeeps />
      </div>
    </div>
  );
}
