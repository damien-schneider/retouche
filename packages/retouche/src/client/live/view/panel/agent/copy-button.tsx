import { copyText } from "../../../../shell/copy/copy-text";
import { useBriefState } from "../../../../shell/copy/use-brief-state";
import { AlertIcon, CheckIcon, CopyIcon } from "../../../../shell/icons";
import { COPY_FEEDBACK_MS } from "../../../../shell/prompt-button";

interface CopyOutcome {
  isCopied: boolean;
}

function OutcomeIcon({ outcome }: { outcome: CopyOutcome | null }) {
  if (outcome === null) {
    return <CopyIcon />;
  }
  return outcome.isCopied ? <CheckIcon /> : <AlertIcon />;
}

function outcomeText(outcome: CopyOutcome | null): string {
  if (outcome === null) {
    return "";
  }
  return outcome.isCopied ? "Copied" : "Couldn’t copy. Select it instead.";
}

export function CopyButton({ name, text }: { name: string; text: string }) {
  const [outcome, setOutcome] = useBriefState<CopyOutcome>(COPY_FEEDBACK_MS);
  const copy = async () => {
    try {
      await copyText(text);
      setOutcome({ isCopied: true });
    } catch {
      setOutcome({ isCopied: false });
    }
  };
  return (
    <>
      <button
        className="dt-btn"
        onClick={() => {
          void copy();
        }}
        type="button"
      >
        <OutcomeIcon outcome={outcome} />
        <span>{name}</span>
      </button>
      <span
        className={
          outcome?.isCopied === false ? "dt-voice-reason" : "dt-sr-only"
        }
        role="status"
      >
        {outcomeText(outcome)}
      </span>
    </>
  );
}
