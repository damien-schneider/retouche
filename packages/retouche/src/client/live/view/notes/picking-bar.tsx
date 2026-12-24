import { useId } from "react";

import type { Live } from "../../live";
import { LiveProblemNote } from "../live-problem";
import { UploadStatus } from "../panel/upload-status";
import type { LiveNotes } from "./use-live-notes";

export const PICKING_NAME = "Writing notes";
/** What the bar takes at the bottom of the screen. A card over it would hide Done, the only way out by touch. */
export const PICKING_BAR_ROOM = 64;
export const DONE_NAME = "Done";
/** Only while no card is open: Escape closes the card first. */
const ESCAPE_HINT = {
  "aria-keyshortcuts": "Escape",
  title: `${DONE_NAME} (Esc)`,
};

function countOf(notes: number): string {
  return notes === 1 ? "1 note" : `${notes} notes`;
}

/** Where the notes are. Without a route to send them to, they wait in the panel. */
function NotesStatus({
  count,
  live: { actions, upload },
}: {
  count: number;
  live: Live;
}) {
  return upload === null ? (
    <span className="dt-live-wait" role="status">
      {countOf(count)}
    </span>
  ) : (
    <UploadStatus onRetry={actions.retry} upload={upload} />
  );
}

export function PickingBar({ live, notes }: { live: Live; notes: LiveNotes }) {
  const problemId = useId();
  const isUnsaved = live.problem === "save-failed";
  return (
    <div
      aria-label={PICKING_NAME}
      className="dt-live-bar dt-live-picking glass"
      role="group"
    >
      {isUnsaved && <LiveProblemNote id={problemId} problem="save-failed" />}
      <div className="dt-live-bar-row">
        {notes.list.length > 0 && !isUnsaved ? (
          <NotesStatus count={notes.list.length} live={live} />
        ) : (
          <span className="dt-live-wait">Pick what you want to change</span>
        )}
        <span className="dt-live-bar-tools">
          <button
            className="dt-btn"
            onClick={notes.stop}
            type="button"
            {...(notes.card === null && ESCAPE_HINT)}
          >
            <span>{DONE_NAME}</span>
          </button>
        </span>
      </div>
    </div>
  );
}
