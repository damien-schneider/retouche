import { useRef } from "react";

import { clock } from "../../../../clock";
import { RetryIcon } from "../../../shell/icons";
import { DeleteControl } from "../../../voice/view/history/delete-control";
import { dayAndTime, useNow } from "../../../voice/view/history/time-ago";
import type { Live, LiveActions, LiveSummary } from "../../live";
import { DownloadButton } from "./download-button";
import { Fold } from "./fold";

export const SAVED_NAME = "Saved in this browser";

function factsOf(
  summary: LiveSummary,
  now: number,
  showsPage: boolean
): string {
  return [
    dayAndTime(summary.startedAt, now),
    clock(summary.recordedMs),
    showsPage ? summary.page : null,
  ]
    .filter((fact) => fact !== null)
    .join(" · ");
}

interface SavedProps {
  actions: Pick<LiveActions, "download" | "remove" | "retry">;
  onDeleted: () => void;
  openId: string | null;
}

function SavedRow({
  actions,
  facts,
  isCurrent,
  onDeleted,
  summary,
}: Omit<SavedProps, "openId"> & {
  facts: string;
  isCurrent: boolean;
  summary: LiveSummary;
}) {
  const remove = async () => {
    try {
      await actions.remove(summary.id);
    } catch {
      return false;
    }
    onDeleted();
    return true;
  };
  return (
    <li
      aria-current={isCurrent || undefined}
      className="dt-voice-past dt-live-saved"
    >
      <span className="dt-voice-past-main">
        <span className="dt-voice-past-label">
          {summary.label ?? "Nothing said"}
        </span>
        <span className="dt-voice-past-facts">{facts}</span>
      </span>
      <DownloadButton
        look="icon"
        onDownload={async () => {
          await actions.download(summary.id);
        }}
      />
      <DeleteControl noun="recording" onDelete={remove} />
    </li>
  );
}

function SavedList({
  sessions,
  ...saved
}: SavedProps & { sessions: LiveSummary[] }) {
  const now = useNow();
  const { openId, ...row } = saved;
  if (sessions.length === 0) {
    return <p className="dt-voice-note">No saved recordings yet.</p>;
  }
  const showsPage = new Set(sessions.map(({ page }) => page)).size > 1;
  return (
    <ul className="dt-voice-past-list">
      {sessions.map((summary) => (
        <SavedRow
          {...row}
          facts={factsOf(summary, now, showsPage)}
          isCurrent={summary.id === openId}
          key={summary.id}
          summary={summary}
        />
      ))}
    </ul>
  );
}

function Unreadable({ onRetry }: { onRetry: () => void }) {
  return (
    <>
      <p className="dt-voice-note">
        This browser didn’t let Retouche read the saved recordings.
      </p>
      <button className="dt-btn" onClick={onRetry} type="button">
        <RetryIcon />
        <span>Try again</span>
      </button>
    </>
  );
}

function noteOf(sessions: Live["sessions"]): string | null {
  return sessions === null || sessions === "unreadable"
    ? null
    : String(sessions.length);
}

export function SavedRecordings({
  isOpenAtFirst,
  sessions,
  ...saved
}: Omit<SavedProps, "onDeleted"> & {
  isOpenAtFirst: boolean;
  sessions: Live["sessions"];
}) {
  const summaryRef = useRef<HTMLElement>(null);
  return (
    <Fold
      isOpenAtFirst={isOpenAtFirst}
      name={SAVED_NAME}
      note={noteOf(sessions)}
      summaryRef={summaryRef}
    >
      {sessions === null && (
        <p className="dt-voice-note">Looking for saved recordings…</p>
      )}
      {sessions === "unreadable" && (
        <Unreadable onRetry={saved.actions.retry} />
      )}
      {sessions !== null && sessions !== "unreadable" && (
        <SavedList
          {...saved}
          onDeleted={() => {
            summaryRef.current?.focus();
          }}
          sessions={sessions}
        />
      )}
    </Fold>
  );
}
