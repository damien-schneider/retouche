import type {
  Place,
  Selected,
} from "../../../../../packages/retouche/src/server/screen/recording/recording-events";
import type { PointedMoment } from "../../../../../packages/retouche/src/server/screen/recording/recording-story";
import type { AgentView } from "../../../../../packages/retouche/src/server/screen/seen/agent-view";
import type { SeenSentence } from "../../../../../packages/retouche/src/server/screen/seen/seen";
import { type Span, type TimedRun, timedRuns } from "./spoken-words";

interface Told {
  /** How long nothing was told before it. */
  gapMs: number;
  id: string;
}

interface Timed extends Told {
  /** When it started. */
  atMs: number;
  /** The time it takes in the timeline, where no two rows overlap. */
  span: Span;
}

/** A sentence with what it points at, or what was pointed at in a row without a word. */
export interface PassageRow extends Timed {
  kind: "passage";
  pointed: PointedMoment[];
  /** Its words, cut where what they point at changes. Empty without a word. */
  runs: TimedRun[];
}

export interface SelectionRow extends Timed {
  kind: "selection";
  selected: Selected;
}

/** Everything after it happened there, until the next one. */
export interface PlaceRow extends Told {
  kind: "place";
  place: Place;
}

/** One line of a recording told in the order it happened. */
export type TimelineRow = PassageRow | PlaceRow | SelectionRow;

/** What happened at a time, before it takes its place after the others. */
interface Happening {
  place: Place | null;
  row:
    | Omit<PassageRow, "atMs" | "gapMs">
    | Omit<SelectionRow, "atMs" | "gapMs">;
}

export function timelineOf({ answers }: AgentView): TimelineRow[] {
  const sentences = answers.flatMap((answer) => answer.sentences);
  const moments = new Map(
    answers.flatMap((answer) =>
      answer.moments.map((moment) => [moment.pointed.id, moment] as const)
    )
  );
  const named = new Set(sentences.flatMap(momentIds));
  const wordless = [...moments.values()].filter(
    ({ pointed }) => !named.has(pointed.id)
  );
  const events = [
    ...sentences.map((sentence) => toldSentence(sentence, moments)),
    ...wordless.map(toldMoment),
    ...answers.flatMap(({ selections }) => selections).map(toldSelection),
  ].toSorted((one, other) => one.row.span.fromMs - other.row.span.fromMs);
  return rowsOf(gathered(events));
}

function momentIds({ runs }: SeenSentence): string[] {
  return [
    ...new Set(
      runs.map(({ momentId }) => momentId).filter((id) => id !== null)
    ),
  ];
}

function toldSentence(
  said: SeenSentence,
  moments: Map<string, PointedMoment>
): Happening {
  const pointed = momentIds(said)
    .map((id) => moments.get(id))
    .filter((moment) => moment !== undefined);
  const runs = timedRuns(said);
  const lastWord = runs.at(-1)?.words.at(-1);
  const toMs = Math.max(said.endMs, lastWord?.toMs ?? 0);
  return {
    place: pointed[0]?.pointed ?? said.place,
    row: {
      id: `said-${said.atMs}`,
      kind: "passage",
      pointed,
      runs,
      span: { fromMs: said.atMs, toMs },
    },
  };
}

function toldMoment(moment: PointedMoment): Happening {
  return {
    place: moment.pointed,
    row: {
      id: moment.pointed.id,
      kind: "passage",
      pointed: [moment],
      runs: [],
      span: momentSpan(moment),
    },
  };
}

/** From when the pointer came on an element to when it left. */
export function momentSpan({ atMs, durationMs }: PointedMoment): Span {
  return { fromMs: atMs, toMs: atMs + durationMs };
}

function toldSelection(selected: Selected): Happening {
  const { atMs, id } = selected;
  return {
    place: selected,
    row: {
      id,
      kind: "selection",
      selected,
      span: { fromMs: atMs, toMs: atMs },
    },
  };
}

/** What was pointed at in the same place, one after the other without a word, is one row. */
function gathered(events: Happening[]): Happening[] {
  const kept: Happening[] = [];
  for (const event of events) {
    const last = kept.at(-1);
    if (
      last?.row.kind === "passage" &&
      event.row.kind === "passage" &&
      last.row.runs.length === 0 &&
      event.row.runs.length === 0 &&
      isSamePlace(last.place, event.place)
    ) {
      const pointed = [...last.row.pointed, ...event.row.pointed];
      const { fromMs } = last.row.span;
      const toMs = Math.max(last.row.span.toMs, event.row.span.toMs);
      last.row = { ...last.row, pointed, span: { fromMs, toMs } };
    } else {
      kept.push({ ...event });
    }
  }
  return kept;
}

/** One after the other: a rest stops where the next row starts, and what comes while someone talks waits for the end of the sentence. */
function rowsOf(events: Happening[]): TimelineRow[] {
  const rows: TimelineRow[] = [];
  let here: Place | null = null;
  let toldMs = 0;
  for (const [index, { place, row }] of events.entries()) {
    const atMs = row.span.fromMs;
    const isSpoken = row.kind === "passage" && row.runs.length > 0;
    const nextMs = events[index + 1]?.row.span.fromMs ?? Infinity;
    const endMs = isSpoken ? row.span.toMs : Math.min(row.span.toMs, nextMs);
    const fromMs = Math.max(toldMs, atMs);
    const toMs = Math.max(fromMs, endMs);
    const gapMs = fromMs - toldMs;
    const isElsewhere = place !== null && !isSamePlace(here, place);
    if (isElsewhere) {
      here = place;
      rows.push({ gapMs, id: `place-${row.id}`, kind: "place", place });
    }
    const span = { fromMs, toMs };
    rows.push({ ...row, atMs, gapMs: isElsewhere ? 0 : gapMs, span });
    toldMs = toMs;
  }
  return rows;
}

function isSamePlace(one: Place | null, other: Place | null): boolean {
  return (
    one === other ||
    (one !== null && other !== null && placeKey(one) === placeKey(other))
  );
}

/** What makes two places the same one. */
function placeKey({ app, page, window }: Place): string {
  return JSON.stringify([
    app.name,
    app.path,
    page?.url,
    page?.title,
    page?.folder,
    window,
  ]);
}
