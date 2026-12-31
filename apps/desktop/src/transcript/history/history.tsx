import type { KeyboardEvent } from "react";

import { commands, type Theme } from "../../app/contract.gen";
import { followSize } from "../../app/follow-size";
import { type Conversation, isLive } from "../reading/transcripts";
import { ConversationButton } from "./conversation-button";
import { dayName, useToday } from "./days";
import { ThemePicker } from "./theme-picker";

const STEPS = new Map([
  ["ArrowDown", 1],
  ["ArrowUp", -1],
]);
/** The bar stands in the middle of what the list leaves. */
const fitList = followSize(({ width }) => {
  void commands.fitList(width);
});
const DELETING = new Set(["Backspace", "Delete"]);

interface HistoryProps {
  /** The last one first. */
  conversations: Conversation[];
  isShown: boolean;
  onSelect: (id: string) => void;
  onTrash: (conversation: Conversation) => void;
  selectedId: string | null;
  theme: Theme;
}

export function History(props: HistoryProps) {
  return (
    <div
      className="list bg-list flex shrink-0 justify-end overflow-hidden"
      data-hidden={!props.isShown || undefined}
      inert={!props.isShown}
      ref={fitList}
    >
      <div className="flex w-(--list-width) shrink-0 flex-col">
        <Conversations {...props} />
        <ThemePicker current={props.theme} />
      </div>
    </div>
  );
}

function Conversations(props: HistoryProps) {
  const { conversations, onSelect, onTrash, selectedId } = props;
  const today = useToday();
  // Tab goes to the one that is read, and the arrows from there. A new one is not in the list yet.
  const tabStopId = selectedId ?? conversations.at(0)?.id;
  const days = Map.groupBy(conversations, ({ lastStartedAt }) =>
    dayName(lastStartedAt, today)
  );

  return (
    <nav
      aria-label="Conversations"
      className="hazy min-h-0 grow overflow-y-auto"
    >
      {/* Not the scroller itself, whose bar would move the window. */}
      <div
        className="min-h-full px-2.5 pt-15 pb-5"
        data-tauri-drag-region="deep"
      >
        {[...days].map(([day, recorded]) => (
          <section className="mb-4" key={day}>
            <h2 className="text-small text-soft px-2.5 pb-1 font-semibold">
              {day}
            </h2>
            <ul>
              {recorded.map((conversation) => (
                <li key={conversation.id}>
                  <ConversationButton
                    conversation={conversation}
                    isSelected={conversation.id === selectedId}
                    isTabStop={conversation.id === tabStopId}
                    onKeyDown={(event) => {
                      actOnKey(event, conversation, props);
                    }}
                    onSelect={onSelect}
                    onTrash={onTrash}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </nav>
  );
}

/** The arrows go from one to the next, and Delete moves it to the Trash, as in a list of the Finder. */
function actOnKey(
  event: KeyboardEvent,
  conversation: Conversation,
  { conversations, onSelect, onTrash }: HistoryProps
): void {
  const step = STEPS.get(event.key);
  if (step !== undefined) {
    event.preventDefault();
    const next = conversations[conversations.indexOf(conversation) + step];
    if (next) {
      onSelect(next.id);
      document
        .querySelector<HTMLElement>(`[data-conversation="${next.id}"]`)
        ?.focus();
    }
  } else if (DELETING.has(event.key) && !conversation.recordings.some(isLive)) {
    event.preventDefault();
    onTrash(conversation);
  }
}
