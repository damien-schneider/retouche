import type { ReactNode } from "react";

import { warmCapture } from "../record/screens/snapdom-capture";
import type { RecorderPhase } from "../voice";
import { stickToBottom } from "./stick-to-bottom";

export const CONVERSATION_NAME = "Conversation";

const PHASE_NEWS: Record<RecorderPhase, string | null> = {
  idle: null,
  paused: "Recording paused",
  recording: "Recording",
  starting: "Starting the microphone",
};

/** A session under its copy button, or the screen that starts one. */
export function SessionFrame({
  children,
  copy,
  news,
  phase,
  start,
}: {
  children: ReactNode;
  copy: ReactNode;
  /** Read out while nothing records. */
  news: string;
  phase: RecorderPhase;
  /** Null once there is a session to show. */
  start: ReactNode | null;
}) {
  return (
    <div className="dt-voice" ref={warmCapture}>
      <p aria-live="polite" className="dt-sr-only">
        {PHASE_NEWS[phase] ?? news}
      </p>
      {start ?? (
        <>
          {copy}
          <div className="dt-voice-session" ref={stickToBottom}>
            {children}
          </div>
        </>
      )}
    </div>
  );
}
