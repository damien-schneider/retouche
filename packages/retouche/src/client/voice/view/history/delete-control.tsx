import { useRef, useState } from "react";

import { AlertIcon, TrashIcon } from "../../../shell/icons";

export const KEEP_NAME = "Keep";

type DeleteStep = "confirming" | "deleting" | "failed" | "idle";

function DeleteFailed() {
  return (
    <span className="dt-voice-reason" role="alert">
      <AlertIcon />
      <span>Retouche couldn’t delete this session. Try again.</span>
    </span>
  );
}

function KeepButton({ onKeep }: { onKeep: () => void }) {
  return (
    <button className="dt-btn" onClick={onKeep} type="button">
      <span>{KEEP_NAME}</span>
    </button>
  );
}

interface DeleteControlProps {
  /** Tells whether it went. */
  onDelete: () => Promise<boolean>;
}

// The second press names what is about to go.
export function DeleteControl({ onDelete }: DeleteControlProps) {
  const deleteName = "Delete session";
  const [step, setStep] = useState<DeleteStep>("idle");
  const deleteRef = useRef<HTMLButtonElement>(null);
  const isAsking = step !== "idle";
  const discard = async () => {
    if (step !== "deleting") {
      setStep("deleting");
      setStep((await onDelete()) ? "idle" : "failed");
    }
  };
  return (
    <span className="dt-voice-past-delete" data-asking={isAsking}>
      <button
        aria-busy={step === "deleting"}
        aria-label={isAsking ? undefined : deleteName}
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
        title={isAsking ? undefined : deleteName}
        type="button"
      >
        {isAsking ? <span>Delete this session</span> : <TrashIcon />}
      </button>
      {/* Once the delete is on its way, there is nothing left to keep. */}
      {isAsking && step !== "deleting" && (
        <KeepButton
          onKeep={() => {
            setStep("idle");
            deleteRef.current?.focus();
          }}
        />
      )}
      {step === "failed" && <DeleteFailed />}
    </span>
  );
}
