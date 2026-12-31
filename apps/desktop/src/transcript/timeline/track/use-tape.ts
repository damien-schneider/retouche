import { type RefCallback, useState } from "react";

import type { TimelineRow } from "../../reading/timeline";
import { followRows } from "./follow-rows";
import {
  type Aim,
  type Beat,
  beatsOf,
  type Pin,
  pinsOf,
  pointedAims,
  type RowPlace,
  type Tick,
  ticksOf,
} from "./tape";

/** The recording laid along its rows. */
export interface Tape {
  beats: Beat[];
  pins: Pin[];
  pointed: Aim[];
  ticks: Tick[];
}

interface LaidTape {
  /** For the list of the rows: the tape follows how tall each one is. */
  list: RefCallback<HTMLElement>;
  tape: Tape;
}

/** Apart from what is pointed at: an hour is thousands of lines, too many to lay again at every move. */
export function useTape(rows: TimelineRow[]): LaidTape {
  const [places, setPlaces] = useState<RowPlace[]>([]);
  const pins = pinsOf(rows, places);
  const beats = beatsOf(rows);
  const ticks = ticksOf(pins, beats);
  return {
    list: followRows(setPlaces),
    tape: { beats, pins, pointed: pointedAims(rows), ticks },
  };
}
