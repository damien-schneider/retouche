import type { FocusEvent, KeyboardEvent, PointerEvent } from "react";

import { duration } from "../../../ui/duration";
import {
  type Aim,
  type Beat,
  momentAt,
  msAt,
  nextBeat,
  type Tick,
  ticksIn,
  yAt,
} from "./tape";
import { TimeLabel } from "./time-label";
import type { Aiming } from "./use-aim";
import type { Tape } from "./use-tape";

interface VoiceTrackProps {
  aiming: Aiming;
  tape: Tape;
}

/** The recording from top to bottom: a line every few pixels, wide where a word is heard. */
export function VoiceTrack({ aiming, tape }: VoiceTrackProps) {
  const { aim, isSteered, point, steer } = aiming;
  const { beats, pins, pointed, ticks } = tape;

  function follow(event: PointerEvent<HTMLElement>): void {
    const { top } = event.currentTarget.getBoundingClientRect();
    const ms = msAt(pins, event.clientY - top);
    point(momentAt(ms, beats, pointed));
  }

  function step(event: KeyboardEvent<HTMLElement>): void {
    const beat = beatFor(event.key, beats, aim?.fromMs ?? null);
    if (beat) {
      event.preventDefault();
      steer(aimOf(beat));
    }
  }

  function start(event: FocusEvent<HTMLElement>): void {
    if (beats[0] && event.currentTarget.matches(":focus-visible")) {
      steer(aimOf(beats[0]));
    }
  }

  return (
    <div
      aria-label="Words by the time they were said"
      aria-orientation="vertical"
      aria-valuemax={Math.floor((beats.at(-1)?.fromMs ?? 0) / 1000)}
      aria-valuemin={0}
      aria-valuenow={Math.floor((aim?.fromMs ?? 0) / 1000)}
      aria-valuetext={spokenValue(beats, aim?.fromMs ?? 0)}
      className="group absolute inset-y-0 left-13 z-1 w-14 outline-none"
      onFocus={start}
      onKeyDown={step}
      onPointerMove={follow}
      onPointerOver={(event) => {
        event.stopPropagation();
      }}
      role="slider"
      tabIndex={beats.length > 0 ? 0 : -1}
    >
      <Lines aim={aim} ticks={ticks} />
      {aim && (
        <ReadingHead
          isSteered={isSteered}
          key={isSteered ? aim.fromMs : "pointed"}
          ms={aim.fromMs}
          y={yAt(pins, aim.fromMs)}
        />
      )}
    </div>
  );
}

/** What a screen reader says of where the track is: the word, then its time. */
function spokenValue(beats: Beat[], ms: number): string {
  const heard = beats.find(({ fromMs }) => fromMs === ms);
  const time = duration(ms / 1000);
  return heard ? `${heard.text} at ${time}` : time;
}

function aimOf({ fromMs, momentId, toMs }: Beat): Aim {
  return { fromMs, momentId, toMs };
}

function beatFor(
  key: string,
  beats: Beat[],
  ms: number | null
): Beat | undefined {
  switch (key) {
    case "ArrowDown":
    case "ArrowRight": {
      return nextBeat(beats, ms, 1);
    }
    case "ArrowLeft":
    case "ArrowUp": {
      return nextBeat(beats, ms, -1);
    }
    case "End": {
      return beats.at(-1);
    }
    case "Home": {
      return beats[0];
    }
    default: {
      return undefined;
    }
  }
}

function Lines({ aim, ticks }: { aim: Aim | null; ticks: Tick[] }) {
  return (
    <svg
      aria-hidden
      className="tape absolute size-full overflow-visible [shape-rendering:crispEdges]"
    >
      <path
        className="stroke-line"
        d={drawn(ticks.filter(({ isHeard }) => !isHeard))}
      />
      <path
        className="stroke-soft"
        d={drawn(ticks.filter(({ isHeard }) => isHeard))}
      />
      {aim && (
        <path className="stroke-pointed" d={drawn(ticksIn(ticks, aim))} />
      )}
    </svg>
  );
}

/** One path whatever the count: an hour is thousands of lines. */
function drawn(ticks: Tick[]): string {
  return ticks.map(({ width, y }) => `M0 ${y + 0.5}h${width}`).join("");
}

interface ReadingHeadProps {
  isSteered: boolean;
  ms: number;
  y: number;
}

/** The time of what is lit, over the times of the rows. */
function ReadingHead({ isSteered, ms, y }: ReadingHeadProps) {
  return (
    <div
      className="reading-head pointer-events-none absolute right-full mr-2 w-15 -translate-y-1/2 scroll-my-24 py-3"
      ref={isSteered ? keepInView : undefined}
      style={{ top: y }}
    >
      <TimeLabel
        className="text-pointed-text group-focus-visible:outline-pointed rounded-sm outline-offset-2 group-focus-visible:outline-2"
        ms={ms}
      />
    </div>
  );
}

function keepInView(head: HTMLElement | null): void {
  head?.scrollIntoView({ block: "nearest" });
}
