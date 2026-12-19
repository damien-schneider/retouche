import { type ReactNode, type RefObject, useEffect, useState } from "react";

import { type ButtonStyle, buttonStyles } from "../ui/button";
import { cn } from "../ui/class-names";
import { Icon } from "../ui/icon";

export const SETUP_PROMPT = `Set up Retouche in this React app by following ${import.meta.env.SITE_URL}/setup.md`;

const RESET_MS = 1600;

const COPY_ANNOUNCEMENTS = {
  copied: "Copied to the clipboard",
  failed: "Copy failed; select the prompt instead",
  idle: "",
} as const;

type CopyState = keyof typeof COPY_ANNOUNCEMENTS;

function useCopyState(): [CopyState, (state: CopyState) => void] {
  const [state, setState] = useState<CopyState>("idle");
  useEffect(() => {
    if (state === "idle") {
      return;
    }
    const timer = setTimeout(() => {
      setState("idle");
    }, RESET_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [state]);
  return [state, setState];
}

const FACE = "col-start-1 row-start-1 inline-flex items-center gap-[inherit]";
const FACE_HIDDEN = "invisible opacity-0";

/** Both faces share one grid cell, so the button keeps its width. */
function CopyFaces({
  children,
  isCopied,
}: {
  children: ReactNode;
  isCopied: boolean;
}) {
  return (
    <>
      <span
        aria-hidden={isCopied}
        className={cn(FACE, isCopied && FACE_HIDDEN)}
      >
        <Icon name="copy" />
        {children}
      </span>
      <span
        aria-hidden={!isCopied}
        className={cn(FACE, "justify-self-center", !isCopied && FACE_HIDDEN)}
      >
        <Icon name="check" />
        Copied
      </span>
    </>
  );
}

/** Copies the setup prompt, and says so where a screen reader hears it. */
export function CopyButton({
  children = "Copy setup prompt",
  className,
  promptRef,
  size,
  variant,
}: ButtonStyle & {
  children?: ReactNode;
  className?: string;
  /** Selected when the clipboard refuses, so the reader can copy by hand. */
  promptRef?: RefObject<HTMLElement | null>;
}) {
  const [state, setState] = useCopyState();

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(SETUP_PROMPT);
      setState("copied");
    } catch {
      setState("failed");
      if (promptRef?.current) {
        getSelection()?.selectAllChildren(promptRef.current);
      }
    }
  }

  return (
    <>
      <button
        className={cn(buttonStyles({ size, variant }), "grid", className)}
        onClick={() => {
          void copy();
        }}
        type="button"
      >
        <CopyFaces isCopied={state === "copied"}>{children}</CopyFaces>
      </button>
      <span aria-live="polite" className="sr-only">
        {COPY_ANNOUNCEMENTS[state]}
      </span>
    </>
  );
}
