import { type KeyboardEvent, type RefObject, useEffect } from "react";

import { elementTag } from "../../panel/element-names";
import { ArrowUpIcon, CopyIcon, TrashIcon } from "../../shell/icons";
import { startsInWidget } from "../../shell/widget-events";
import { isApplePlatform, isSubmitEnter, matchesHotkey } from "../aim/keyboard";
import { ElementCode } from "../element/element-code";
import { useComponentName } from "../element/located-sites";
import type { Picker } from "../use-picker";
import { NoteForm } from "./note-form";
import type { OpenCard } from "./use-notes";

interface CardProps {
  card: OpenCard;
  layerRef: RefObject<HTMLElement | null>;
  picker: Picker;
}

function useSaveOnPressOutside({ isPicking, notes }: Picker): void {
  useEffect(() => {
    if (isPicking) {
      return;
    }
    const saveOutside = (event: PointerEvent) => {
      if (!startsInWidget(event)) {
        notes.commit();
      }
    };
    window.addEventListener("pointerdown", saveOutside, true);
    return () => {
      window.removeEventListener("pointerdown", saveOutside, true);
    };
  }, [isPicking, notes]);
}

function submit({ card, picker }: CardProps): void {
  const { notes } = picker;
  if (notes.draft.trim() !== "" || card.noteId !== null) {
    notes.commit();
  } else {
    picker.copyElement(card.element, "");
  }
}

function onFieldKey(
  event: KeyboardEvent<HTMLTextAreaElement>,
  props: CardProps
) {
  const key = event.nativeEvent;
  const field = event.currentTarget;
  const { picker } = props;
  if (key.isComposing) {
    return;
  }
  if (key.key === "Escape") {
    picker.notes.close();
  } else if (matchesHotkey(key, "mod+enter")) {
    picker.saveAndCopyAll();
  } else if (
    matchesHotkey(key, "mod+c") &&
    field.selectionStart === field.selectionEnd
  ) {
    picker.copyElement(props.card.element, picker.notes.draft);
  } else if (isSubmitEnter(key)) {
    submit(props);
  } else {
    return;
  }
  event.preventDefault();
}

function CardHint({
  hasText,
  isEditing,
}: {
  hasText: boolean;
  isEditing: boolean;
}) {
  const mod = isApplePlatform() ? "⌘" : "Ctrl ";
  if (isEditing) {
    return (
      <span className="dt-note-hint">
        <kbd>↵</kbd> {hasText ? "save" : "remove"}
      </span>
    );
  }
  return hasText ? (
    <span className="dt-note-hint">
      <kbd>↵</kbd> add <kbd>{mod}↵</kbd> copy all
    </span>
  ) : (
    <span className="dt-note-hint">
      <kbd>↵</kbd> copy element
    </span>
  );
}

function CardActions(props: CardProps) {
  const { card, picker } = props;
  const { element, noteId } = card;
  const hasText = Boolean(picker.notes.draft.trim());
  const mod = isApplePlatform() ? "⌘" : "Ctrl+";
  return (
    <div className="dt-note-foot">
      <CardHint hasText={hasText} isEditing={noteId !== null} />
      <button
        aria-label="Copy this element"
        className="icon-btn"
        onClick={() => {
          picker.copyElement(element, picker.notes.draft);
        }}
        title={`Copy this element and its note (${mod}C)`}
        type="button"
      >
        <CopyIcon />
      </button>
      {noteId !== null && (
        <button
          aria-label="Delete note"
          className="icon-btn"
          onClick={() => {
            picker.notes.remove(noteId);
          }}
          title="Delete note"
          type="button"
        >
          <TrashIcon />
        </button>
      )}
      <button
        aria-label={noteId === null ? "Add note" : "Save note"}
        className="icon-btn dt-note-add"
        disabled={!hasText}
        title={noteId === null ? "Add note (↵)" : "Save note (↵)"}
        type="submit"
      >
        <ArrowUpIcon />
      </button>
    </div>
  );
}

export function NoteCard(props: CardProps) {
  const { card, layerRef, picker } = props;
  useSaveOnPressOutside(picker);
  const component = useComponentName(card.element);
  const subject = elementTag(component, card.element.localName);

  return (
    <NoteForm
      actions={<CardActions {...props} />}
      draft={picker.notes.draft}
      element={card.element}
      layerRef={layerRef}
      onDraft={picker.notes.setDraft}
      onKey={(event) => {
        onFieldKey(event, props);
      }}
      onSubmit={() => {
        submit(props);
      }}
      placeholder={card.noteId === null ? "Add a note…" : "Edit the note…"}
      subject={subject}
    >
      <ElementCode
        components={picker.components}
        element={card.element}
        onInspect={() => {
          picker.inspect(card.element);
        }}
        subject={subject}
      />
    </NoteForm>
  );
}
