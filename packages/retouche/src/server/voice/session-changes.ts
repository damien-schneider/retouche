import type { VoiceSession } from "../../protocol";
import { failure, type RouteOutcome } from "../json-response";
import { passageOrder } from "./analysis/analysis-output";

export function dismissFeedback(
  session: VoiceSession,
  feedbackId: string
): RouteOutcome<VoiceSession> {
  const item = session.feedback.find(({ id }) => id === feedbackId);
  if (!item) {
    return session.dismissed.some(({ id }) => id === feedbackId)
      ? { ok: true, value: session }
      : failure(`No feedback ${feedbackId} in this session.`, 404);
  }
  return {
    ok: true,
    value: {
      ...session,
      dismissed: [...session.dismissed, item],
      feedback: session.feedback.filter((entry) => entry !== item),
    },
  };
}

export function restoreFeedback(
  session: VoiceSession,
  feedbackId: string
): RouteOutcome<VoiceSession> {
  const item = session.dismissed.find(({ id }) => id === feedbackId);
  if (!item) {
    return session.feedback.some(({ id }) => id === feedbackId)
      ? { ok: true, value: session }
      : failure(`No feedback ${feedbackId} in this session.`, 404);
  }
  const byStart = passageOrder(session);
  return {
    ok: true,
    value: {
      ...session,
      dismissed: session.dismissed.filter((entry) => entry !== item),
      feedback: [...session.feedback, item].toSorted((a, b) =>
        byStart(a.passageIds[0], b.passageIds[0])
      ),
    },
  };
}

export function askUndo(
  session: VoiceSession,
  feedbackId: string
): RouteOutcome<VoiceSession> {
  if (!session.feedback.some(({ id }) => id === feedbackId)) {
    return failure(`No feedback ${feedbackId} in this session.`, 404);
  }
  const value = session.undoAsked.includes(feedbackId)
    ? session
    : { ...session, undoAsked: [...session.undoAsked, feedbackId] };
  return { ok: true, value };
}

export function attachFigure(
  session: VoiceSession,
  figure: { feedbackId: string; momentId: string; path: string }
): RouteOutcome<VoiceSession> {
  const item = session.feedback.find(({ id }) => id === figure.feedbackId);
  if (!item) {
    return failure(`No feedback ${figure.feedbackId} in this session.`, 404);
  }
  if (item.momentId !== figure.momentId) {
    return failure(
      `Feedback ${figure.feedbackId} no longer points at moment ${figure.momentId}.`,
      409
    );
  }
  return {
    ok: true,
    value: {
      ...session,
      feedback: session.feedback.map((each) =>
        each === item ? { ...item, figure: figure.path } : each
      ),
    },
  };
}
