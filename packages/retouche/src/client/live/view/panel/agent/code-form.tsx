import { type InputHTMLAttributes, useId, useState } from "react";

import { livePairRequestSchema } from "../../../../../live/live-protocol";

export const CODE_NAME = "Code it shows";
export const CONNECT_NAME = "Connect";

const CODE_INPUT = {
  autoCapitalize: "none",
  autoComplete: "off",
  autoCorrect: "off",
  className: "dt-voice-key-input",
  maxLength: livePairRequestSchema.shape.code.maxLength ?? undefined,
  // At least one character that isn't a space.
  pattern: String.raw`.*\S.*`,
  required: true,
  spellCheck: false,
  type: "text",
} as const satisfies InputHTMLAttributes<HTMLInputElement>;

export function CodeForm({
  isConnecting,
  isWrong,
  onConnect,
}: {
  isConnecting: boolean;
  isWrong: boolean;
  onConnect: (code: string) => Promise<void>;
}) {
  const [code, setCode] = useState("");
  const inputId = useId();
  const wrongId = useId();
  return (
    <form
      className="dt-live-code-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isConnecting) {
          void onConnect(code.trim());
        }
      }}
    >
      <label htmlFor={inputId}>{CODE_NAME}</label>
      <div className="dt-live-code-row">
        <input
          {...CODE_INPUT}
          aria-describedby={isWrong ? wrongId : undefined}
          aria-invalid={isWrong}
          id={inputId}
          onChange={(event) => {
            setCode(event.target.value);
          }}
          value={code}
        />
        <button aria-busy={isConnecting} className="dt-btn" type="submit">
          <span>{isConnecting ? "Connecting…" : CONNECT_NAME}</span>
        </button>
      </div>
      {isWrong && (
        <p className="dt-voice-reason" id={wrongId} role="alert">
          That code didn’t match. Enter the one the command shows now.
        </p>
      )}
    </form>
  );
}
