import { useEffect, useId, useRef, useState } from "react";

import type {
  ListedTranscriber,
  TranscriberProvider,
} from "../../../../protocol";
import type { SpeechHearing, Voice } from "../../voice";
import { type OptionRow, OptionRows } from "./choice";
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

function TranscriberHint({ transcriber }: { transcriber: ListedTranscriber }) {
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

function ForgetKey({ onForget }: { onForget: () => void }) {
  return (
    <button
      className="dt-voice-link dt-voice-add-key"
      onClick={onForget}
      type="button"
    >
      {FORGET_KEY_NAME}
    </button>
  );
}

export function listeningLabel(voice: Voice): string {
  const { preferences, transcribers } = voice;
  if (preferences.hearing !== "transcriber") {
    return SPEECH[preferences.hearing].label;
  }
  const chosen = transcribers.find(({ id }) => id === preferences.transcriber);
  return chosen?.name ?? SPEECH.browser.label;
}

export function isListeningAsked(voice: Voice): boolean {
  const { canAddKey, hearings, transcribers } = voice;
  const isKeyAddable = canAddKey && transcribers.length === 0;
  const hasSavedKey = transcribers.some(({ source }) => source === "saved");
  return (
    hearings.length + transcribers.length > 1 || isKeyAddable || hasSavedKey
  );
}

function optionsOf(voice: Voice): OptionRow[] {
  return [
    ...voice.hearings.map((each) => ({
      hint: SPEECH[each].hint,
      label: SPEECH[each].label,
      value: each,
    })),
    ...voice.transcribers.map((transcriber) => ({
      hint: <TranscriberHint transcriber={transcriber} />,
      label: transcriber.name,
      value: transcriber.id,
    })),
  ];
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
  const { actions, hearings, preferences, transcribers } = voice;
  const { hearing } = preferences;
  const chosen = transcribers.find(({ id }) => id === preferences.transcriber);
  const options = optionsOf(voice);
  const forget = async (provider: TranscriberProvider) => {
    setReason(await actions.forgetKey(provider));
  };
  return (
    <div className="dt-voice-listening">
      {options.length > 0 && (
        <OptionRows
          chosenRef={chosenRef}
          name={LISTENING_GROUP_NAME}
          onPick={(value) => {
            const speech = hearings.find((each) => each === value);
            actions.setPreferences(
              speech === undefined
                ? { hearing: "transcriber", transcriber: value }
                : { hearing: speech }
            );
            onPicked?.();
          }}
          options={options}
          value={hearing === "transcriber" ? preferences.transcriber : hearing}
        />
      )}
      {hearing === "transcriber" && chosen?.source === "saved" && (
        <ForgetKey
          onForget={() => {
            void forget(chosen.id);
          }}
        />
      )}
      {reason !== null && <KeyReason id={reasonId} reason={reason} />}
      <TranscriberKey onSaved={onSaved} voice={voice} />
    </div>
  );
}
