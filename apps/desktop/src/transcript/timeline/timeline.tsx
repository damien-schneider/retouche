import type { Viewed } from "../pictures/viewer";
import type { TimelineRow } from "../reading/timeline";
import { Passage } from "./passage";
import { PlaceLine } from "./place-line";
import { SelectionQuote } from "./selection-quote";
import type { Aim } from "./track/tape";
import { TimeLabel } from "./track/time-label";
import { useAim } from "./track/use-aim";
import { useTape } from "./track/use-tape";
import { VoiceTrack } from "./track/voice-track";

/** More than this many rows landing one after the other keep the person waiting. */
const TURNS = 12;

interface TimelineProps {
  isLive: boolean;
  onView: (viewed: Viewed) => void;
  /** The id of the recording, whose pictures it shows. */
  recording: string;
  rows: TimelineRow[];
}

/** One recording against its own clock. A pointer on a word, an element or the track lights all three. */
export function Timeline({ isLive, onView, recording, rows }: TimelineProps) {
  const { aiming, holder } = useAim();
  const { list, tape } = useTape(rows);
  return (
    <div className="relative" {...holder}>
      <VoiceTrack aiming={aiming} tape={tape} />
      <ol ref={list}>
        {rows.map((row, index) => (
          <Row
            aim={aimIn(row, aiming.aim)}
            key={row.id}
            onAim={aiming.point}
            onView={onView}
            recording={recording}
            row={row}
            turn={isLive ? 0 : Math.min(index, TURNS)}
          />
        ))}
      </ol>
    </div>
  );
}

/** Null for a row it doesn't light, which then isn't drawn again: an hour is hundreds of rows. */
function aimIn(row: TimelineRow, aim: Aim | null): Aim | null {
  if (aim === null || row.kind !== "passage") {
    return null;
  }
  const isPointed = row.pointed.some(
    ({ pointed }) => pointed.id === aim.momentId
  );
  const isSaid = row.atMs <= aim.fromMs && aim.toMs <= row.span.toMs;
  return isPointed || isSaid ? aim : null;
}

/** A longer silence is a wider gap, but a minute of it never pushes the next words out of view. */
function gapHeight(gapMs: number): number {
  return 12 + 11 * Math.log2(1 + gapMs / 1000);
}

interface RowProps {
  aim: Aim | null;
  onAim: (aim: Aim) => void;
  onView: (viewed: Viewed) => void;
  recording: string;
  row: TimelineRow;
  /** How many rows land before it. */
  turn: number;
}

function Row(props: RowProps) {
  const { row, turn } = props;
  return (
    <li
      className="row relative pl-31"
      style={{ "--turn": turn, marginTop: gapHeight(row.gapMs) }}
    >
      {row.kind !== "place" && (
        <TimeLabel className="absolute -left-4 w-15" ms={row.atMs} />
      )}
      <Shown {...props} />
    </li>
  );
}

function Shown({ aim, onAim, onView, recording, row }: RowProps) {
  switch (row.kind) {
    case "passage": {
      return (
        <Passage
          aim={aim}
          onAim={onAim}
          onView={onView}
          passage={row}
          recording={recording}
        />
      );
    }
    case "place": {
      return <PlaceLine place={row.place} />;
    }
    case "selection": {
      return <SelectionQuote selected={row.selected} />;
    }
  }
}
