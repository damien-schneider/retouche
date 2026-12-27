import { type ReactNode, type RefObject, useRef, useState } from "react";

import type { VoiceSession, VoiceSessionSummary } from "../../../../protocol";
import { AlertIcon } from "../../../shell/icons";
import type { Recorder } from "../../voice";
import { SESSIONS_NAME } from "../spots/voice-head";
import { HistoryRow } from "./history-row";
import { useNow } from "./time-ago";

export const SAVED_SESSIONS_NAME = "Saved sessions";
export const TRY_AGAIN_NAME = "Try again";

const MISSING_NOTICE = "That session is gone, so it was taken off the list.";

export type HistoryState =
  | { kind: "failed" }
  | { kind: "loading" }
  | { kind: "ready"; sessions: readonly VoiceSessionSummary[] };

/** Where the saved sessions are read from. */
export interface SessionShelf {
  reload: () => Promise<void> | void;
  /** Tells whether it went. */
  remove: (id: string) => Promise<boolean>;
  state: HistoryState;
}

/** The tool a row has beside its delete. */
type RowTool = (entry: VoiceSessionSummary) => ReactNode;

function HistoryFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <p className="dt-voice-reason" role="alert">
      <AlertIcon />
      <span>Retouche couldn’t read your saved sessions.</span>
      <button className="dt-voice-link" onClick={onRetry} type="button">
        {TRY_AGAIN_NAME}
      </button>
    </p>
  );
}

interface HistoryPlace {
  notice: string | null;
  open: (id: string) => Promise<void>;
  // The session on its way, which takes a moment on a remote dev server.
  opening: string | null;
  remove: (id: string) => Promise<boolean>;
  retry: () => void;
  state: HistoryState;
}

function HistoryList({
  current,
  place,
  renderTool,
}: {
  current: VoiceSession | null;
  place: HistoryPlace;
  renderTool: RowTool | undefined;
}) {
  const { state } = place;
  const now = useNow();
  if (state.kind === "loading") {
    return <p className="dt-voice-note">Loading sessions…</p>;
  }
  if (state.kind === "failed") {
    return <HistoryFailed onRetry={place.retry} />;
  }
  if (state.sessions.length === 0) {
    return <p className="dt-voice-note">No saved sessions yet.</p>;
  }
  const showsPage = new Set(state.sessions.map(({ page }) => page)).size > 1;
  return (
    <ul aria-label={SAVED_SESSIONS_NAME} className="dt-voice-past-list">
      {state.sessions.map((entry) => (
        <HistoryRow
          entry={entry}
          isCurrent={entry.id === current?.id}
          isOpening={entry.id === place.opening}
          key={entry.id}
          now={now}
          onDelete={async () => await place.remove(entry.id)}
          onOpen={() => {
            void place.open(entry.id);
          }}
          showsPage={showsPage}
          tool={renderTool?.(entry)}
        />
      ))}
    </ul>
  );
}

function useHistoryPlace(options: {
  failedNotice: string;
  onOpened: () => void;
  shelf: SessionShelf;
  spot: RefObject<HTMLElement | null>;
  voice: Recorder;
}): HistoryPlace {
  const { failedNotice, onOpened, shelf, spot, voice } = options;
  const [notice, setNotice] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const open = async (id: string) => {
    // Two at once would leave the slower one shown, not the one asked for last.
    if (opening !== null) {
      return;
    }
    setNotice(null);
    setOpening(id);
    const outcome = await voice.actions.openSession(id);
    setOpening(null);
    if (outcome === "found") {
      onOpened();
      return;
    }
    setNotice(outcome === "missing" ? MISSING_NOTICE : failedNotice);
    // Reading the list again only helps when the session is gone; with the dev
    // server down it would swap the list for a second error about the same cause.
    if (outcome === "missing") {
      await shelf.reload();
      spot.current?.focus();
    }
  };
  const remove = async (id: string) => {
    const isDeleted = await shelf.remove(id);
    if (isDeleted) {
      spot.current?.focus();
    }
    return isDeleted;
  };
  const retry = () => {
    spot.current?.focus();
    void shelf.reload();
  };
  return { notice, open, opening, remove, retry, state: shelf.state };
}

export function HistorySpot({
  failedNotice,
  onOpened,
  renderTool,
  shelf,
  voice,
}: {
  /** What to say when a session can't be opened. */
  failedNotice: string;
  onOpened: () => void;
  renderTool?: RowTool;
  shelf: SessionShelf;
  voice: Recorder;
}) {
  const spot = useRef<HTMLElement>(null);
  const { session } = voice;
  const current =
    session !== null && session.passages.length > 0 ? session : null;
  const place = useHistoryPlace({ failedNotice, onOpened, shelf, spot, voice });
  return (
    <section
      aria-label={SESSIONS_NAME}
      className="dt-voice-history"
      ref={spot}
      tabIndex={-1}
    >
      <HistoryList current={current} place={place} renderTool={renderTool} />
      {place.notice !== null && (
        <p className="dt-voice-note" role="status">
          {place.notice}
        </p>
      )}
    </section>
  );
}
