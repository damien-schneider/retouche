import { useEffect, useEffectEvent, useRef, useState } from "react";

import { presence } from "../../motion/presence";
import { claimLostFocus } from "../../shell/focused-element";
import { CheckIcon, CopyIcon, TrashIcon } from "../../shell/icons";
import { isApplePlatform } from "../aim/keyboard";
import type { Picker } from "../use-picker";
import type { Notes } from "./use-notes";

const UNDO_MS = 6000;

function AimHint() {
  return (
    <span className="dt-tray-hint">
      <span className="dt-tray-touch">Tap an element to add a note</span>
      <span className="dt-tray-keys">
        <kbd>Tab</kbd>
        <kbd>↑↓</kbd> aim <kbd>↵</kbd> note{" "}
        <kbd>{isApplePlatform() ? "⌘C" : "Ctrl C"}</kbd> copy <kbd>Esc</kbd>{" "}
        done
      </span>
    </span>
  );
}

function TrayStatus({ picker }: { picker: Picker }) {
  const { feedback, notes } = picker;
  const count = notes.list.length;
  if (feedback?.kind === "failed") {
    return <span className="dt-tray-error">Copy failed</span>;
  }
  if (feedback !== null && feedback.subject !== null) {
    return (
      <span className="dt-tray-done" key={feedback.id}>
        <CheckIcon />
        Copied <strong>{feedback.subject}</strong>
      </span>
    );
  }
  if (notes.removed !== null) {
    const removed = notes.removed.length;
    return (
      <span className="dt-tray-count" key="removed">
        {removed === 1 ? "Note deleted" : `${removed} notes deleted`}
      </span>
    );
  }
  if (count > 0) {
    return (
      <span className="dt-tray-count">
        <span className="dt-tray-num" key={count}>
          {count}
        </span>
        {count === 1 ? "note" : "notes"}
      </span>
    );
  }
  return <AimHint />;
}

// The undo stays while the pointer is on the tray, so reaching for it never loses it.
function useUndoWindow(notes: Notes) {
  const [isHovered, setIsHovered] = useState(false);
  const forget = useEffectEvent(() => {
    notes.forgetRemoved();
  });
  useEffect(() => {
    if (notes.removed === null || isHovered) {
      return;
    }
    const timer = window.setTimeout(forget, UNDO_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [notes.removed, isHovered]);
  return {
    onPointerEnter: () => {
      setIsHovered(true);
    },
    onPointerLeave: () => {
      setIsHovered(false);
    },
  };
}

function UndoButton({ notes }: { notes: Notes }) {
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // The trash it replaces took focus with it.
    claimLostFocus(buttonRef.current);
  }, []);

  return (
    <button
      className="dt-copy"
      onClick={notes.restore}
      ref={buttonRef}
      type="button"
    >
      <span>Undo</span>
    </button>
  );
}

function TrayActions({ picker }: { picker: Picker }) {
  const { feedback, notes } = picker;
  const isCopied = feedback?.kind === "copied" && feedback.subject === null;
  return (
    <>
      {notes.removed !== null && <UndoButton notes={notes} />}
      {notes.list.length > 0 && (
        <>
          <button className="dt-copy" onClick={picker.copyAll} type="button">
            <span aria-hidden={isCopied}>
              <CopyIcon />
              Copy all
            </span>
            <span aria-hidden={!isCopied}>
              <CheckIcon />
              Copied
            </span>
          </button>
          <button
            aria-label="Clear notes"
            className="icon-btn dt-tray-clear"
            onClick={notes.clear}
            title="Clear notes"
            type="button"
          >
            <TrashIcon />
          </button>
        </>
      )}
    </>
  );
}

function TraySection({
  hasActions,
  picker,
}: {
  hasActions: boolean;
  picker: Picker;
}) {
  const undoWindow = useUndoWindow(picker.notes);
  return (
    <section
      aria-label="Notes"
      className="dt-tray glass"
      ref={presence}
      {...undoWindow}
    >
      <span aria-live="polite" className="dt-tray-status">
        <TrayStatus picker={picker} />
      </span>
      {hasActions && <TrayActions picker={picker} />}
    </section>
  );
}

export function NotesTray({ picker }: { picker: Picker }) {
  const { feedback, notes } = picker;
  const hasActions = notes.list.length > 0 || notes.removed !== null;
  const announces = feedback?.kind === "failed" || Boolean(feedback?.subject);
  if (!(picker.isPicking || hasActions || announces)) {
    return null;
  }
  return <TraySection hasActions={hasActions} picker={picker} />;
}
