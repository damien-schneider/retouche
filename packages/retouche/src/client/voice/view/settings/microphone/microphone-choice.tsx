import { useState } from "react";

import type { MicMeter } from "../../../record/mic-level";
import type { Voice } from "../../../voice";
import { LevelBars } from "../../live/live-values";
import { PROBLEM_HINTS } from "../../problem/voice-problem";
import { SelectField } from "../choice";
import { type MicTest, useMicTest } from "./use-mic-test";

export const MICROPHONE_NAME = "Microphone";
export const TEST_MICROPHONE_NAME = "Test microphone";
const SYSTEM_DEFAULT_NAME = "System default";

// The meter only answers when read, so it is read once a frame.
function trackMeterLevel(
  meter: MicMeter,
  show: (level: number) => void
): () => void {
  let request = 0;
  const tick = () => {
    show(meter.read());
    request = requestAnimationFrame(tick);
  };
  tick();
  return () => {
    cancelAnimationFrame(request);
  };
}

function MicLevel({
  onAsk,
  test,
}: {
  onAsk: () => void;
  test: MicTest | null;
}) {
  const meter = test?.meter;
  if (meter) {
    return <LevelBars track={(show) => trackMeterLevel(meter, show)} />;
  }
  return test?.isAllowed === false && test.problem === null ? (
    <button
      aria-label={TEST_MICROPHONE_NAME}
      className="dt-voice-link"
      onClick={onAsk}
      type="button"
    >
      Test
    </button>
  ) : null;
}

export function MicrophoneChoice({ voice }: { voice: Voice }) {
  const [isAsked, setIsAsked] = useState(false);
  const { microphone } = voice.preferences;
  const test = useMicTest(microphone, isAsked);
  const microphones = test?.microphones ?? [];
  const problem = test?.problem ?? null;
  const isListed = microphones.some(({ id }) => id === microphone);
  return (
    <div className="dt-voice-mic">
      <SelectField
        about={null}
        aside={
          <MicLevel
            onAsk={() => {
              setIsAsked(true);
            }}
            test={test}
          />
        }
        name={MICROPHONE_NAME}
        onPick={(id) => {
          voice.actions.setPreferences({ microphone: id === "" ? null : id });
        }}
        options={[
          { label: SYSTEM_DEFAULT_NAME, value: "" },
          ...microphones.map(({ id, label }) => ({ label, value: id })),
        ]}
        value={isListed && microphone !== null ? microphone : ""}
      />
      {problem !== null && (
        <p className="dt-voice-hint" role="alert">
          {PROBLEM_HINTS[problem]}
        </p>
      )}
    </div>
  );
}
