import { type ReactElement, useId } from "react";

import type { EditorId } from "../../../protocol";
import type { ReviewItem } from "../../../voice/review-items";
import { presence } from "../../motion/presence";
import type { FollowView } from "../follow/use-follow";
import { CopyFeedback } from "../view/session-actions";
import type { Voice } from "../voice";
import { FeedbackCard } from "./feedback-card";
import type { ReviewCopy } from "./use-review-copy";

export const FEEDBACK_NAME = "Feedback";

const COUNT = new Intl.NumberFormat();

interface FeedbackListProps {
  children: ReactElement;
  copier: ReviewCopy;
  editor: EditorId | null;
  follow: FollowView;
  items: ReviewItem[];
  voice: Voice;
}

function FeedbackItems({
  copier,
  editor,
  follow,
  items,
  voice,
}: Omit<FeedbackListProps, "children">) {
  const isRunning = voice.analysis.kind === "running";
  const showsPage = new Set(items.map(({ page }) => page)).size > 1;
  const undoAsked = new Set(voice.session?.undoAsked);
  return (
    <ol aria-label={FEEDBACK_NAME} className="dt-voice-list">
      {items.map((item, index) => (
        <li key={item.id} ref={presence}>
          <FeedbackCard
            copier={copier}
            editor={editor}
            followCard={follow.cards[item.id]}
            isUndoAsked={undoAsked.has(item.id)}
            isUnderstanding={isRunning && item.kind === "passage"}
            item={item}
            number={index + 1}
            showsPage={showsPage}
            voice={voice}
          />
        </li>
      ))}
    </ol>
  );
}

export function FeedbackList(props: FeedbackListProps) {
  const headingId = useId();
  const { children, copier, follow, items, voice } = props;
  if (items.length === 0) {
    return children;
  }
  return (
    <section aria-labelledby={headingId} className="dt-voice-feedback">
      <div className="dt-voice-feedback-head">
        <h3>
          <span id={headingId}>{FEEDBACK_NAME}</span>
          <span className="dt-chip">{COUNT.format(items.length)}</span>
        </h3>
        <CopyFeedback
          copier={copier}
          follow={follow}
          items={items}
          voice={voice}
        />
      </div>
      {children}
      <FeedbackItems {...props} />
    </section>
  );
}
