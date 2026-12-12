import {
  type FocusEvent,
  type ReactElement,
  useEffect,
  useEffectEvent,
  useState,
} from "react";

import type { EditorId, VoiceSession } from "../../../protocol";
import { conversationItems } from "../../../voice/review-items";
import { pendingPassages } from "../../../voice/session-items";
import { presence } from "../../motion/presence";
import { claimLostFocus } from "../../shell/focused-element";
import { StrayEdit } from "../edits/edit-turn";
import type { FollowView, Voice } from "../voice";
import { FeedbackCard } from "./feedback-card";
import type { ReviewCopy } from "./use-review-copy";

export const CONVERSATION_NAME = "Conversation";
export const DISMISSED_TEXT = "Dismissed";
export const UNDO_DISMISS_NAME = "Undo";
export const UNDO_MS = 6000;

interface ConversationProps {
  copier: ReviewCopy;
  editor: EditorId | null;
  follow: FollowView;
  tail: ReactElement | null;
  voice: Voice;
}

function readIds(voice: Voice): Set<string> {
  const { analysis, session } = voice;
  if (analysis.kind !== "running" || session === null) {
    return new Set();
  }
  return new Set(pendingPassages(session).map(({ id }) => id));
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

// The row stays while the pointer or keyboard focus is on it, so reaching for Undo never loses it.
function useHold() {
  const [isPointed, setIsPointed] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  return {
    isHeld: isPointed || isFocused,
    holders: {
      onBlur: (event: FocusEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setIsFocused(false);
        }
      },
      onFocus: (event: FocusEvent<HTMLElement>) => {
        setIsFocused(event.target.matches(":focus-visible"));
      },
      onPointerEnter: () => {
        setIsPointed(true);
      },
      onPointerLeave: () => {
        setIsPointed(false);
      },
    },
  };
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
  const { holders, isHeld } = useHold();
  const forget = useEffectEvent(() => {
    dismissals.forget(id);
  });
  useEffect(() => {
    if (isHeld) {
      return;
    }
    const timer = window.setTimeout(forget, UNDO_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [isHeld]);
  return (
    <li className="dt-voice-dismissed" ref={presence} {...holders}>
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

function claimToolFocus(card: HTMLElement | null): void {
  claimLostFocus(card?.querySelector(".dt-voice-card-tools button"));
}

export function Conversation({
  copier,
  editor,
  follow,
  tail,
  voice,
}: ConversationProps) {
  const dismissals = useDismissals(voice);
  const { session } = dismissals;
  const dismissed = new Set(session?.dismissed.map(({ id }) => id));
  const items = session ? conversationItems(session) : [];
  const cards = items.filter(({ id }) => !dismissed.has(id));
  const showsPage = new Set(items.map(({ page }) => page)).size > 1;
  const undoAsked = new Set(session?.undoAsked);
  const beingRead = readIds(voice);
  return (
    <ol aria-label={CONVERSATION_NAME} className="dt-voice-list">
      {items.map((item) =>
        dismissed.has(item.id) ? (
          <DismissedRow
            dismissals={dismissals}
            id={item.id}
            key={`${item.id}-dismissed`}
          />
        ) : (
          <li key={item.id} ref={presence}>
            <FeedbackCard
              copier={copier}
              editor={editor}
              followCard={follow.cards[item.id]}
              isUndoAsked={undoAsked.has(item.id)}
              isUnderstanding={beingRead.has(item.id)}
              item={item}
              number={cards.indexOf(item) + 1}
              onDismiss={() => {
                dismissals.dismiss(item.id);
              }}
              ref={item.id === dismissals.restored ? claimToolFocus : null}
              showsPage={showsPage}
              voice={voice}
            />
          </li>
        )
      )}
      <StrayEdit cards={cards} edits={voice.edits} />
      {tail && <li ref={presence}>{tail}</li>}
    </ol>
  );
}
