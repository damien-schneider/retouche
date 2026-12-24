import type { RefObject } from "react";

import { FitDrawing } from "../../../corners/fit-drawing";
import { measuredCornerOf } from "../../../corners/measure/measured-corner";
import { elementTag } from "../../../panel/element-names";
import { isSubmitEnter } from "../../../picker/aim/keyboard";
import { ElementTypography } from "../../../picker/element/element-typography";
import { NoteForm } from "../../../picker/notes/note-form";
import { ArrowUpIcon, ChevronDownIcon } from "../../../shell/icons";
import { LiveElementCode } from "./live-element-code";
import { PICKING_BAR_ROOM } from "./picking-bar";
import type { LiveNotes } from "./use-live-notes";

export const SEND_NOTE_NAME = "Send note";
export const STYLES_NAME = "Styles";

function SendRow({ hasText }: { hasText: boolean }) {
  return (
    <div className="dt-note-foot">
      <span className="dt-note-hint">
        {hasText ? (
          <>
            <kbd>↵</kbd> send <kbd>esc</kbd> discard
          </>
        ) : (
          <>
            <kbd>esc</kbd> close
          </>
        )}
      </span>
      <button
        aria-label={SEND_NOTE_NAME}
        className="icon-btn dt-note-add"
        disabled={!hasText}
        title={`${SEND_NOTE_NAME} (↵)`}
        type="submit"
      >
        <ArrowUpIcon />
      </button>
    </div>
  );
}

/** What the page alone tells about an element. */
function MeasuredStyles({ element }: { element: Element }) {
  const corner = measuredCornerOf(element);
  return (
    <div className="dt-live-facts">
      <ElementTypography element={element} />
      {corner && (
        <FitDrawing finding={{ ...corner, component: null, container: null }} />
      )}
    </div>
  );
}

function ElementStyles({
  element,
  isOpen,
  onToggle,
  subject,
}: {
  element: Element;
  isOpen: boolean;
  onToggle: () => void;
  subject: string;
}) {
  return (
    <>
      <button
        aria-expanded={isOpen}
        className="dt-element-code-head dt-live-facts-toggle"
        onClick={onToggle}
        type="button"
      >
        <strong>{subject}</strong>
        <span>{STYLES_NAME}</span>
        <ChevronDownIcon />
      </button>
      {isOpen && <MeasuredStyles element={element} />}
    </>
  );
}

export function LiveNoteCard({
  element,
  layerRef,
  notes,
}: {
  element: Element;
  layerRef: RefObject<HTMLElement | null>;
  notes: LiveNotes;
}) {
  const { draft, isInspecting, readCode, send, setDraft, setIsInspecting } =
    notes;
  const subject = elementTag(null, element.localName);
  return (
    <NoteForm
      actions={<SendRow hasText={draft.trim() !== ""} />}
      bottomRoom={PICKING_BAR_ROOM}
      draft={draft}
      element={element}
      layerRef={layerRef}
      onDraft={setDraft}
      onKey={(event) => {
        if (isSubmitEnter(event.nativeEvent)) {
          event.preventDefault();
          send();
        }
      }}
      onSubmit={send}
      placeholder="What should change?"
      subject={subject}
    >
      <div className="dt-element-code">
        <ElementStyles
          element={element}
          isOpen={isInspecting}
          onToggle={() => {
            setIsInspecting(!isInspecting);
          }}
          subject={subject}
        />
        <LiveElementCode
          element={element}
          isHidden={isInspecting}
          readCode={readCode}
        />
      </div>
    </NoteForm>
  );
}
