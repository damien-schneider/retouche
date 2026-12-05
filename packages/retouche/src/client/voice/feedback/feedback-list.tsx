import type { ReactElement } from "react";

import type { EditorId } from "../../../protocol";
import { conversationItems } from "../../../voice/review-items";
import { pendingPassages } from "../../../voice/session-items";
import { presence } from "../../motion/presence";
import type { FollowView } from "../follow/use-follow";
import type { Voice } from "../voice";
import { FeedbackCard } from "./feedback-card";
import type { ReviewCopy } from "./use-review-copy";

export const CONVERSATION_NAME = "Conversation";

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

export function Conversation({
  copier,
  editor,
  follow,
  tail,
  voice,
}: ConversationProps) {
  const items = voice.session ? conversationItems(voice.session) : [];
  const showsPage = new Set(items.map(({ page }) => page)).size > 1;
  const undoAsked = new Set(voice.session?.undoAsked);
  const beingRead = readIds(voice);
  return (
    <ol aria-label={CONVERSATION_NAME} className="dt-voice-list">
      {items.map((item, index) => (
        <li key={item.id} ref={presence}>
          <FeedbackCard
            copier={copier}
            editor={editor}
            followCard={follow.cards[item.id]}
            isUndoAsked={undoAsked.has(item.id)}
            isUnderstanding={beingRead.has(item.id)}
            item={item}
            number={index + 1}
            showsPage={showsPage}
            voice={voice}
          />
        </li>
      ))}
      {tail && <li>{tail}</li>}
    </ol>
  );
}
