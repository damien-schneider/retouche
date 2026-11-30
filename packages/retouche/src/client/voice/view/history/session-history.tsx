import { type ReactNode, type RefObject, useId, useRef, useState } from "react";

import { clock, recordedMs } from "../../../../clock";
import type { VoiceSession } from "../../../../protocol";
import {
  AlertIcon,
  ChevronDownIcon,
  HistoryIcon,
  PlusIcon,
} from "../../../shell/icons";
import type { SessionLoad } from "../../session/sync/session-sync";
import type { Voice } from "../../voice";
import { NEW_SESSION_NAME } from "../session-actions";
import { HistoryRow } from "./history-row";
import { type SessionHistory, useSessionHistory } from "./use-session-history";

export const HISTORY_NAME = "History";
export const SAVED_SESSIONS_NAME = "Saved sessions";
export const TRY_AGAIN_NAME = "Try again";

const OPEN_NOTICES: Record<Exclude<SessionLoad, "found">, string> = {
  failed: "Retouche couldn’t open that session. Is the dev server running?",
  missing: "That session’s files are gone, so it was taken off the list.",
};

const SESSION_DAY = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  month: "short",
});

function SessionWhen({ session }: { session: VoiceSession }) {
  const { startedAt } = session;
  return (
    <span className="dt-voice-when">
      <time dateTime={new Date(startedAt).toISOString()}>
        {SESSION_DAY.format(startedAt)}
      </time>
      <span>· {clock(recordedMs(session))}</span>
    </span>
  );
}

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
  bodyId: string;
  close: () => void;
  history: SessionHistory;
  isOpen: boolean;
  notice: string | null;
  open: (id: string) => Promise<void>;
  remove: (id: string) => Promise<boolean>;
  toggle: () => void;
}

function useHistoryPlace(options: {
  current: VoiceSession | null;
  toggle: RefObject<HTMLElement | null>;
  voice: Voice;
}): HistoryPlace {
  const { current, toggle: toggleRef, voice } = options;
  const history = useSessionHistory();
  const bodyId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const toggle = () => {
    setNotice(null);
    setIsOpen(!isOpen);
    if (!isOpen) {
      void history.reload();
    }
  };
  const close = () => {
    setIsOpen(false);
  };
  const open = async (id: string) => {
    setNotice(null);
    const outcome = await voice.actions.openSession(id);
    if (outcome === "found") {
      setIsOpen(false);
      toggleRef.current?.focus();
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
      toggleRef.current?.focus();
    }
    return isDeleted;
  };
  return { bodyId, close, history, isOpen, notice, open, remove, toggle };
}

function HistoryToggle({
  buttonRef,
  count,
  place,
}: {
  buttonRef: RefObject<HTMLButtonElement | null>;
  count: number | null;
  place: HistoryPlace;
}) {
  const shared = {
    "aria-controls": place.bodyId,
    "aria-expanded": place.isOpen,
    onClick: place.toggle,
    ref: buttonRef,
  } as const;
  if (count === null) {
    return (
      <button
        {...shared}
        aria-label={HISTORY_NAME}
        className="icon-btn dt-voice-history-toggle"
        title={HISTORY_NAME}
        type="button"
      >
        <HistoryIcon />
      </button>
    );
  }
  return (
    <button
      {...shared}
      className="dt-voice-link dt-voice-history-toggle"
      data-alone="true"
      type="button"
    >
      <span>{HISTORY_NAME}</span>
      <span className="dt-chip">{count}</span>
      <ChevronDownIcon />
    </button>
  );
}

function HistoryBody({
  current,
  place,
  voice,
}: {
  current: VoiceSession | null;
  place: HistoryPlace;
  voice: Voice;
}) {
  return (
    <div className="dt-voice-history-body" id={place.bodyId}>
      {current !== null && (
        <button
          className="dt-voice-new"
          onClick={() => {
            place.close();
            voice.actions.newSession();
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
    </div>
  );
}

export function SessionHistoryPlace({
  actions,
  current,
  voice,
}: {
  actions: ReactNode;
  current: VoiceSession | null;
  voice: Voice;
}) {
  const toggleRef = useRef<HTMLButtonElement>(null);
  const place = useHistoryPlace({ current, toggle: toggleRef, voice });
  const { state } = place.history;
  const count = state.kind === "ready" ? state.sessions.length : 0;
  const isWorthShowing = current !== null || place.isOpen || count > 0;
  if (!isWorthShowing && state.kind !== "failed") {
    return null;
  }
  return (
    <div className="dt-voice-history" data-open={place.isOpen}>
      <div className="dt-voice-history-head">
        {current !== null && <SessionWhen session={current} />}
        {current !== null && actions}
        <HistoryToggle
          buttonRef={toggleRef}
          count={current === null ? count : null}
          place={place}
        />
      </div>
      {place.isOpen && (
        <HistoryBody current={current} place={place} voice={voice} />
      )}
    </div>
  );
}
