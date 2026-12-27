import { type ReactNode, useId } from "react";

import { InfoTip } from "../../../shell/info-tip";
import { PHASE_TRAITS, type Recorder } from "../../voice";
import { StartPicture } from "./start-picture";

export const KEEPS_NAME = "What the session keeps";

export interface Keeps {
  /** Behind the icon beside `place`. */
  detail: string;
  items: readonly string[];
  /** Where it all goes. */
  place: string;
}

export function showsStart({
  phase,
  session,
}: Pick<Recorder, "phase" | "session">): boolean {
  const hasPassages = (session?.passages.length ?? 0) > 0;
  return !PHASE_TRAITS[phase].isUnderway && !hasPassages;
}

function SessionKeeps({ keeps: { detail, items, place } }: { keeps: Keeps }) {
  const tipId = useId();
  return (
    <div className="dt-voice-keeps">
      <ul aria-describedby={tipId} aria-label={KEEPS_NAME}>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p className="dt-voice-kept">
        {place}
        <InfoTip about="where the session is kept" id={tipId}>
          {detail}
        </InfoTip>
      </p>
    </div>
  );
}

export function VoiceStart({
  keeps,
  note,
}: {
  keeps: Keeps;
  note?: ReactNode;
}) {
  return (
    <div className="dt-voice-start">
      <div className="dt-voice-empty">
        <StartPicture />
        {note}
        <SessionKeeps keeps={keeps} />
      </div>
    </div>
  );
}
