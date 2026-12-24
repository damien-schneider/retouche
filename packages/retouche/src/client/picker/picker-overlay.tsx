import { useRef } from "react";

import { ElementOutline } from "../dots/element-outline";
import type { Dock } from "../surface/use-dock";
import { matchesHotkey } from "./aim/keyboard";
import { COMPONENT_NAMING } from "./element/located-sites";
import { locate } from "./notes/element-context";
import { NoteCard } from "./notes/note-card";
import { NoteMarkers } from "./notes/note-markers";
import { NotesTray } from "./notes/notes-tray";
import { PickLayer, type Picking } from "./pick-layer";
import type { Picker } from "./use-picker";

function copiesOnKey(
  { copyElement, notes, saveAndCopyAll }: Picker,
  event: KeyboardEvent,
  aimed: Element | null
): boolean {
  if (matchesHotkey(event, "mod+enter") && notes.list.length > 0) {
    saveAndCopyAll();
    return true;
  }
  if (aimed && matchesHotkey(event, "mod+c")) {
    copyElement(aimed, "");
    return true;
  }
  return false;
}

function pickingOf(picker: Picker): Picking {
  const { components, inspect, notes, pick } = picker;
  return {
    handleKey: (event, aimed) => copiesOnKey(picker, event, aimed),
    inspect,
    naming: COMPONENT_NAMING,
    noted: notes.card?.element ?? null,
    onRest: (element) => {
      locate(element, components);
    },
    pick,
    pickNothing: () => {
      notes.commit();
    },
  };
}

/** What the notes draw over the page: their markers, and an outline around what the open one is about. */
function NotesOnPage({ picker: { isPicking, notes } }: { picker: Picker }) {
  const pageRef = useRef<HTMLDivElement>(null);
  const { card, list, open } = notes;
  const noted = card?.element ?? null;
  return (
    <div className="dt-notes-page" ref={pageRef}>
      {list.length > 0 && (
        <NoteMarkers
          isPicking={isPicking}
          layerRef={pageRef}
          list={list}
          noted={noted}
          onOpen={({ element, id }) => {
            open({ element, noteId: id });
          }}
          openId={card?.noteId ?? null}
        />
      )}
      <ElementOutline
        kind="picked"
        layerRef={pageRef}
        node={noted}
        tone="note"
      />
    </div>
  );
}

export function PickerOverlay({
  dock,
  isPanelOpen,
  picker,
}: {
  dock: Dock;
  isPanelOpen: boolean;
  picker: Picker;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const { card } = picker.notes;

  return (
    <>
      {picker.isPicking && <PickLayer picking={pickingOf(picker)} />}
      <NotesOnPage picker={picker} />
      <div className="dt-card-page" ref={cardRef}>
        {card && (
          <NoteCard
            card={card}
            key={card.opening}
            layerRef={cardRef}
            picker={picker}
          />
        )}
      </div>
      <div
        className="dt-tray-dock"
        data-bar-centered={dock.isCentered}
        data-bar-edge={dock.edge}
        data-panel={isPanelOpen ? dock.side : "none"}
        data-pinned={dock.isPinned}
      >
        <NotesTray picker={picker} />
      </div>
    </>
  );
}
