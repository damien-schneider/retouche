import { useState } from "react";

import type { OverrideInstance } from "../../fiber/scan-overrides";
import { contextOf, type ElementContext, locate } from "./element-context";

export interface Note {
  context: ElementContext;
  element: Element;
  id: number;
  text: string;
}

export interface NoteCardTarget {
  element: Element;
  noteId: number | null;
}

export interface OpenCard extends NoteCardTarget {
  opening: number;
}

export interface Notes {
  card: OpenCard | null;
  clear: () => void;
  close: () => void;
  commit: () => Note[];
  draft: string;
  forgetRemoved: () => void;
  list: Note[];
  open: (target: NoteCardTarget) => void;
  remove: (id: number) => void;
  /** The notes the last clear or delete took, while that can be undone. */
  removed: Note[] | null;
  restore: () => void;
  setDraft: (draft: string) => void;
}

let nextNoteId = 1;
let openings = 0;

function takeOpening(): number {
  openings += 1;
  return openings;
}

function committed(
  list: Note[],
  card: NoteCardTarget,
  options: { draft: string; instances: OverrideInstance[] }
): Note[] {
  const text = options.draft.trim();
  if (text === "") {
    return list;
  }
  if (card.noteId !== null) {
    return list.map((note) =>
      note.id === card.noteId ? { ...note, text } : note
    );
  }
  const { element } = card;
  const context = contextOf(element, options.instances);
  return [...list, { context, element, id: nextNoteId++, text }];
}

function useUndoableList() {
  const [list, setList] = useState<Note[]>([]);
  const [removed, setRemoved] = useState<Note[] | null>(null);
  return {
    drop: (isKept: (note: Note) => boolean): Note[] => {
      const kept = list.filter(isKept);
      setRemoved(list.filter((note) => !isKept(note)));
      setList(kept);
      return kept;
    },
    forgetRemoved: () => {
      setRemoved(null);
    },
    list,
    removed,
    // Ids only grow, so sorting by id puts each note back where it was.
    restore: () => {
      setList([...list, ...(removed ?? [])].toSorted((a, b) => a.id - b.id));
      setRemoved(null);
    },
    setList,
  };
}

export function useNotes(
  instances: OverrideInstance[],
  components: readonly string[]
): Notes {
  const { drop, list, setList, ...undo } = useUndoableList();
  const [card, setCard] = useState<OpenCard | null>(null);
  const [draft, setDraft] = useState("");
  const commit = () => {
    setCard(null);
    setDraft("");
    if (card !== null && card.noteId !== null && draft.trim() === "") {
      return drop(({ id }) => id !== card.noteId);
    }
    const next = card ? committed(list, card, { draft, instances }) : list;
    setList(next);
    return next;
  };

  return {
    ...undo,
    card,
    clear: () => {
      drop(() => false);
      setCard(null);
      setDraft("");
    },
    close: () => {
      setCard(null);
      setDraft("");
    },
    commit,
    draft,
    list,
    open: (target) => {
      const kept = draft.trim() === "" ? list : commit();
      locate(target.element, components);
      setCard({ ...target, opening: takeOpening() });
      setDraft(kept.find(({ id }) => id === target.noteId)?.text ?? "");
    },
    remove: (id) => {
      drop((note) => note.id !== id);
      if (card?.noteId === id) {
        setCard(null);
        setDraft("");
      }
    },
    setDraft,
  };
}
