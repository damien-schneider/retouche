import type { SpokenMoment } from "../../../voice/spoken-timeline";
import type { ScreenRecording } from "./recorded";
import type { Frame, Place, Pointed, Said, Selected } from "./recording-events";

/** Something pointed at, from when the pointer came to when it left. */
export interface PointedMoment extends SpokenMoment {
  /** What a click led to, once pictured. */
  afterClick: { line: number; picture: string } | null;
  colors: string[];
  isOver: boolean;
  /** Where it is in the recording, counted in events. */
  line: number;
  /** File names, the window first. */
  pictures: string[];
  pointed: Pointed;
  /** What the first picture shows of the screen. */
  windowFrame: Frame | null;
}

export interface Sentence {
  line: number;
  said: Said;
}

export interface Selection {
  /** Nothing replaced it nor cleared it since. */
  isCurrent: boolean;
  line: number;
  selected: Selected;
}

interface Focus {
  atMs: number;
  place: Place;
}

/** A recording told by what happened in it, rather than event by event. */
export interface RecordingStory {
  focuses: Focus[];
  isSpeaking: boolean;
  lastMs: number;
  moments: PointedMoment[];
  selections: Selection[];
  sentences: Sentence[];
}

function lastTime({ events }: ScreenRecording): number {
  const times = events.map((event) => {
    if (event.type === "said") {
      return event.endMs;
    }
    return "atMs" in event ? event.atMs : 0;
  });
  return Math.max(0, ...times);
}

function pointedMoments(
  { events }: ScreenRecording,
  lastMs: number
): PointedMoment[] {
  const moments = new Map<string, PointedMoment>();
  for (const [line, event] of events.entries()) {
    if (event.type === "pointed") {
      moments.set(event.id, {
        afterClick: null,
        atMs: event.atMs,
        colors: [],
        durationMs: lastMs - event.atMs,
        id: event.id,
        isOver: false,
        kind: "point",
        line,
        pictures: [],
        pointed: event,
        windowFrame: null,
      });
    } else if ("moment" in event) {
      const moment = moments.get(event.moment);
      if (moment !== undefined) {
        moments.set(event.moment, {
          ...moment,
          ...changeTo(moment, event, line),
        });
      }
    }
  }
  return [...moments.values()];
}

type MomentEvent = Extract<
  ScreenRecording["events"][number],
  { moment: string }
>;

function changeTo(
  { atMs }: PointedMoment,
  event: MomentEvent,
  line: number
): Partial<PointedMoment> {
  if (event.type === "clicked") {
    return { kind: "click" };
  }
  if (event.type === "left") {
    return { durationMs: event.atMs - atMs, isOver: true };
  }
  if (event.type === "resulted") {
    return { afterClick: { line, picture: event.picture } };
  }
  const { colors = [], screen, window, windowFrame = null } = event;
  return {
    colors,
    pictures: screen === undefined ? [window] : [window, screen],
    windowFrame,
  };
}

function selections({ events }: ScreenRecording): Selection[] {
  const last = events.findLastIndex(
    ({ type }) => type === "selected" || type === "deselected"
  );
  return [...events.entries()].flatMap(([line, event]) =>
    event.type === "selected"
      ? [{ isCurrent: line === last, line, selected: event }]
      : []
  );
}

export function recordingStory(recording: ScreenRecording): RecordingStory {
  const lastMs = lastTime(recording);
  const lines = [...recording.events.entries()];
  const lastHeard = recording.events.findLast(
    ({ type }) => type === "speaking" || type === "quiet" || type === "said"
  );
  return {
    focuses: recording.events.flatMap((event) =>
      event.type === "focused" ? [{ atMs: event.atMs, place: event }] : []
    ),
    isSpeaking: recording.isLive && lastHeard?.type === "speaking",
    lastMs,
    moments: pointedMoments(recording, lastMs),
    selections: selections(recording),
    sentences: lines.flatMap(([line, event]) =>
      event.type === "said" ? [{ line, said: event }] : []
    ),
  };
}
