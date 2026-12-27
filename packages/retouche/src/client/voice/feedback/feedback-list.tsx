import { type ReactElement, useState } from "react";

import type { EditorId, VoiceSession } from "../../../protocol";
import {
  conversationItems,
  type ReviewItem,
} from "../../../voice/review-items";
import { pendingPassages } from "../../../voice/session-items";
import { presence } from "../../motion/presence";
import { claimLostFocus } from "../../shell/focused-element";
import { useUndoWindow } from "../../shell/undo/use-undo-window";
import { StrayEdit } from "../edits/edit-turn";
import { CONVERSATION_NAME } from "../view/session-frame";
import type { FollowView, Voice } from "../voice";
import type { Copier } from "./copy/use-copier";
import { FeedbackCard } from "./feedback-card";
import { PassageCard } from "./passage/passage-card";

export const DISMISSED_TEXT = "Dismissed";
export const UNDO_DISMISS_NAME = "Undo";

interface ConversationProps {
  copier: Copier;
  editor: EditorId | null;
  follow: FollowView;
  tail: ReactElement | null;
  voice: Voice;
  // The line of the run that wrote the feedback, set where its reading stopped.
  written: ReactElement | null;
}

// What the running analysis reads, and where the last one stopped: before the first passage no run has read.
function reading(voice: Voice, items: ReviewItem[]) {
  const { analysis, session } = voice;
  const unread = new Set(
    session ? pendingPassages(session).map(({ id }) => id) : []
  );
  const end = items.findIndex(({ id }) => unread.has(id));
  return {
    beingRead: analysis.kind === "running" ? unread : new Set<string>(),
    end: end === -1 ? items.length : end,
  };
}

function withWrittenRow(
  rows: ReactElement[],
  at: number,
  written: ReactElement | null
): ReactElement[] {
  return written === null
    ? rows
    : rows.toSpliced(
        at,
        0,
        <li key="written" ref={presence}>
          {written}
        </li>
      );
}

// Cards dismissed here keep their place, as a row that can bring them back.
function withRecent(
  session: VoiceSession,
  recent: ReadonlySet<string>
): VoiceSession {
  const kept = session.dismissed.filter(({ id }) => recent.has(id));
  return kept.length === 0
    ? session
    : { ...session, feedback: [...session.feedback, ...kept] };
}

interface Dismissals {
  dismiss: (id: string) => void;
  forget: (id: string) => void;
  restore: (id: string) => void;
  restored: string | null;
  session: VoiceSession | null;
}

function useDismissals(voice: Voice): Dismissals {
  const [recent, setRecent] = useState<ReadonlySet<string>>(new Set());
  const [restored, setRestored] = useState<string | null>(null);
  const forget = (id: string) => {
    setRecent((ids) => new Set([...ids].filter((each) => each !== id)));
  };
  return {
    dismiss: (id) => {
      setRecent((ids) => new Set([...ids, id]));
      voice.actions.dismiss(id);
    },
    forget,
    restore: (id) => {
      forget(id);
      setRestored(id);
      voice.actions.restore(id);
    },
    restored,
    session: voice.session && withRecent(voice.session, recent),
  };
}

function DismissedRow({
  dismissals,
  id,
}: {
  dismissals: Dismissals;
  id: string;
}) {
  const undoWindow = useUndoWindow(id, () => {
    dismissals.forget(id);
  });
  return (
    <li className="dt-voice-dismissed" ref={presence} {...undoWindow}>
      <span role="status">{DISMISSED_TEXT}</span>
      <button
        className="dt-copy dt-voice-copy"
        onClick={() => {
          dismissals.restore(id);
        }}
        // The Dismiss button it replaces took focus with it.
        ref={claimLostFocus}
        type="button"
      >
        <span>{UNDO_DISMISS_NAME}</span>
      </button>
    </li>
  );
}

function ItemCard({
  dismissals,
  isUnderstanding,
  item,
  props: { copier, editor, follow, voice },
  ...place
}: {
  dismissals: Dismissals;
  isUnderstanding: boolean;
  item: ReviewItem;
  number: number;
  props: ConversationProps;
  showsPage: boolean;
}) {
  const shared = { copier, editor, ...place };
  return item.kind === "passage" ? (
    <PassageCard
      {...shared}
      isUnderstanding={isUnderstanding}
      item={item}
      shots={voice}
    />
  ) : (
    <FeedbackCard
      {...shared}
      followCard={follow.cards[item.id]}
      isUndoAsked={voice.session?.undoAsked.includes(item.id) === true}
      item={item}
      onDismiss={() => {
        dismissals.dismiss(item.id);
      }}
      ref={item.id === dismissals.restored ? claimToolFocus : null}
      voice={voice}
    />
  );
}

function claimToolFocus(card: HTMLElement | null): void {
  claimLostFocus(card?.querySelector(".dt-voice-card-tools button"));
}

export function Conversation(props: ConversationProps) {
  const { tail, voice, written } = props;
  const dismissals = useDismissals(voice);
  const { session } = dismissals;
  const dismissed = new Set(session?.dismissed.map(({ id }) => id));
  const items = session ? conversationItems(session) : [];
  const cards = items.filter(({ id }) => !dismissed.has(id));
  const showsPage = new Set(items.map(({ page }) => page)).size > 1;
  const { beingRead, end } = reading(voice, items);
  const rows = items.map((item) =>
    dismissed.has(item.id) ? (
      <DismissedRow
        dismissals={dismissals}
        id={item.id}
        key={`${item.id}-dismissed`}
      />
    ) : (
      <li key={item.id} ref={presence}>
        <ItemCard
          dismissals={dismissals}
          isUnderstanding={beingRead.has(item.id)}
          item={item}
          number={cards.indexOf(item) + 1}
          props={props}
          showsPage={showsPage}
        />
      </li>
    )
  );
  return (
    <ol aria-label={CONVERSATION_NAME} className="dt-voice-list">
      {withWrittenRow(rows, end, written)}
      <StrayEdit cards={cards} edits={voice.edits} />
      {tail && <li ref={presence}>{tail}</li>}
    </ol>
  );
}
