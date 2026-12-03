import { useState } from "react";

import type { MicMeter } from "../../../record/mic-level";
import type { Voice } from "../../../voice";
import { PROBLEM_HINTS } from "../../voice-problem";
import { SelectField } from "../choice";
import { playLevelWave } from "./level-wave";
import { type MicTest, useMicTest } from "./use-mic-test";

export const MICROPHONE_NAME = "Microphone";
export const TEST_MICROPHONE_NAME = "Test microphone";
const SYSTEM_DEFAULT_NAME = "System default";

function LevelWave({ meter }: { meter: MicMeter }) {
  return (
    <canvas
      aria-hidden="true"
      className="dt-voice-mic-wave"
      ref={(canvas) => {
        if (canvas) {
          return playLevelWave(canvas, meter.read);
        }
      }}
    />
  );
}

function MicLevel({
  onAsk,
  test,
}: {
  onAsk: () => void;
  test: MicTest | null;
}) {
  if (test?.problem) {
    return (
      <p className="dt-voice-mic-level" role="alert">
        {PROBLEM_HINTS[test.problem].text}
      </p>
    );
  }
  if (test?.meter) {
    return (
      <div className="dt-voice-mic-level">
        <LevelWave meter={test.meter} />
      </div>
    );
  }
  return (
    <div className="dt-voice-mic-level">
      {test?.isAllowed === false && (
        <button className="dt-voice-link" onClick={onAsk} type="button">
          {TEST_MICROPHONE_NAME}
        </button>
      )}
    </div>
  );
}

export function MicrophoneChoice({ voice }: { voice: Voice }) {
  const [isAsked, setIsAsked] = useState(false);
  const { microphone } = voice.preferences;
  const test = useMicTest(microphone, isAsked);
  const microphones = test?.microphones ?? [];
  const isListed = microphones.some(({ id }) => id === microphone);
  return (
    <div className="dt-voice-mic">
      <SelectField
        about={null}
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
      <MicLevel
        onAsk={() => {
          setIsAsked(true);
        }}
        test={test}
      />
    </div>
  );
}
