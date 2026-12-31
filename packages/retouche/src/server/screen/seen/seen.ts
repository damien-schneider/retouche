import {
  passageRuns,
  type SpokenRun,
  type TimedPassage,
  wordTimes,
} from "../../../voice/spoken-timeline";
import type { ScreenRecording } from "../recording/recorded";
import type { Place } from "../recording/recording-events";
import type {
  PointedMoment,
  RecordingStory,
  Selection,
  Sentence,
} from "../recording/recording-story";

/** Said in about five minutes: more than that in one answer, and an agent's shell cuts it. */
const MAX_SENTENCES = 40;
/** Without a word, only what the pointer rested on this long was meant. */
const MEANT_MS = 1000;
const MAX_WORDLESS = 5;
const MAX_SELECTIONS = 10;

/** How far a recording was read, in events. */
export interface Mark {
  line: number;
  recording: string;
}

/** A recording, and from which event on it is new to whoever asks. */
export interface Look {
  from: number;
  /** Whoever asks has read nothing before. */
  isFirst: boolean;
  recording: ScreenRecording;
  story: RecordingStory;
}

export interface SeenSentence {
  atMs: number;
  endMs: number;
  /** Its words, cut where what they point at changes. */
  runs: SpokenRun[];
  /** What was in front, when no word points at anything. */
  place: Place | null;
  /** When each word of its runs starts, in order. */
  wordMs: number[];
}

/** Everything one answer to an agent tells, before it is put into words. */
export interface Seen {
  moments: PointedMoment[];
  /** How far this answer goes. */
  next: Mark;
  /** What is on screen while the recording goes on. */
  now: {
    place: Place;
    pointed: PointedMoment | null;
    selection: Selection | null;
  } | null;
  selections: Selection[];
  sentences: SeenSentence[];
}

function passageOf({ said }: Sentence): TimedPassage {
  return {
    endMs: said.endMs,
    startMs: said.startMs,
    text: said.words.map(({ text }) => text).join(" "),
    wordMs: said.words.map(({ atMs }) => atMs),
  };
}

/** Who wrote what `words` point at: the runs of a sentence, each with the element under the pointer. */
function runsOf(sentence: Sentence, { moments }: RecordingStory): SpokenRun[] {
  const momentIds = moments.map(({ id }) => id);
  return passageRuns({ ...passageOf(sentence), momentIds }, moments);
}

function seenSentence(sentence: Sentence, story: RecordingStory): SeenSentence {
  const { endMs, startMs } = sentence.said;
  const runs = runsOf(sentence, story);
  const isPointing = runs.some(({ momentId }) => momentId !== null);
  const focus = story.focuses.findLast(({ atMs }) => atMs <= startMs);
  return {
    atMs: startMs,
    endMs,
    runs,
    place: isPointing ? null : (focus?.place ?? null),
    wordMs: wordTimes(passageOf(sentence)),
  };
}

function onScreenNow({ recording, story }: Look): Seen["now"] {
  const focus = story.focuses.at(-1);
  if (!recording.isLive || focus === undefined) {
    return null;
  }
  const pointed = story.moments.findLast(({ isOver }) => !isOver) ?? null;
  const selection = story.selections.find(({ isCurrent }) => isCurrent) ?? null;
  return { place: focus.place, pointed, selection };
}

/** The new ones up to `line`, and for a first look the one that is still selected since before. */
function shownSelections(
  { from, isFirst, story }: Look,
  line: number
): Selection[] {
  return story.selections
    .filter(
      (selection) =>
        selection.line < line &&
        (selection.line >= from || (isFirst && selection.isCurrent))
    )
    .slice(-MAX_SELECTIONS);
}

export function seenIn(look: Look): Seen {
  const { from, recording, story } = look;
  const unread = story.sentences.filter(({ line }) => line >= from);
  const sentences = unread.slice(0, MAX_SENTENCES);
  const last = sentences.at(-1);
  const line =
    last !== undefined && sentences.length < unread.length
      ? last.line + 1
      : recording.events.length;
  const named = new Set(
    story.sentences.flatMap((sentence) =>
      runsOf(sentence, story).map(({ momentId }) => momentId)
    )
  );
  const isNew = (at: number) => at >= from && at < line;
  const wordless = story.moments.filter(
    ({ afterClick, durationMs, id, kind, line: cameAt }) =>
      (afterClick !== null && isNew(afterClick.line)) ||
      (!named.has(id) &&
        isNew(cameAt) &&
        (kind === "click" || durationMs >= MEANT_MS))
  );
  const seenSentences = sentences.map((sentence) =>
    seenSentence(sentence, story)
  );
  const shown = new Set([
    ...seenSentences.flatMap(({ runs }) =>
      runs.map(({ momentId }) => momentId)
    ),
    ...wordless.slice(-MAX_WORDLESS).map(({ id }) => id),
  ]);
  return {
    moments: story.moments.filter(({ id }) => shown.has(id)),
    next: { line, recording: recording.id },
    now: onScreenNow(look),
    selections: shownSelections(look, line),
    sentences: seenSentences,
  };
}
