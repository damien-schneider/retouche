import { useSyncExternalStore } from "react";

import { clock } from "../../../../clock";
import type { VoiceFeed, VoiceLive } from "../../voice";

const METER_BARS = 5;

export function useLive<Value>(
  feed: VoiceFeed,
  pick: (live: VoiceLive) => Value
): Value {
  return useSyncExternalStore(feed.subscribe, () => pick(feed.read()));
}

interface ClockFigure {
  figure: string;
  // Counted from the right, so a new minute digit leaves the others in place.
  slot: number;
  was: string | undefined;
}

// The clock ticks a second at a time, so each figure it replaces is the previous second's; `was` is set only where the figure changed.
function changedFigures(seconds: number): ClockFigure[] {
  const now = clock(seconds * 1000);
  const before = seconds === 0 ? now : clock((seconds - 1) * 1000);
  return Array.from(now, (figure, index) => {
    const slot = now.length - 1 - index;
    const previous = before.at(-1 - slot) ?? "";
    return { figure, slot, was: previous === figure ? undefined : previous };
  });
}

// A changed figure mounts anew: it rises in as the one it replaces rises out.
export function Timer({ feed }: { feed: VoiceFeed }) {
  const seconds = useLive(feed, ({ elapsedMs }) =>
    Math.floor(elapsedMs / 1000)
  );
  return (
    <span className="dt-voice-clock">
      {changedFigures(seconds).map(({ figure, slot, was }) => (
        <span
          className="dt-voice-figure"
          data-was={was}
          key={`${slot}:${figure}`}
        >
          <span>{figure}</span>
        </span>
      ))}
    </span>
  );
}

export function LevelMeter({ feed }: { feed: VoiceFeed }) {
  const follow = (meter: HTMLSpanElement | null) => {
    if (!meter) {
      return;
    }
    const show = () => {
      meter.style.setProperty("--level", feed.read().level.toFixed(2));
    };
    show();
    return feed.subscribe(show);
  };
  return (
    <span aria-hidden="true" className="dt-voice-meter" ref={follow}>
      {Array.from({ length: METER_BARS }, (_, bar) => (
        <i key={bar} />
      ))}
    </span>
  );
}
