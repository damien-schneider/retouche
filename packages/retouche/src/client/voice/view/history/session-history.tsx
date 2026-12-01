import { type RefObject, useRef, useState } from "react";

import type { VoiceSession } from "../../../../protocol";
import { AlertIcon, PlusIcon } from "../../../shell/icons";
import type { SessionLoad } from "../../session/sync/session-sync";
import type { Voice } from "../../voice";
import { NEW_SESSION_NAME } from "../session-actions";
import { HISTORY_NAME } from "../spots/voice-head";
import { HistoryRow } from "./history-row";
import { type SessionHistory, useSessionHistory } from "./use-session-history";

export const SAVED_SESSIONS_NAME = "Saved sessions";
export const TRY_AGAIN_NAME = "Try again";

const OPEN_NOTICES: Record<Exclude<SessionLoad, "found">, string> = {
  failed: "Retouche couldn’t open that session. Is the dev server running?",
  missing: "That session’s files are gone, so it was taken off the list.",
};

function HistoryFailed({ history }: { history: SessionHistory }) {
  return (
    <p className="dt-voice-reason" role="alert">
      <AlertIcon />
      <span>Retouche couldn’t read your saved sessions.</span>
      <button
        className="dt-voice-link"
        onClick={() => {
          void history.reload();
        }}
        type="button"
      >
        {TRY_AGAIN_NAME}
      </button>
    </p>
  );
}

function HistoryList({
  current,
  history,
  onDelete,
  onOpen,
}: {
  current: VoiceSession | null;
  history: SessionHistory;
  onDelete: (id: string) => Promise<boolean>;
  onOpen: (id: string) => void;
}) {
  const { state } = history;
  if (state.kind === "loading") {
    return <p className="dt-voice-note">Loading sessions…</p>;
  }
  if (state.kind === "failed") {
    return <HistoryFailed history={history} />;
  }
  if (state.sessions.length === 0) {
    return <p className="dt-voice-note">No saved sessions yet.</p>;
  }
  return (
    <ul aria-label={SAVED_SESSIONS_NAME} className="dt-voice-past-list">
      {state.sessions.map((entry) => (
        <HistoryRow
          entry={entry}
          isCurrent={entry.id === current?.id}
          key={entry.id}
          onDelete={async () => await onDelete(entry.id)}
          onOpen={() => {
            onOpen(entry.id);
          }}
        />
      ))}
    </ul>
  );
}

interface HistoryPlace {
  history: SessionHistory;
  notice: string | null;
  open: (id: string) => Promise<void>;
  remove: (id: string) => Promise<boolean>;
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
  const open = async (id: string) => {
    setNotice(null);
    const outcome = await voice.actions.openSession(id);
    if (outcome === "found") {
      onOpened();
      return;
    }
    setNotice(OPEN_NOTICES[outcome]);
    await history.reload();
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
  return { history, notice, open, remove };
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
      aria-label={HISTORY_NAME}
      className="dt-voice-history"
      ref={spot}
      tabIndex={-1}
    >
      {current !== null && (
        <button
          className="dt-voice-new"
          onClick={() => {
            voice.actions.newSession();
            onOpened();
          }}
          type="button"
        >
          <PlusIcon />
          <span>{NEW_SESSION_NAME}</span>
        </button>
      )}
      <HistoryList
        current={current}
        history={place.history}
        onDelete={place.remove}
        onOpen={(id) => {
          void place.open(id);
        }}
      />
      {place.notice !== null && (
        <p className="dt-voice-note" role="status">
          {place.notice}
        </p>
      )}
    </section>
  );
}
