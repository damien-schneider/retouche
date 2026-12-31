import type { KeyboardEvent } from "react";

import { IconButton } from "../../ui/buttons";
import { duration } from "../../ui/duration";
import { TrashIcon } from "../../ui/icons";
import { type Conversation, isLive, viewsOf } from "../reading/transcripts";
import { timeName } from "./days";

interface ConversationButtonProps {
  conversation: Conversation;
  isSelected: boolean;
  isTabStop: boolean;
  onKeyDown: (event: KeyboardEvent) => void;
  onSelect: (id: string) => void;
  onTrash: (conversation: Conversation) => void;
}

export function ConversationButton(props: ConversationButtonProps) {
  const { conversation, isSelected, isTabStop, onSelect, onTrash } = props;
  const isRecording = conversation.recordings.some(isLive);
  return (
    <div className="group relative">
      <button
        aria-current={isSelected}
        className="group-hover:bg-fill aria-current:bg-fill-strong block w-full rounded-xl px-2.5 py-1.5 text-left group-hover:not-only:pr-10 group-has-focus-visible:not-only:pr-10"
        data-conversation={conversation.id}
        onClick={() => {
          onSelect(conversation.id);
        }}
        onKeyDown={props.onKeyDown}
        tabIndex={isTabStop ? 0 : -1}
        type="button"
      >
        <span className="block truncate">{title(conversation)}</span>
        <span className="text-small text-soft flex items-center whitespace-pre tabular-nums">
          {timeName(conversation.lastStartedAt)}
          {isRecording ? (
            <>
              <span
                aria-hidden
                className="bg-record mx-1.5 size-1.5 animate-pulse rounded-full"
              />
              Recording
            </>
          ) : (
            length(conversation)
          )}
        </span>
      </button>
      {!isRecording && (
        <IconButton
          className="text-soft hover:text-ink absolute top-1/2 right-1 -translate-y-1/2 opacity-0 group-hover:opacity-100 group-has-focus-visible:opacity-100"
          label="Move to the Trash"
          onClick={() => {
            onTrash(conversation);
          }}
          tabIndex={isTabStop ? 0 : -1}
        >
          <TrashIcon />
        </IconButton>
      )}
    </div>
  );
}

/** The first words said tell one conversation from another. */
function title(conversation: Conversation): string {
  const views = viewsOf(conversation);
  if (views.length === 0) {
    return "Can't be read";
  }
  const first = views
    .flatMap(({ answers }) => answers)
    .flatMap(({ sentences }) => sentences)
    .at(0);
  if (first) {
    return first.runs.map(({ text }) => text).join(" ");
  }
  return conversation.recordings.some(isLive)
    ? "Nothing said yet"
    : "Nothing said";
}

function length(conversation: Conversation): string {
  const views = viewsOf(conversation);
  const ms = views.reduce((sum, { lengthMs }) => sum + lengthMs, 0);
  return views.length === 0 ? "" : ` · ${duration(ms / 1000)}`;
}
