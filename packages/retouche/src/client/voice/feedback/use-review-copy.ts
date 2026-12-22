import { useEffect, useRef, useState } from "react";

import type { ReviewItem } from "../../../voice/review-items";
import { copyText } from "../../shell/copy/copy-text";
import { COPY_FEEDBACK_MS } from "../../shell/prompt-button";
import type { Voice } from "../voice";
import { composeFigure } from "./figure/figure-compose";
import { planFigure } from "./figure/figure-geometry";

export type CopyState = "copied" | "failed" | "working";

export interface CopyRequest {
  anchor: Element;
  format: (items: ReviewItem[]) => string;
  items: ReviewItem[];
  key: string;
}

export interface ReviewCopy {
  // Resolves true once the text is on the clipboard.
  copy: (request: CopyRequest) => Promise<boolean>;
  stateOf: (key: string) => CopyState | null;
}

async function withFigure(options: {
  accent: string;
  item: ReviewItem;
  voice: Voice;
}): Promise<ReviewItem> {
  const { accent, item, voice } = options;
  const moment = item.moment;
  if (item.kind !== "feedback" || item.figure !== null || moment === null) {
    return item;
  }
  const shot = voice.session?.shots.find(({ id }) => id === moment.shotId);
  if (shot === undefined) {
    return item;
  }
  const imageUrl =
    voice.shotUrls.get(shot.id) ?? (await voice.actions.loadShot(shot.id));
  if (imageUrl === null) {
    return item;
  }
  const plan = planFigure({ moment, seed: item.id, shot });
  const png = await composeFigure({ accent, imageUrl, plan, shot });
  const figure =
    png === null
      ? null
      : await voice.actions.uploadFigure({
          feedback: item.id,
          image: png,
          moment: moment.id,
        });
  return figure === null ? item : { ...item, figure };
}

async function markdownOf(options: {
  accent: string;
  request: CopyRequest;
  voice: Voice;
}): Promise<string> {
  const { accent, request, voice } = options;
  const items = await Promise.all(
    request.items.map(async (item) => await withFigure({ accent, item, voice }))
  );
  return request.format(items);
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

// The clipboard holds one text and the buttons share one state, so the last press owns both.
export function useReviewCopy(voice: Voice): ReviewCopy {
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
    const accent = getComputedStyle(request.anchor)
      .getPropertyValue("--rt-accent")
      .trim();
    // A figure can take a while to save; by then a later press may have filled the clipboard.
    const latestText = async () => {
      const text = await markdownOf({ accent, request, voice });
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
