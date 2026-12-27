import { presence } from "../../../motion/presence";
import { AimHint, NoteCount, TrayDock } from "../../../picker/notes/tray";
import type { Dock } from "../../../surface/use-dock";
import type { Live } from "../../live";
import { UploadStatus } from "../panel/upload-status";
import type { LiveNotes } from "./use-live-notes";

export const NOTES_NAME = "Notes";

interface TrayProps {
  dock: Dock;
  isPanelOpen: boolean;
  live: Live;
  notes: LiveNotes;
}

/** Where the notes are. Without a route to send them to, they wait in the panel. */
function NotesStatus({ isPanelOpen, live, notes }: Omit<TrayProps, "dock">) {
  // An open panel says it already.
  if (live.problem === "save-failed" && !isPanelOpen) {
    return (
      <span className="dt-tray-error" role="alert">
        Couldn’t save your last note. Open Retouche to see why.
      </span>
    );
  }
  const { length: count } = notes.list;
  if (count === 0) {
    return <AimHint />;
  }
  return live.upload === null ? (
    <span role="status">
      <NoteCount count={count} />
    </span>
  ) : (
    <UploadStatus onRetry={live.actions.retry} upload={live.upload} />
  );
}

export function LiveNotesTray({ dock, isPanelOpen, live, notes }: TrayProps) {
  return (
    <TrayDock dock={dock} isPanelOpen={isPanelOpen}>
      <section
        aria-label={NOTES_NAME}
        className="dt-tray dt-live-tray glass"
        ref={presence}
      >
        <NotesStatus isPanelOpen={isPanelOpen} live={live} notes={notes} />
      </section>
    </TrayDock>
  );
}
