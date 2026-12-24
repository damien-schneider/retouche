import { type RefObject, useEffect, useRef } from "react";

import { ElementOutline } from "../../../dots/element-outline";
import { UNNAMED } from "../../../picker/element/element-naming";
import { NoteMarkers } from "../../../picker/notes/note-markers";
import { PickLayer } from "../../../picker/pick-layer";
import { useLatestEvent } from "../../../use-latest-event";
import { LiveNoteCard } from "./live-note-card";
import type { LiveNotes } from "./use-live-notes";

// Keys pressed in the overlay only arrive in its root, all others at the window. Taken before the
// page has them: a dialog of the site's own would otherwise close with the card.
function useEscape(
  layerRef: RefObject<HTMLElement | null>,
  onEscape: () => void
): void {
  const escape = useLatestEvent(onEscape);
  useEffect(() => {
    const listening = new AbortController();
    const onKeyDown = (event: Event) => {
      if (
        event instanceof KeyboardEvent &&
        event.key === "Escape" &&
        !event.isComposing
      ) {
        event.preventDefault();
        event.stopPropagation();
        escape();
      }
    };
    for (const place of [window, layerRef.current?.getRootNode()]) {
      place?.addEventListener("keydown", onKeyDown, {
        capture: true,
        signal: listening.signal,
      });
    }
    return () => {
      listening.abort();
    };
  }, [escape, layerRef]);
}

/** Over the page while elements are picked and written about. */
export function NotesLayer({ notes }: { notes: LiveNotes }) {
  const pageRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const { card, closeIfEmpty, discard, list, pick, stop } = notes;
  const noted = card?.element ?? null;
  useEscape(pageRef, card === null ? stop : discard);
  return (
    <>
      <PickLayer
        picking={{ noted, naming: UNNAMED, pick, pickNothing: closeIfEmpty }}
      />
      <div className="dt-notes-page" ref={pageRef}>
        {list.length > 0 && (
          <NoteMarkers
            isPicking
            layerRef={pageRef}
            list={list}
            noted={noted}
            onOpen={({ element }) => {
              pick(element);
            }}
            openId={null}
          />
        )}
        <ElementOutline
          kind="picked"
          layerRef={pageRef}
          node={noted}
          tone="note"
        />
      </div>
      <div className="dt-card-page" ref={cardRef}>
        {card && (
          <LiveNoteCard
            element={card.element}
            key={card.opening}
            layerRef={cardRef}
            notes={notes}
          />
        )}
      </div>
    </>
  );
}
