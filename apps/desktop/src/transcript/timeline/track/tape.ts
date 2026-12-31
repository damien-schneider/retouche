import type { Span } from "../../reading/spoken-words";
import { momentSpan, type TimelineRow } from "../../reading/timeline";

/** From one line of the track to the next. */
const PITCH_PX = 5;
const SILENT_PX = 7;
const QUIETEST_WORD_PX = 16;
const WIDEST_PX = 56;
/** A word of this many letters, and any longer one, takes the whole width. */
const WIDEST_LETTERS = 14;
/** A row starts at the middle of its first line of text, where its time is written. */
const FIRST_LINE_PX = 11;

/** A time of the recording, and how far down the track it is. */
export interface Pin {
  ms: number;
  y: number;
}

/** Where a row is drawn. */
export interface RowPlace {
  bottom: number;
  top: number;
}

/** What is heard at one time: a word, or the few the transcriber dates alike. */
export interface Beat extends Span {
  momentId: string | null;
  text: string;
}

/** What the timeline shows: a stretch of the recording, and what was pointed at then. */
export interface Aim extends Span {
  momentId: string | null;
}

export interface Tick extends Pin {
  isHeard: boolean;
  width: number;
}

/** Rows are as tall as what they show, not as they are long: each one stretches time its own way. */
export function pinsOf(rows: TimelineRow[], places: RowPlace[]): Pin[] {
  const pins = [{ ms: 0, y: 0 }];
  for (const [index, row] of rows.entries()) {
    const place = places[index];
    if (row.kind !== "place" && place) {
      const { fromMs, toMs } = row.span;
      pins.push(
        { ms: fromMs, y: onALine(place.top + FIRST_LINE_PX) },
        { ms: toMs, y: onALine(place.bottom) }
      );
    }
  }
  return pins;
}

/** A line of the track falls right where a row starts, whatever its height. */
function onALine(y: number): number {
  return Math.round(y / PITCH_PX) * PITCH_PX;
}

export function yAt(pins: Pin[], ms: number): number {
  return along(pins, ms, ["ms", "y"]);
}

export function msAt(pins: Pin[], y: number): number {
  return along(pins, y, ["y", "ms"]);
}

function along(
  pins: Pin[],
  value: number,
  [from, to]: ["ms", "y"] | ["y", "ms"]
): number {
  const index = pins.findLastIndex((pin) => pin[from] <= value);
  const [before, after] = [pins[Math.max(0, index)], pins[index + 1]];
  if (!before) {
    return 0;
  }
  if (!after || index === -1) {
    return before[to];
  }
  const share = (value - before[from]) / (after[from] - before[from]);
  return before[to] + share * (after[to] - before[to]);
}

export function beatsOf(rows: TimelineRow[]): Beat[] {
  const beats: Beat[] = [];
  const runs = rows.flatMap((row) => (row.kind === "passage" ? row.runs : []));
  for (const { momentId, words } of runs) {
    for (const word of words) {
      const last = beats.at(-1);
      if (last?.fromMs === word.fromMs) {
        last.text += ` ${word.text}`;
      } else {
        beats.push({ ...word, momentId });
      }
    }
  }
  return beats;
}

/** One line every few pixels, down to the last thing told. */
export function ticksOf(pins: Pin[], beats: Beat[]): Tick[] {
  const ticks: Tick[] = [];
  const endY = pins.at(-1)?.y ?? 0;
  let next = 0;
  for (let y = 0; y < endY; y += PITCH_PX) {
    const ms = msAt(pins, y);
    while ((beats[next]?.toMs ?? Infinity) <= ms) {
      next += 1;
    }
    const beat = beats[next];
    const isHeard = beat !== undefined && beat.fromMs <= ms;
    ticks.push({
      isHeard,
      ms,
      width: isHeard ? wordWidth(beat, ms) : SILENT_PX,
      y,
    });
  }
  return ticks;
}

/** The longer the word the wider, and it swells then fades as it is said. */
function wordWidth(beat: Beat, ms: number): number {
  const size = Math.min(1, beat.text.length / WIDEST_LETTERS);
  const progress = (ms - beat.fromMs) / (beat.toMs - beat.fromMs);
  const swell = 0.5 + 0.5 * Math.sin(Math.PI * progress);
  return Math.round(
    QUIETEST_WORD_PX + (WIDEST_PX - QUIETEST_WORD_PX) * size * swell
  );
}

/** At least the line nearest its start: a word can fall between two. */
export function ticksIn(ticks: Tick[], { fromMs, toMs }: Span): Tick[] {
  const within = ticks.filter(({ ms }) => ms >= fromMs && ms < toMs);
  const nearest = ticks.findLast(({ ms }) => ms <= fromMs);
  return within.length === 0 && nearest ? [nearest] : within;
}

/** The word being said at `ms`, or that instant alone, with what was pointed at. */
export function momentAt(ms: number, beats: Beat[], pointed: Aim[]): Aim {
  const beat = beats.find(({ fromMs, toMs }) => fromMs <= ms && ms < toMs);
  if (beat) {
    const { fromMs, momentId, toMs } = beat;
    return { fromMs, momentId, toMs };
  }
  const under = pointed.findLast(
    ({ fromMs, toMs }) => fromMs <= ms && ms <= toMs
  );
  return { fromMs: ms, momentId: under?.momentId ?? null, toMs: ms };
}

export function pointedAims(rows: TimelineRow[]): Aim[] {
  return rows.flatMap((row) =>
    row.kind === "passage"
      ? row.pointed.map((moment) => ({
          ...momentSpan(moment),
          momentId: moment.pointed.id,
        }))
      : []
  );
}

/** From `ms` on, the word after or before. The first one from nowhere. */
export function nextBeat(
  beats: Beat[],
  ms: number | null,
  step: -1 | 1
): Beat | undefined {
  if (ms === null) {
    return beats[0];
  }
  return step === 1
    ? beats.find(({ fromMs }) => fromMs > ms)
    : beats.findLast(({ fromMs }) => fromMs < ms);
}
