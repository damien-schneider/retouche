import { useRef, useState } from "react";

import type { VoiceSessionSummary } from "../../../../protocol";
import { AlertIcon, TrashIcon } from "../../../shell/icons";
import { counted } from "../counted";
import { dayAndTime } from "./time-ago";

export const DELETE_SESSION_NAME = "Delete session";
export const CONFIRM_DELETE_NAME = "Delete this session";
export const KEEP_NAME = "Keep";

type DeleteStep = "confirming" | "deleting" | "failed" | "idle";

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

function DeleteFailed() {
  return (
    <span className="dt-voice-reason" role="alert">
      <AlertIcon />
      <span>Retouche couldn’t delete this session. Try again.</span>
    </span>
  );
}

function DeleteControl({ onDelete }: { onDelete: () => Promise<boolean> }) {
  const [step, setStep] = useState<DeleteStep>("idle");
  const deleteRef = useRef<HTMLButtonElement>(null);
  const isAsking = step !== "idle";
  const discard = async () => {
    if (step === "deleting") {
      return;
    }
    setStep("deleting");
    setStep((await onDelete()) ? "idle" : "failed");
  };
  return (
    <span className="dt-voice-past-delete" data-asking={isAsking}>
      <button
        aria-busy={step === "deleting"}
        aria-label={isAsking ? undefined : DELETE_SESSION_NAME}
        className={isAsking ? "dt-btn" : "icon-btn"}
        data-variant={isAsking ? "danger" : undefined}
        onClick={
          isAsking
            ? discard
            : () => {
                setStep("confirming");
              }
        }
        ref={deleteRef}
        title={isAsking ? undefined : DELETE_SESSION_NAME}
        type="button"
      >
        {isAsking ? <span>{CONFIRM_DELETE_NAME}</span> : <TrashIcon />}
      </button>
      {/* Once the delete is on its way, there is nothing left to keep. */}
      {isAsking && step !== "deleting" && (
        <button
          className="dt-btn"
          onClick={() => {
            setStep("idle");
            deleteRef.current?.focus();
          }}
          type="button"
        >
          <span>{KEEP_NAME}</span>
        </button>
      )}
      {step === "failed" && <DeleteFailed />}
    </span>
  );
}

export function HistoryRow({
  entry,
  isCurrent,
  isOpening,
  now,
  onDelete,
  onOpen,
  showsPage,
}: {
  entry: VoiceSessionSummary;
  isCurrent: boolean;
  isOpening: boolean;
  now: number;
  onDelete: () => Promise<boolean>;
  onOpen: () => void;
  showsPage: boolean;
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
    </li>
  );
}
