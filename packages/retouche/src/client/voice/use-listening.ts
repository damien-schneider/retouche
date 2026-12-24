import { useEffect, useState } from "react";

import type { ListedTranscriber } from "../../protocol";
import {
  canRecognizeOnDevice,
  type DeviceAvailability,
  deviceAvailability,
  recognitionClass,
} from "./record/speech/speech-recognition";
import {
  type CaptureProblem,
  SPEECH_HEARINGS,
  type SpeechHearing,
  type VoiceListeningOffer,
  type VoicePreferences,
} from "./voice";

interface DeviceCheck {
  availability: DeviceAvailability;
  language: string;
}

type Listening = Pick<VoicePreferences, "hearing" | "transcriber">;

interface ListeningChoice {
  // The failure the chosen way of listening would meet, known before recording.
  blocker: CaptureProblem | null;
  listening: Listening | null;
  offer: VoiceListeningOffer;
}

function useDeviceAvailability(
  language: string,
  isShown: boolean
): DeviceAvailability | null {
  const [check, setCheck] = useState<DeviceCheck | null>(null);

  useEffect(() => {
    if (!isShown) {
      return;
    }
    let isCurrent = true;
    const probe = async () => {
      const availability = await deviceAvailability(language);
      if (isCurrent) {
        setCheck({ availability, language });
      }
    };
    void probe();
    return () => {
      isCurrent = false;
    };
  }, [isShown, language]);

  return check?.language === language ? check.availability : null;
}

function canRecordSpeech(): boolean {
  return (
    "MediaRecorder" in globalThis &&
    "AudioWorkletNode" in globalThis &&
    "mediaDevices" in navigator
  );
}

function canListenThrough(transcriber: ListedTranscriber): boolean {
  return transcriber.source !== "local" || transcriber.state === "ready";
}

function fallback(
  offered: Record<SpeechHearing, boolean>,
  transcribers: readonly ListedTranscriber[]
): Listening | null {
  const speech = SPEECH_HEARINGS.find((each) => offered[each]);
  if (speech !== undefined) {
    return { hearing: speech, transcriber: null };
  }
  const chosenHere = transcribers.find(
    (each) => each.source !== "env" && canListenThrough(each)
  );
  return chosenHere === undefined
    ? null
    : { hearing: "transcriber", transcriber: chosenHere.id };
}

function blockerOf(
  listening: Listening | null,
  device: DeviceAvailability | null
): CaptureProblem | null {
  if (listening === null) {
    return "unsupported";
  }
  const isDeviceLacking =
    listening.hearing === "device" && device === "unavailable";
  return isDeviceLacking ? "speech-pack" : null;
}

export function useListening(options: {
  isShown: boolean;
  stored: Listening & { language: string };
  /** Those of the route, or null before it answered. */
  transcribers: readonly ListedTranscriber[] | null;
}): ListeningChoice {
  const { isShown, stored, transcribers: known } = options;
  const device = useDeviceAvailability(stored.language, isShown);
  const canRecord = canRecordSpeech();
  const transcribers = canRecord ? (known ?? []) : [];
  const possible: Record<SpeechHearing, boolean> = {
    browser: recognitionClass() !== null,
    device: canRecognizeOnDevice(),
  };
  const offered = {
    ...possible,
    device: possible.device && device !== null && device !== "unavailable",
  };
  const isStoredPossible =
    stored.hearing === "transcriber"
      ? canRecord &&
        (known === null ||
          transcribers.some(
            (each) => each.id === stored.transcriber && canListenThrough(each)
          ))
      : possible[stored.hearing];
  const listening = isStoredPossible
    ? { hearing: stored.hearing, transcriber: stored.transcriber }
    : fallback(offered, transcribers);
  const hearings = SPEECH_HEARINGS.filter(
    (each) => offered[each] || (each === listening?.hearing && possible[each])
  );
  return {
    blocker: blockerOf(listening, device),
    listening,
    offer: { canAddKey: canRecord && known !== null, hearings, transcribers },
  };
}
