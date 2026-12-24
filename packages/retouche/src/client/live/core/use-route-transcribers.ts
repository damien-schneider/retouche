import { useEffect, useState } from "react";

import type { ListedTranscriber } from "../../../protocol";
import { recognitionClass } from "../../voice/record/speech/speech-recognition";
import { offeredTranscribers, routeReceiver } from "../send/receiver";

interface Offer {
  sendTo: string;
  transcribers: readonly ListedTranscriber[];
}

const NONE: readonly ListedTranscriber[] = [];

const ANSWER_WITHIN_MS = 5000;

// A route that doesn't answer leaves the page as able to record as its browser is.
async function askedOf(
  sendTo: string,
  signal: AbortSignal
): Promise<readonly ListedTranscriber[]> {
  try {
    return await offeredTranscribers(
      routeReceiver(sendTo),
      AbortSignal.any([signal, AbortSignal.timeout(ANSWER_WITHIN_MS)])
    );
  } catch {
    return NONE;
  }
}

/** What the app's route turns speech into text with, for a browser that can't. Null until it answered. */
export function useRouteTranscribers(
  sendTo: string | null
): readonly ListedTranscriber[] | null {
  const [offer, setOffer] = useState<Offer | null>(null);
  const asked = recognitionClass() === null ? sendTo : null;

  useEffect(() => {
    if (asked === null) {
      return;
    }
    const aborter = new AbortController();
    const ask = async () => {
      const transcribers = await askedOf(asked, aborter.signal);
      if (!aborter.signal.aborted) {
        setOffer({ sendTo: asked, transcribers });
      }
    };
    void ask();
    return () => {
      aborter.abort();
    };
  }, [asked]);

  if (asked === null) {
    return NONE;
  }
  return offer?.sendTo === asked ? offer.transcribers : null;
}
