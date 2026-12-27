import type { ReactNode } from "react";

import { AlertIcon } from "../../../shell/icons";

export const RETRY_NAME = "Try again";

export interface Reason {
  hint: ReactNode;
  /** Null when trying again can't help. */
  onRetry: (() => void) | null;
}

export function ProblemReason({ hint, id, onRetry }: Reason & { id: string }) {
  return (
    <p className="dt-voice-reason" id={id} role="alert">
      <AlertIcon />
      <span>
        {hint}
        {onRetry !== null && (
          <button className="dt-voice-link" onClick={onRetry} type="button">
            {RETRY_NAME}
          </button>
        )}
      </span>
    </p>
  );
}
