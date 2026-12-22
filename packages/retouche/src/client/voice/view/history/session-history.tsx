import { type RefObject, useRef, useState } from "react";

import type { VoiceSession } from "../../../../protocol";
import { AlertIcon } from "../../../shell/icons";
import type { SessionLoad } from "../../session/sync/session-sync";
import type { Voice } from "../../voice";
import { SESSIONS_NAME } from "../spots/voice-head";
import { HistoryRow } from "./history-row";
import { useNow } from "./time-ago";
import { type HistoryState, useSessionHistory } from "./use-session-history";

export const SAVED_SESSIONS_NAME = "Saved sessions";
export const TRY_AGAIN_NAME = "Try again";

const OPEN_NOTICES: Record<Exclude<SessionLoad, "found">, string> = {
  failed: "Retouche couldn’t open that session. Is the dev server running?",
  missing: "That session’s files are gone, so it was taken off the list.",
};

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
}: {
  current: VoiceSession | null;
  place: HistoryPlace;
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
        />
      ))}
    </ul>
  );
}

function useHistoryPlace(options: {
  current: VoiceSession | null;
  onOpened: () => void;
  spot: RefObject<HTMLElement | null>;
  voice: Voice;
}): HistoryPlace {
  const { current, onOpened, spot, voice } = options;
  const history = useSessionHistory();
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
    setNotice(OPEN_NOTICES[outcome]);
    // Reading the list again only helps when the files are gone; with the dev
    // server down it would swap the list for a second error about the same cause.
    if (outcome === "missing") {
      await history.reload();
      spot.current?.focus();
    }
  };
  const remove = async (id: string) => {
    const isDeleted = await history.remove(id);
    if (isDeleted && id === current?.id) {
      voice.actions.newSession();
    }
    if (isDeleted) {
      spot.current?.focus();
    }
    return isDeleted;
  };
  const retry = () => {
    spot.current?.focus();
    void history.reload();
  };
  return { notice, open, opening, remove, retry, state: history.state };
}

export function HistorySpot({
  onOpened,
  voice,
}: {
  onOpened: () => void;
  voice: Voice;
}) {
  const spot = useRef<HTMLElement>(null);
  const { session } = voice;
  const current =
    session !== null && session.passages.length > 0 ? session : null;
  const place = useHistoryPlace({ current, onOpened, spot, voice });
  return (
    <section
      aria-label={SESSIONS_NAME}
      className="dt-voice-history"
      ref={spot}
      tabIndex={-1}
    >
      <HistoryList current={current} place={place} />
      {place.notice !== null && (
        <p className="dt-voice-note" role="status">
          {place.notice}
        </p>
      )}
    </section>
  );
}
