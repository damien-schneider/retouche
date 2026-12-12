import type { MouseEvent, Ref } from "react";

import { clock } from "../../../clock";
import { locationText } from "../../../element-markdown";
import type { EditorId, VoiceSite } from "../../../protocol";
import type { ReviewItem } from "../../../voice/review-items";
import { itemMarkdown } from "../../../voice/voice-markdown";
import { EDITOR_NAME, EditorLink } from "../../code/code-panel";
import { editorUrl } from "../../code/editor-url";
import { elementTag } from "../../panel/element-names";
import {
  AlertIcon,
  CheckIcon,
  CloseIcon,
  CopyIcon,
  UndoIcon,
} from "../../shell/icons";
import { EditTurnView, liveTurn } from "../edits/edit-turn";
import { type FollowCard, FollowStatus } from "../follow/follow-status";
import { landFromCaption, landFromDraft } from "../view/run/card-landing";
import type { Voice } from "../voice";
import { FeedbackFigure } from "./figure/feedback-figure";
import { PointedAttachments } from "./pointed-attachments";
import type { CopyRequest, ReviewCopy } from "./use-review-copy";

export const COPY_NAME = "Copy";
export const DISMISS_NAME = "Dismiss";
export const UNDO_NAME = "Ask the agent to undo";

const ITEM_TOOLS = {
  dismiss: { icon: <CloseIcon />, label: DISMISS_NAME },
  undo: { icon: <UndoIcon />, label: UNDO_NAME },
} as const;

const COPY_FACES = { copied: "Copied", failed: "Copy failed" } as const;

export function CopyButton({
  copier,
  label,
  request,
  variant,
}: {
  copier: ReviewCopy;
  label: string;
  request: Omit<CopyRequest, "anchor">;
  variant?: "icon" | "primary" | undefined;
}) {
  const state = copier.stateOf(request.key);
  const face = state === "working" ? null : state;
  const isIcon = variant === "icon";
  const words = (text: string) => (isIcon ? null : text);
  const name = face === null ? label : COPY_FACES[face];
  return (
    <button
      aria-busy={state === "working"}
      aria-label={isIcon ? name : undefined}
      className="dt-copy dt-voice-copy"
      data-variant={variant}
      disabled={state === "working"}
      onClick={(event: MouseEvent<HTMLButtonElement>) => {
        void copier.copy({ ...request, anchor: event.currentTarget });
      }}
      title={isIcon ? label : undefined}
      type="button"
    >
      <span aria-hidden={face !== null}>
        <CopyIcon />
        {words(label)}
      </span>
      <span aria-hidden={face !== "failed"} data-failed="true">
        <AlertIcon />
        {words(COPY_FACES.failed)}
      </span>
      <span aria-hidden={face !== "copied"}>
        <CheckIcon />
        {words(COPY_FACES.copied)}
      </span>
    </button>
  );
}

function SiteEditorLink({
  editor,
  site,
}: {
  editor: EditorId;
  site: VoiceSite;
}) {
  if (site.absolutePath === null) {
    return null;
  }
  const href = editorUrl(editor, {
    absolutePath: site.absolutePath,
    column: null,
    line: site.line,
  });
  return (
    <EditorLink href={href} title={`${EDITOR_NAME}: ${locationText(site)}`} />
  );
}

function CardMeta({
  item,
  showsPage,
}: {
  item: ReviewItem;
  showsPage: boolean;
}) {
  // A passage names what it pointed at in its attachments.
  const element =
    item.kind === "feedback" ? (item.moment?.element ?? null) : null;
  const site = locationText(
    element?.callSite ?? element?.componentSite ?? null
  );
  return (
    <p className="dt-voice-meta">
      <time>{clock(item.saidAtMs)}</time>
      {element && (
        <code title={site ?? undefined}>
          {elementTag(element.component, element.tag)}
        </code>
      )}
      {showsPage && <span>{item.page}</span>}
    </p>
  );
}

export interface CardProps {
  copier: ReviewCopy;
  editor: EditorId | null;
  followCard: FollowCard | undefined;
  isUndoAsked: boolean;
  isUnderstanding: boolean;
  item: ReviewItem;
  number: number;
  onDismiss: () => void;
  ref?: Ref<HTMLElement>;
  showsPage: boolean;
  voice: Voice;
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
  if (item.kind !== "feedback" || isUndoAsked) {
    return null;
  }
  const tool = followCard?.state === "applied" ? "undo" : "dismiss";
  const { icon, label } = ITEM_TOOLS[tool];
  return (
    <button
      aria-label={label}
      className="icon-btn"
      onClick={() => {
        if (tool === "dismiss") {
          onDismiss();
        } else {
          voice.actions.undo(item.id);
        }
      }}
      title={label}
      type="button"
    >
      {icon}
    </button>
  );
}

function CardTools(
  props: Omit<CardProps, "isUnderstanding" | "ref" | "showsPage">
) {
  const { copier, editor, item, number } = props;
  const element = item.moment?.element ?? null;
  const site = element?.callSite ?? element?.componentSite ?? null;
  return (
    <div className="dt-voice-card-tools">
      <CopyButton
        copier={copier}
        label={COPY_NAME}
        request={{
          format: ([copied]) => (copied ? itemMarkdown(copied, number) : ""),
          items: [item],
          key: item.id,
        }}
        variant="icon"
      />
      {editor && site && <SiteEditorLink editor={editor} site={site} />}
      <ItemTool {...props} />
    </div>
  );
}

// What a card shows above its bubble: the feedback's figure, or what the passage pointed at.
function CardPicture({ item, voice }: Pick<CardProps, "item" | "voice">) {
  if (item.kind === "passage") {
    return <PointedAttachments moments={item.pointed} voice={voice} />;
  }
  return (
    item.moment && (
      <FeedbackFigure moment={item.moment} seed={item.id} voice={voice} />
    )
  );
}

export function FeedbackCard(props: CardProps) {
  const {
    followCard,
    isUndoAsked,
    isUnderstanding,
    item,
    ref,
    showsPage,
    voice,
  } = props;
  const isFeedback = item.kind === "feedback";
  const edit = liveTurn(voice.edits, (card) => card === item.id);
  return (
    <article
      className="dt-voice-card"
      data-kind={item.kind}
      data-understanding={isUnderstanding}
      ref={ref}
    >
      <CardPicture item={item} voice={voice} />
      <div className="dt-voice-bubble">
        <h3
          className="dt-card-title"
          ref={isFeedback ? landFromDraft : landFromCaption}
        >
          {isFeedback ? (
            item.title
          ) : (
            <q className={isUnderstanding ? "dt-voice-shimmer" : undefined}>
              {item.quote}
            </q>
          )}
        </h3>
        {isFeedback &&
          (edit === null ? (
            <FollowStatus card={followCard} isUndoAsked={isUndoAsked} />
          ) : (
            <EditTurnView edits={voice.edits} run={edit.run} turn={edit.turn} />
          ))}
        {isFeedback && item.detail && <p>{item.detail}</p>}
      </div>
      <footer>
        <CardMeta item={item} showsPage={showsPage} />
        <CardTools {...props} />
      </footer>
    </article>
  );
}
