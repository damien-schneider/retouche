import {
  elementLabel,
  type VoiceMoment,
  type VoicePassage,
  type VoiceSession,
  type VoiceStoredShot,
} from "../protocol";
import { pendingPassages } from "./session-items";
import { spokenWords, wordTimes } from "./spoken-timeline";

const QUOTE_LEAD_WORDS = 4;
const NOT_SPOKEN = /[^\p{L}\p{N}]/gu;

interface ItemBase {
  id: string;
  moment: VoiceMoment | null;
  page: string;
  quote: string;
  saidAtMs: number;
  screenshot: string | null;
}

export interface FeedbackItem extends ItemBase {
  detail: string;
  figure: string | null;
  kind: "feedback";
  title: string;
}

export interface PassageItem extends ItemBase {
  kind: "passage";
  // Every distinct element pointed at while it was said, in the order they were met.
  pointed: VoiceMoment[];
}

export type ReviewItem = FeedbackItem | PassageItem;

/** A picture marked for one moment goes by the moment's id, which is how the agent's side knows it has marks. */
export function isMarkedFor(
  shot: Pick<VoiceStoredShot, "id">,
  moment: Pick<VoiceMoment, "id">
): boolean {
  return shot.id === moment.id;
}

function pointedAt(
  session: VoiceSession,
  momentId: string | null | undefined
): Pick<ItemBase, "moment" | "screenshot"> {
  const moment = session.moments.find(({ id }) => id === momentId) ?? null;
  // A shot still in the browser that took it has no file yet.
  const path = session.shots.find(({ id }) => id === moment?.shotId)?.path;
  return {
    moment,
    screenshot: path === undefined || path === "" ? null : path,
  };
}

function comparableWords(text: string): string[] {
  return spokenWords(text).map((word) =>
    word.toLocaleLowerCase().replaceAll(NOT_SPOKEN, "")
  );
}

// When the quote's opening words were said, read from the passage that holds them.
function quoteSaidMs(passages: VoicePassage[], quote: string): number | null {
  const lead = comparableWords(quote)
    .filter(Boolean)
    .slice(0, QUOTE_LEAD_WORDS);
  if (lead.length === 0) {
    return null;
  }
  for (const passage of passages) {
    const words = comparableWords(passage.text);
    const start = words.findIndex((_, at) =>
      lead.every((word, offset) => words[at + offset] === word)
    );
    if (start !== -1) {
      return wordTimes(passage)[start] ?? passage.startMs;
    }
  }
  return null;
}

function feedbackItems(session: VoiceSession): FeedbackItem[] {
  return session.feedback.map((feedback) => {
    const passages = session.passages.filter((passage) =>
      feedback.passageIds.includes(passage.id)
    );
    const pointed = pointedAt(session, feedback.momentId);
    const { moment } = pointed;
    const starts = passages.map(passageSaidMs);
    return {
      ...pointed,
      detail: feedback.detail,
      figure: feedback.figure,
      id: feedback.id,
      kind: "feedback",
      page: moment?.page ?? passages[0]?.page ?? "",
      quote: feedback.quote,
      saidAtMs:
        quoteSaidMs(passages, feedback.quote) ??
        (starts.length > 0 ? Math.min(...starts) : (moment?.atMs ?? 0)),
      title: feedback.title,
    };
  });
}

function passageItems(
  session: VoiceSession,
  passages: VoicePassage[]
): PassageItem[] {
  return passages.map((passage) => ({
    ...pointedAt(session, passage.momentIds[0]),
    id: passage.id,
    kind: "passage",
    page: passage.page,
    pointed: distinctElements(session, passage.momentIds),
    quote: passage.text,
    saidAtMs: passageSaidMs(passage),
  }));
}

// A passage opens a little before its first word; it was said when that word was.
function passageSaidMs(passage: VoicePassage): number {
  return wordTimes(passage)[0] ?? passage.startMs;
}

function distinctElements(
  session: VoiceSession,
  momentIds: string[]
): VoiceMoment[] {
  const seen = new Set<string>();
  return momentIds.flatMap((momentId) => {
    const moment = session.moments.find(({ id }) => id === momentId);
    if (!moment) {
      return [];
    }
    const { callSite, component, tag } = moment.element;
    const label = elementLabel(moment.element);
    const element = JSON.stringify([component, tag, callSite, label]);
    if (seen.has(element)) {
      return [];
    }
    seen.add(element);
    return [moment];
  });
}

export function reviewItems(session: VoiceSession): ReviewItem[] {
  const passages = passageItems(session, pendingPassages(session));
  return [...feedbackItems(session), ...passages].toSorted(
    (first, second) => first.saidAtMs - second.saidAtMs
  );
}

function lastSaidMs(session: VoiceSession, feedback: FeedbackItem): number {
  const covered = new Set(
    session.feedback.find(({ id }) => id === feedback.id)?.passageIds
  );
  const starts = session.passages
    .filter(({ id }) => covered.has(id))
    .map(passageSaidMs);
  return starts.length > 0 ? Math.max(...starts) : feedback.saidAtMs;
}

export function conversationItems(session: VoiceSession): ReviewItem[] {
  const said = passageItems(session, session.passages).map((item) => ({
    at: item.saidAtMs,
    item,
    order: 0,
  }));
  const written = feedbackItems(session).map((item) => ({
    at: lastSaidMs(session, item),
    item,
    order: 1,
  }));
  return [...said, ...written]
    .toSorted((first, second) =>
      first.at === second.at ? first.order - second.order : first.at - second.at
    )
    .map(({ item }) => item);
}
