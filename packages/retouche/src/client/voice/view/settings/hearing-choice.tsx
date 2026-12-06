import { useEffect, useId, useRef, useState } from "react";

import type { ListedTranscriber } from "../../../../protocol";
import type { SpeechHearing, Voice } from "../../voice";
import { ChoiceLink, type OptionRow, OptionRows } from "./choice";
import { LocalModels } from "./local/local-model";
import { MicrophoneChoice } from "./microphone/microphone-choice";
import { FORGET_KEY_NAME, KeyReason, TranscriberKey } from "./transcriber-key";

export const LISTENING_GROUP_NAME = "Listening";
export const BROWSER_NAME = "Browser";
export const DEVICE_NAME = "On this device";

const SPEECH: Record<SpeechHearing, { hint: string; label: string }> = {
  browser: {
    hint: "Audio goes to your browser’s speech service.",
    label: BROWSER_NAME,
  },
  device: { hint: "Audio stays on this computer.", label: DEVICE_NAME },
};

function TranscriberHint({
  transcriber,
}: {
  transcriber: Exclude<ListedTranscriber, { source: "local" }>;
}) {
  const { name } = transcriber;
  if (transcriber.source === "env") {
    return (
      <>
        Audio goes to {name}, with your key from{" "}
        <code>{transcriber.keyEnv}</code>.
      </>
    );
  }
  if (transcriber.source === "config") {
    return <>Audio goes to {name}.</>;
  }
  return <>Audio goes to {name}, with the key you saved.</>;
}

function useFocusOnSave() {
  const chosen = useRef<HTMLElement | null>(null);
  const [saves, setSaves] = useState(0);
  useEffect(() => {
    if (saves > 0) {
      chosen.current?.focus({ preventScroll: true });
    }
  }, [saves]);
  return {
    chosenRef: (element: HTMLElement | null) => {
      chosen.current = element;
    },
    onSaved: () => {
      setSaves((count) => count + 1);
    },
  };
}

const NO_LISTENING_LABEL = "None";

export function listeningLabel(voice: Voice): string {
  const { hearings, preferences, transcribers } = voice;
  const { hearing } = preferences;
  if (hearing !== "transcriber") {
    return hearings.includes(hearing)
      ? SPEECH[hearing].label
      : NO_LISTENING_LABEL;
  }
  const chosen = transcribers.find(({ id }) => id === preferences.transcriber);
  return chosen?.name ?? NO_LISTENING_LABEL;
}

function optionsOf(voice: Voice): OptionRow[] {
  return [
    ...voice.hearings.map((each) => ({
      hint: SPEECH[each].hint,
      label: SPEECH[each].label,
      value: each,
    })),
    ...voice.transcribers.flatMap((transcriber) =>
      transcriber.source === "local"
        ? []
        : [
            {
              hint: <TranscriberHint transcriber={transcriber} />,
              label: transcriber.name,
              value: transcriber.id,
            },
          ]
    ),
  ];
}

function pick(voice: Voice, value: string): void {
  const speech = voice.hearings.find((each) => each === value);
  voice.actions.setPreferences(
    speech === undefined
      ? { hearing: "transcriber", transcriber: value }
      : { hearing: speech }
  );
}

function ListeningLinks({
  onReason,
  voice,
}: {
  onReason: (reason: string | null) => void;
  voice: Voice;
}) {
  const { actions, preferences, transcribers } = voice;
  const chosen =
    preferences.hearing === "transcriber"
      ? transcribers.find(({ id }) => id === preferences.transcriber)
      : undefined;
  if (chosen?.source !== "saved") {
    return null;
  }
  return (
    <ChoiceLink
      name={FORGET_KEY_NAME}
      onPress={() => {
        void (async () => {
          onReason(await actions.forgetKey(chosen.id));
        })();
      }}
    />
  );
}

export function ListeningOptions({
  onPicked,
  voice,
}: {
  onPicked?: () => void;
  voice: Voice;
}) {
  const reasonId = useId();
  const [reason, setReason] = useState<string | null>(null);
  const { chosenRef, onSaved } = useFocusOnSave();
  const { hearing, transcriber } = voice.preferences;
  const options = optionsOf(voice);
  return (
    <div className="dt-voice-listening">
      <MicrophoneChoice voice={voice} />
      {options.length > 0 && (
        <OptionRows
          chosenRef={chosenRef}
          name={LISTENING_GROUP_NAME}
          onPick={(value) => {
            pick(voice, value);
            onPicked?.();
          }}
          options={options}
          value={hearing === "transcriber" ? transcriber : hearing}
        />
      )}
      <ListeningLinks onReason={setReason} voice={voice} />
      <TranscriberKey onSaved={onSaved} voice={voice} />
      <LocalModels
        onPicked={() => onPicked?.()}
        onReason={setReason}
        voice={voice}
      />
      {reason !== null && <KeyReason id={reasonId} reason={reason} />}
    </div>
  );
}
