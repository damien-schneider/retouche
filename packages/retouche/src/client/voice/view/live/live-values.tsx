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

// `track` calls `show` with each new level and returns how to stop.
export function LevelBars({
  track,
}: {
  track: (show: (level: number) => void) => () => void;
}) {
  return (
    <span
      aria-hidden="true"
      className="dt-voice-meter"
      ref={(meter) =>
        meter
          ? track((level) => {
              meter.style.setProperty("--level", level.toFixed(2));
            })
          : undefined
      }
    >
      {Array.from({ length: METER_BARS }, (_, bar) => (
        <i key={bar} />
      ))}
    </span>
  );
}

function trackFeedLevel(
  feed: VoiceFeed,
  show: (level: number) => void
): () => void {
  const showLevel = () => {
    show(feed.read().level);
  };
  showLevel();
  return feed.subscribe(showLevel);
}

export function LevelMeter({ feed }: { feed: VoiceFeed }) {
  return <LevelBars track={(show) => trackFeedLevel(feed, show)} />;
}
