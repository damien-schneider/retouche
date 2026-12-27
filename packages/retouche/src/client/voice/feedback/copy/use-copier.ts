import { useEffect, useRef, useState } from "react";

import type { ReviewItem } from "../../../../voice/review-items";
import { copyText } from "../../../shell/copy/copy-text";
import { COPY_FEEDBACK_MS } from "../../../shell/prompt-button";

export type CopyState = "copied" | "failed" | "working";

export interface CopyRequest {
  anchor: Element;
  format: (items: ReviewItem[]) => string;
  items: ReviewItem[];
  key: string;
}

export interface Copier {
  // Resolves true once the text is on the clipboard.
  copy: (request: CopyRequest) => Promise<boolean>;
  stateOf: (key: string) => CopyState | null;
}

interface ShownCopy {
  key: string;
  state: CopyState;
}

function useShownCopy() {
  const [shown, setShown] = useState<ShownCopy | null>(null);
  useEffect(() => {
    if (!shown || shown.state === "working") {
      return;
    }
    const timer = window.setTimeout(() => {
      setShown(null);
    }, COPY_FEEDBACK_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [shown]);
  return [shown, setShown] as const;
}

/**
 * Copies what a request asks for, as `textOf` writes it.
 * The clipboard holds one text and the buttons share one state, so the last press owns both.
 */
export function useCopier(
  textOf: (request: CopyRequest) => Promise<string> | string
): Copier {
  const presses = useRef(0);
  const [shown, setShown] = useShownCopy();

  const copy = async (request: CopyRequest) => {
    const { key } = request;
    if (shown?.key === key && shown.state === "working") {
      return false;
    }
    presses.current += 1;
    const press = presses.current;
    const show = (state: CopyState) => {
      if (presses.current === press) {
        setShown({ key, state });
      }
    };
    show("working");
    // The text can take a while to write; by then a later press may have filled the clipboard.
    const latestText = async () => {
      const text = await textOf(request);
      if (presses.current !== press) {
        throw new Error("A later copy took the clipboard.");
      }
      return text;
    };
    try {
      await copyText(latestText());
      show("copied");
      return true;
    } catch {
      show("failed");
      return false;
    }
  };

  return {
    copy,
    stateOf: (key) => (shown?.key === key ? shown.state : null),
  };
}
