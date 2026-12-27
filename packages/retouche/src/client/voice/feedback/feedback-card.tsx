import type { Ref } from "react";

import type { EditorId } from "../../../protocol";
import type { FeedbackItem } from "../../../voice/review-items";
import { focusedElementAround } from "../../shell/focused-element";
import { CloseIcon, UndoIcon } from "../../shell/icons";
import { EditTurnView, liveTurn } from "../edits/edit-turn";
import { type FollowCard, FollowStatus } from "../follow/follow-status";
import { landFromDraft } from "../view/run/card-landing";
import type { Voice } from "../voice";
import { CardFoot } from "./card-foot";
import type { Copier } from "./copy/use-copier";
import { FeedbackFigure } from "./figure/feedback-figure";

export const DISMISS_NAME = "Dismiss";
export const UNDO_NAME = "Ask the agent to undo";

const ITEM_TOOLS = {
  dismiss: { icon: <CloseIcon />, label: DISMISS_NAME },
  undo: { icon: <UndoIcon />, label: UNDO_NAME },
} as const;

interface CardProps {
  copier: Copier;
  editor: EditorId | null;
  followCard: FollowCard | undefined;
  isUndoAsked: boolean;
  item: FeedbackItem;
  number: number;
  onDismiss: () => void;
  ref?: Ref<HTMLElement>;
  showsPage: boolean;
  voice: Voice;
}

// Asking for an undo removes the button that asked, so the card's first tool takes its focus.
function passFocus(button: HTMLElement): void {
  if (focusedElementAround(button) === button) {
    button.parentElement?.querySelector("button")?.focus();
  }
}

function ItemTool({
  followCard,
  isUndoAsked,
  item,
  onDismiss,
  voice,
}: Pick<
  CardProps,
  "followCard" | "isUndoAsked" | "item" | "onDismiss" | "voice"
>) {
  if (isUndoAsked) {
    return null;
  }
  const tool = followCard?.state === "applied" ? "undo" : "dismiss";
  const { icon, label } = ITEM_TOOLS[tool];
  return (
    <button
      aria-label={label}
      className="icon-btn"
      onClick={({ currentTarget }) => {
        if (tool === "dismiss") {
          onDismiss();
        } else {
          voice.actions.undo(item.id);
          passFocus(currentTarget);
        }
      }}
      title={label}
      type="button"
    >
      {icon}
    </button>
  );
}

function CardStatus({
  followCard,
  isUndoAsked,
  item,
  voice: { edits },
}: Pick<CardProps, "followCard" | "isUndoAsked" | "item" | "voice">) {
  const edit = liveTurn(edits, (card) => card === item.id);
  return edit === null ? (
    <FollowStatus card={followCard} isUndoAsked={isUndoAsked} />
  ) : (
    <EditTurnView edits={edits} run={edit.run} turn={edit.turn} />
  );
}

export function FeedbackCard(props: CardProps) {
  const { copier, editor, item, number, ref, showsPage, voice } = props;
  return (
    <article className="dt-voice-card" data-kind="feedback" ref={ref}>
      {item.moment && (
        <FeedbackFigure
          editor={editor}
          moment={item.moment}
          seed={item.id}
          voice={voice}
        />
      )}
      <div className="dt-voice-bubble">
        <h3 className="dt-card-title" ref={landFromDraft}>
          {item.title}
        </h3>
        <CardStatus {...props} />
        {item.detail !== "" && <p>{item.detail}</p>}
      </div>
      <CardFoot
        copier={copier}
        item={item}
        number={number}
        showsPage={showsPage}
        tool={<ItemTool {...props} />}
      />
    </article>
  );
}
