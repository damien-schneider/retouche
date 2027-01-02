import { useEffect, useRef, useState } from "react";

import type { LevelFeed } from "../../../../packages/retouche/src/client/voice/view/composer/glow/glow-loop";
import type { Reading, RetoucheView } from "../app/contract.gen";
import { type Store, useStore } from "../app/store";
import { Conversation } from "./conversation/conversation";
import { ExactText } from "./exact-text";
import { History } from "./history/history";
import { ListDivider } from "./history/list-divider";
import { TrashToast } from "./history/trash-toast";
import type { TrashBin } from "./history/trash-with-undo";
import { Message } from "./message";
import { Quitting } from "./quitting";
import {
  type Conversation as Read,
  conversationsOf,
  type Transcripts,
  viewsOf,
} from "./reading/transcripts";
import { VoiceGlow } from "./voice-glow";

interface TranscriptProps {
  bin: TrashBin;
  /** How wide the list of conversations starts. */
  firstListWidth: number;
  retouche: Store<RetoucheView>;
  transcripts: Store<Transcripts>;
  voice: LevelFeed;
}

/** What an agent sees. It stays drawn while closed: it slides behind the bar with what it shows. */
export function Transcript(props: TranscriptProps) {
  const { bin, firstListWidth, retouche, transcripts, voice } = props;
  const { isQuitting, recorder, theme, transcript } = useStore(retouche);
  const { isListShown, isOpen, reading } = transcript;
  const read = useStore(transcripts);
  const [listWidth, setListWidth] = useState(firstListWidth);
  const page = useRef<HTMLElement>(null);
  const conversations = conversationsOf(read.all);

  useEffect(() => {
    if (isOpen) {
      // As its window takes the keyboard, WebKit picks the first button, and lights it.
      page.current?.focus();
    }
  }, [isOpen]);

  return (
    <main
      aria-label="Transcript"
      className="bg-surface fixed inset-0 flex outline-none"
      data-open={isOpen || undefined}
      ref={page}
      style={{ "--list-width": `min(${listWidth}px, 45vw)` }}
      tabIndex={-1}
    >
      <History
        conversations={conversations}
        isShown={isListShown}
        onSelect={(id) => {
          transcripts.set({ ...transcripts.get(), selectedId: id });
        }}
        onTrash={bin.move}
        selectedId={read.selectedId}
        theme={theme}
      />
      <section className="relative flex min-w-0 grow flex-col">
        {isListShown && (
          <ListDivider onResize={setListWidth} width={listWidth} />
        )}
        <Selected
          conversation={conversations.find(({ id }) => id === read.selectedId)}
          reading={reading}
          transcripts={read}
        />
        <TrashToast onUndo={bin.undo} trash={read.trash} />
      </section>
      <VoiceGlow isOn={isOpen && recorder.kind === "recording"} voice={voice} />
      {isQuitting && <Quitting />}
    </main>
  );
}

interface SelectedProps {
  /** Undefined for a new one, or when there is none to read. */
  conversation: Read | undefined;
  reading: Reading;
  transcripts: Transcripts;
}

function Selected({ conversation, reading, transcripts }: SelectedProps) {
  if (!conversation) {
    return <NothingToRead {...transcripts} />;
  }
  const [first] = conversation.recordings;
  if (
    first?.content.kind === "unreadable" &&
    viewsOf(conversation).length === 0
  ) {
    return (
      <Message
        text={first.content.reason}
        title="This recording can't be read"
      />
    );
  }
  return reading === "timeline" ? (
    <Conversation key={conversation.id} recordings={conversation.recordings} />
  ) : (
    <ExactText recordings={conversation.recordings} />
  );
}

function NothingToRead({ all, failure, isLoaded }: Transcripts) {
  if (failure !== null) {
    return <Message text={failure} title="Your recordings can't be listed" />;
  }
  return isLoaded ? (
    <Message
      text="Click Record, point at something and talk."
      title={all.length === 0 ? "No recordings yet" : "New conversation"}
    />
  ) : null;
}
