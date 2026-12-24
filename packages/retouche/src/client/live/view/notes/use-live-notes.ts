import { useState } from "react";

import type { MarkedNote } from "../../../picker/notes/note-markers";
import type { Live, LiveActions } from "../../live";

interface OpenNote {
  element: Element;
  /** Changes with every pick, so the card is placed again and its field takes the focus back. */
  opening: number;
}

interface NoteCardState {
  card: OpenNote | null;
  closeIfEmpty: () => void;
  /** Closes it when its element left the page. What is typed stays. */
  closeIfGone: () => void;
  discard: () => void;
  draft: string;
  /** Opens the card on an element, with what is already typed. */
  pick: (element: Element) => void;
  setDraft: (draft: string) => void;
}

export interface LiveNotes extends NoteCardState {
  isInspecting: boolean;
  isPicking: boolean;
  list: MarkedNote<string>[];
  readCode: LiveActions["readCode"];
  send: () => void;
  setIsInspecting: (isInspecting: boolean) => void;
  start: () => void;
  /** Leaves the page. What is typed stays for the next `start`. */
  stop: () => void;
}

function useNoteCard(): NoteCardState {
  const [card, setCard] = useState<OpenNote | null>(null);
  const [draft, setDraft] = useState("");
  return {
    card,
    closeIfEmpty: () => {
      if (draft.trim() === "") {
        setCard(null);
      }
    },
    closeIfGone: () => {
      if (card?.element.isConnected === false) {
        setCard(null);
      }
    },
    discard: () => {
      setCard(null);
      setDraft("");
    },
    draft,
    pick: (element) => {
      setCard({ element, opening: (card?.opening ?? 0) + 1 });
    },
    setDraft,
  };
}

export function useLiveNotes({
  actions,
  session,
}: Pick<Live, "actions" | "session">): LiveNotes {
  const [isPicking, setIsPicking] = useState(false);
  const [written, setWritten] = useState<MarkedNote<string>[]>([]);
  const [isInspecting, setIsInspecting] = useState(false);
  const note = useNoteCard();
  const passageIds = new Set(session?.passages.map(({ id }) => id));

  return {
    ...note,
    isInspecting,
    isPicking,
    list: written.filter(({ id }) => passageIds.has(id)),
    readCode: actions.readCode,
    send: () => {
      const text = note.draft.trim();
      if (note.card === null || text === "") {
        return;
      }
      const { element } = note.card;
      const id = actions.write(element, text);
      setWritten([...written, { element, id, text }]);
      note.discard();
    },
    setIsInspecting,
    start: () => {
      note.closeIfGone();
      setIsPicking(true);
    },
    stop: () => {
      note.closeIfEmpty();
      setIsPicking(false);
    },
  };
}
