import { useState } from "react";

import { commands } from "../app/contract.gen";
import { QuietButton } from "../ui/buttons";
import { CheckIcon, CopyIcon } from "../ui/icons";

const COPIED_FOR_MS = 2000;

interface CopyPromptButtonProps {
  /** The finished conversation in sight, or else the prompt follows what is recorded. */
  isAboutConversation: boolean;
  /** Where the bar has no room for its words, they are only read aloud. */
  isIconAlone: boolean;
}

/** What failed is told above the bar, by the app. */
export function CopyPromptButton({
  isAboutConversation,
  isIconAlone,
}: CopyPromptButtonProps) {
  const [copies, setCopies] = useState(0);
  const isCopied = copies > 0;

  async function copy(): Promise<void> {
    if (!(await commands.copyPrompt())) {
      return;
    }
    setCopies((count) => count + 1);
    setTimeout(() => {
      setCopies((count) => count - 1);
    }, COPIED_FOR_MS);
  }

  return (
    <QuietButton
      onClick={() => {
        void copy();
      }}
      title={
        isAboutConversation
          ? "Copy a prompt for your agent, so it makes the changes asked for in this conversation"
          : "Copy a prompt for your agent, so it follows what you point at and say"
      }
    >
      {isCopied ? (
        <span className="text-granted">
          <CheckIcon />
        </span>
      ) : (
        <CopyIcon />
      )}
      {/* Both take their room, so that nothing beside them moves. */}
      <span
        aria-live="polite"
        className={isIconAlone ? "sr-only" : "grid text-left"}
      >
        <span className="invisible col-start-1 row-start-1" aria-hidden>
          Copy prompt
        </span>
        <span className="col-start-1 row-start-1">
          {isCopied ? "Copied" : "Copy prompt"}
        </span>
      </span>
    </QuietButton>
  );
}
