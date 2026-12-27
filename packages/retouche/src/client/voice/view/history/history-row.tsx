import type { ReactNode } from "react";

import type { VoiceSessionSummary } from "../../../../protocol";
import { counted } from "../counted";
import { DeleteControl } from "./delete-control";
import { dayAndTime } from "./time-ago";

function factsOf(
  entry: VoiceSessionSummary,
  now: number,
  showsPage: boolean
): string {
  const { itemCount, page, startedAt } = entry;
  return [
    showsPage ? page : null,
    itemCount > 0 ? counted(itemCount, "item") : null,
    dayAndTime(startedAt, now),
  ]
    .filter((fact) => fact !== null)
    .join(" · ");
}

export function HistoryRow({
  entry,
  isCurrent,
  isOpening,
  now,
  onDelete,
  onOpen,
  showsPage,
  tool,
}: {
  entry: VoiceSessionSummary;
  isCurrent: boolean;
  isOpening: boolean;
  now: number;
  onDelete: () => Promise<boolean>;
  onOpen: () => void;
  showsPage: boolean;
  tool: ReactNode;
}) {
  const body = (
    <>
      <span className="dt-voice-past-label">
        {entry.label === "" ? "Nothing said" : entry.label}
      </span>
      <span className="dt-voice-past-facts">
        {factsOf(entry, now, showsPage)}
      </span>
    </>
  );
  return (
    <li aria-current={isCurrent || undefined} className="dt-voice-past">
      {isCurrent ? (
        <div className="dt-voice-past-main">{body}</div>
      ) : (
        <button
          aria-busy={isOpening}
          className="dt-voice-past-main"
          onClick={onOpen}
          type="button"
        >
          {body}
        </button>
      )}
      <DeleteControl onDelete={onDelete} />
      {tool}
    </li>
  );
}
