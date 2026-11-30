import { useEffect, useRef, useState } from "react";

import { REDUCED_MOTION } from "../../../styles/tokens";
import { RECORDING_MARK } from "../../view/live/live-styles";
import { type ArmedWave, armWave, type SourceBox } from "./play-wave";
import { WAVE_TUNING } from "./wave-tuning";

function sourceOf(canvas: HTMLCanvasElement): SourceBox {
  const marks = canvas.closest(".dt")?.querySelectorAll(RECORDING_MARK) ?? [];
  for (const mark of marks) {
    const box = mark.getBoundingClientRect();
    if (box.width > 0) {
      return box;
    }
  }
  return {
    height: 0,
    left: canvas.clientWidth / 2,
    top: canvas.clientHeight / 2,
    width: 0,
  };
}

export function RecordWave({ isLaunched }: { isLaunched: boolean }) {
  const [isPlayed, setIsPlayed] = useState(false);
  const armed = useRef<ArmedWave | null>(null);
  useEffect(() => {
    if (isLaunched) {
      armed.current?.launch();
    }
  }, [isLaunched]);
  if (isPlayed || matchMedia(REDUCED_MOTION).matches) {
    return null;
  }
  return (
    <canvas
      className="dt-voice-wave"
      ref={(canvas) => {
        if (!canvas) {
          return;
        }
        const wave = armWave(canvas, {
          onEnd: () => {
            setIsPlayed(true);
          },
          source: () => sourceOf(canvas),
          speed: 1,
          tuning: WAVE_TUNING,
        });
        armed.current = wave;
        return () => {
          wave.stop();
          armed.current = null;
        };
      }}
    />
  );
}
