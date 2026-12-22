import { type RefObject, useEffect, useRef, useState } from "react";

import type { VoiceAnalysisPreview } from "../../../../protocol";
import { glideIn } from "../../../motion/height-glide";
import type { Voice } from "../../voice";

export type NextRunAnswer =
  | { error: string; kind: "failed" }
  | { kind: "ready"; preview: VoiceAnalysisPreview };

interface NextRun {
  answer: NextRunAnswer | null;
  isBusy: boolean;
  ref: RefObject<HTMLElement | null>;
  retry: () => void;
}

function contentOf({ preferences, session }: Voice): string {
  if (session === null) {
    return "";
  }
  const { analysis, id, moments, passages, shots } = session;
  return [
    id,
    passages.length,
    moments.length,
    shots.length,
    analysis.runs.length,
    analysis.at,
    preferences.images,
  ].join(":");
}

async function answerOf(
  preview: Voice["actions"]["preview"],
  images: number
): Promise<NextRunAnswer> {
  try {
    return { kind: "ready", preview: await preview(images) };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "The dev route didn’t answer.";
    return { error: message, kind: "failed" };
  }
}

function useAnswer(voice: Voice, request: string) {
  const ref = useRef<HTMLElement>(null);
  const [answered, setAnswered] = useState<{
    answer: NextRunAnswer;
    request: string;
  } | null>(null);
  const { images } = voice.preferences;
  const { preview } = voice.actions;

  useEffect(() => {
    let isCurrent = true;
    const load = async () => {
      const answer = await answerOf(preview, images);
      if (isCurrent) {
        glideIn(ref, () => {
          setAnswered({ answer, request });
        });
      }
    };
    void load();
    return () => {
      isCurrent = false;
    };
  }, [images, preview, request]);

  return { answered, ref };
}

export function useNextRun(voice: Voice): NextRun {
  const [attempt, setAttempt] = useState(0);
  const request = `${contentOf(voice)}#${attempt}`;
  const { answered, ref } = useAnswer(voice, request);
  return {
    answer: answered?.answer ?? null,
    isBusy: answered?.request !== request,
    ref,
    retry: () => {
      // The button leaves with the error, and Escape closes the tray only from inside it.
      ref.current?.focus({ preventScroll: true });
      setAttempt(attempt + 1);
    },
  };
}
