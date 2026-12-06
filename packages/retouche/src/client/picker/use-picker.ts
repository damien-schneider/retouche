import { useEffect, useState } from "react";

import type { OverrideInstance } from "../fiber/scan-overrides";
import { elementTag } from "../panel/element-names";
import { COPY_FEEDBACK_MS } from "../shell/prompt-button";
import type { LayerNavigation } from "../use-layer-navigation";
import {
  componentOf,
  contextOf,
  innermostInstance,
  locate,
  sitesOf,
} from "./notes/element-context";
import { formatNote, formatNotes, type NoteFacts } from "./notes/note-format";
import { type Note, type Notes, useNotes } from "./notes/use-notes";

export interface CopyFeedback {
  id: number;
  kind: "copied" | "failed";
  subject: string | null;
}

export interface Picker {
  components: readonly string[];
  copyAll: () => void;
  copyElement: (element: Element, note: string) => void;
  escape: () => void;
  feedback: CopyFeedback | null;
  inspect: (element: Element) => void;
  isActive: boolean;
  isPicking: boolean;
  notes: Notes;
  pick: (element: Element) => void;
  saveAndCopyAll: () => void;
  stop: () => void;
  toggle: () => void;
}

let feedbackCount = 0;

function takeFeedbackId(): number {
  feedbackCount += 1;
  return feedbackCount;
}

function useCopy() {
  const [feedback, setFeedback] = useState<CopyFeedback | null>(null);
  useEffect(() => {
    if (!feedback) {
      return;
    }
    const timer = window.setTimeout(() => {
      setFeedback(null);
    }, COPY_FEEDBACK_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [feedback]);

  const copy = async (text: Promise<string>, subject: string | null) => {
    const id = takeFeedbackId();
    setFeedback({ id, kind: "copied", subject });
    try {
      await writeClipboard(text);
    } catch {
      setFeedback((current) =>
        current?.id === id ? { ...current, kind: "failed" } : current
      );
    }
  };
  return { copy, feedback };
}

async function textBlob(text: Promise<string>): Promise<Blob> {
  return new Blob([await text], { type: "text/plain" });
}

// Handing the clipboard a pending text keeps the key press's permission to write while sites settle.
async function writeClipboard(text: Promise<string>): Promise<void> {
  if (typeof ClipboardItem === "undefined") {
    await navigator.clipboard.writeText(await text);
    return;
  }
  const item = new ClipboardItem({ "text/plain": textBlob(text) });
  await navigator.clipboard.write([item]);
}

async function factsOf(
  list: Note[],
  components: readonly string[]
): Promise<NoteFacts[]> {
  return await Promise.all(
    list.map(async ({ context, element, text }) => ({
      context,
      note: text,
      sites: await sitesOf(element, components),
    }))
  );
}

async function elementNote(
  element: Element,
  note: string,
  { components, instances }: Pick<CopyScope, "components" | "instances">
): Promise<string> {
  const sites = await sitesOf(element, components);
  const context = contextOf(element, instances);
  return formatNote({ context, note, sites });
}

function showInPanel(options: {
  components: readonly string[];
  element: Element;
  instances: OverrideInstance[];
  navigation: LayerNavigation;
}): void {
  const { components, element, instances, navigation } = options;
  const instance = innermostInstance(element, instances);
  if (instance) {
    navigation.select(instance, instances);
  } else {
    locate(element, components);
    navigation.inspectElement(element);
  }
}

function usePickMode() {
  const [isPicking, setIsPicking] = useState(false);
  const leave = () => {
    setIsPicking(false);
  };
  const enter = () => {
    setIsPicking(true);
  };
  return { enter, isPicking, leave };
}

function openNewNote(notes: Notes, element: Element): void {
  const { card } = notes;
  if (card?.element !== element || card.noteId !== null) {
    notes.open({ element, noteId: null });
  }
}

interface CopyScope {
  components: readonly string[];
  copy: (text: Promise<string>, subject: string | null) => Promise<void>;
  instances: OverrideInstance[];
  leave: () => void;
  notes: Notes;
}

function copyActions(
  scope: CopyScope
): Pick<Picker, "copyAll" | "copyElement" | "saveAndCopyAll"> {
  const { components, copy, leave, notes } = scope;
  const copyNotes = async (list: Note[]) =>
    formatNotes(await factsOf(list, components));
  return {
    copyAll: () => {
      void copy(copyNotes(notes.list), null);
    },
    copyElement: (element, note) => {
      void copy(
        elementNote(element, note.trim(), scope),
        elementTag(componentOf(element), element.localName)
      );
      notes.close();
      leave();
    },
    saveAndCopyAll: () => {
      const saved = notes.commit();
      if (saved.length > 0) {
        void copy(copyNotes(saved), null);
      }
      leave();
    },
  };
}

export function usePicker(
  navigation: LayerNavigation,
  instances: OverrideInstance[],
  components: readonly string[]
): Picker {
  const { enter, isPicking, leave } = usePickMode();
  const notes = useNotes(instances, components);
  const { copy, feedback } = useCopy();
  const stop = () => {
    notes.commit();
    leave();
  };

  return {
    ...copyActions({ components, copy, instances, leave, notes }),
    components,
    escape: () => {
      if (notes.card === null) {
        stop();
      } else {
        notes.close();
      }
    },
    feedback,
    inspect: (element) => {
      stop();
      showInPanel({ components, element, instances, navigation });
    },
    isActive: isPicking || notes.card !== null,
    isPicking,
    notes,
    pick: (element) => {
      openNewNote(notes, element);
    },
    stop,
    toggle: () => {
      if (isPicking) {
        stop();
      } else {
        enter();
      }
    },
  };
}
