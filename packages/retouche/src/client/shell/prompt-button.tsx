import { type ReactNode, useId } from "react";

import { copyText } from "./copy/copy-text";
import { useBriefState } from "./copy/use-brief-state";
import { AlertIcon, CheckIcon } from "./icons";

export const COPY_FEEDBACK_MS = 1600;

type Outcome = "copied" | "failed";

const OUTCOMES: Record<Outcome, { icon: ReactNode; label: string }> = {
  copied: { icon: <CheckIcon />, label: "Copied" },
  failed: { icon: <AlertIcon />, label: "Copy failed" },
};

export function PromptButton({
  children,
  text,
  title,
}: {
  children: ReactNode;
  text: string;
  title: string;
}) {
  const [result, setResult] = useBriefState<{ outcome: Outcome }>(
    COPY_FEEDBACK_MS
  );
  const outcome = result?.outcome ?? null;
  const buttonId = useId();
  const labelId = useId();
  const shown = outcome ?? "copied";

  const copy = async () => {
    try {
      await copyText(text);
      setResult({ outcome: "copied" });
    } catch {
      setResult({ outcome: "failed" });
    }
  };

  return (
    <div className="dt-prompt" data-outcome={outcome ?? undefined}>
      <span className="dt-prompt-label" id={labelId}>
        {children}
      </span>
      <button
        aria-labelledby={`${buttonId} ${labelId}`}
        className="dt-copy"
        id={buttonId}
        onClick={() => {
          void copy();
        }}
        title={title}
        type="button"
      >
        <span aria-hidden={outcome !== null}>Copy prompt</span>
        <span aria-hidden={outcome === null} data-outcome={shown}>
          {OUTCOMES[shown].icon}
          {OUTCOMES[shown].label}
        </span>
      </button>
    </div>
  );
}
