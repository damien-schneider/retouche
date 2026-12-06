import type { VoiceMoment, VoicePassage, VoiceSession } from "../protocol";
import { pendingPassages } from "./session-items";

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
}

export type ReviewItem = FeedbackItem | PassageItem;

function pointedAt(
  session: VoiceSession,
  momentId: string | null | undefined
): Pick<ItemBase, "moment" | "screenshot"> {
  const moment = session.moments.find(({ id }) => id === momentId) ?? null;
  const shot = session.shots.find(({ id }) => id === moment?.shotId);
  return { moment, screenshot: shot?.path ?? null };
}

function feedbackItems(session: VoiceSession): FeedbackItem[] {
  return session.feedback.map((feedback) => {
    const passages = session.passages.filter((passage) =>
      feedback.passageIds.includes(passage.id)
    );
    const pointed = pointedAt(session, feedback.momentId);
    const { moment } = pointed;
    const starts = passages.map((passage) => passage.startMs);
    return {
      ...pointed,
      detail: feedback.detail,
      figure: feedback.figure,
      id: feedback.id,
      kind: "feedback",
      page: moment?.page ?? passages[0]?.page ?? "",
      quote: feedback.quote,
      saidAtMs: starts.length > 0 ? Math.min(...starts) : (moment?.atMs ?? 0),
      title: feedback.title,
    };
  });
}

export function passageItems(
  session: VoiceSession,
  passages: VoicePassage[]
): PassageItem[] {
  return passages.map((passage) => ({
    ...pointedAt(session, passage.momentIds[0]),
    id: passage.id,
    kind: "passage",
    page: passage.page,
    quote: passage.text,
    saidAtMs: passage.startMs,
  }));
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
    .map(({ startMs }) => startMs);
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
    .toSorted(
      (first, second) => first.at - second.at || first.order - second.order
    )
    .map(({ item }) => item);
}
