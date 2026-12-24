import { clock, recordedMs } from "../../../clock";
import type { VoiceSession } from "../../../protocol";
import { terminalLine } from "./terminal-text";

const RECORDED_AT = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

/** Where and when `session` was recorded, how long it is and how much was asked. */
export function recordingLine(session: VoiceSession): string {
  const { origin, passages, startedAt } = session;
  const count = passages.length;
  return [
    `Recorded on ${terminalLine(origin)}`,
    RECORDED_AT.format(startedAt),
    clock(recordedMs(session)),
    `${count} request${count === 1 ? "" : "s"}`,
  ].join(" · ");
}
