import { z } from "zod";

import { failure, type RouteOutcome } from "../../json-response";
import {
  RECORDING_VERSION,
  type RecordingEvent,
  recordingEventSchema,
} from "./recording-events";

export interface ScreenRecording {
  /** The id of the first recording of its conversation, which may be deleted by now. */
  conversationId: string;
  events: RecordingEvent[];
  folder: string;
  /** The name of its folder: later recordings sort after. */
  id: string;
  isLive: boolean;
  startedAt: number;
}

const newerRecording = z.tuple(
  [
    z.object({
      type: z.literal("started"),
      version: z.number().gt(RECORDING_VERSION),
    }),
  ],
  z.unknown()
);

function eventsOf(text: string): RouteOutcome<RecordingEvent[]> {
  // The app can be in the middle of the last line.
  const lines = text.split("\n").slice(0, -1);
  const recorded: unknown = JSON.parse(`[${lines.join(",")}]`);
  if (newerRecording.safeParse(recorded).success) {
    return failure(
      "This recording comes from a newer Retouche app. Read it with `npx -y retouche-dev@latest look`.",
      409
    );
  }
  const events = z.array(recordingEventSchema).safeParse(recorded);
  return events.success
    ? { ok: true, value: events.data }
    : failure(
        `This recording can't be read:\n${z.prettifyError(events.error)}`,
        500
      );
}

/**
 * What the lines of an `events.jsonl` tell, or null until the app has written the first one.
 * Free of Node: the desktop app runs it too, through `seen/agent-view.ts`.
 */
export function recordedIn(
  text: string,
  {
    folder,
    id,
    isAlive,
  }: Pick<ScreenRecording, "folder" | "id"> & {
    isAlive: (pid: number) => boolean;
  }
): RouteOutcome<ScreenRecording | null> {
  const events = eventsOf(text);
  if (!events.ok) {
    return events;
  }
  const [started] = events.value;
  if (started?.type !== "started") {
    return { ok: true, value: null };
  }
  const isLive = events.value.at(-1)?.type !== "ended" && isAlive(started.pid);
  return {
    ok: true,
    value: {
      conversationId: started.continues ?? id,
      events: events.value,
      folder,
      id,
      isLive,
      startedAt: started.at,
    },
  };
}
