import { useEffect, useRef, useState } from "react";

import { cssPixels } from "../../../css-pixels";
import { REDUCED_MOTION } from "../../../styles/tokens";
import type { Point } from "../../../surface/dock-geometry";
import { RECORDING_MARKS } from "../../view/live/live-styles";
import { type ArmedWave, armWave } from "./play-wave";
import { WAVE_TUNING } from "./wave-tuning";

function centerOf(box: DOMRect): Point {
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

export function originOf(canvas: HTMLCanvasElement): Point {
  const root = canvas.closest(".dt");
  for (const selector of RECORDING_MARKS) {
    for (const mark of root?.querySelectorAll(selector) ?? []) {
      const box = mark.getBoundingClientRect();
      if (box.width > 0) {
        return centerOf(box);
      }
    }
  }
  return { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 };
}

export function cornerOf(canvas: HTMLCanvasElement): number {
  const stage = canvas.closest(".dt")?.querySelector(".dt-stage");
  return stage ? cssPixels(getComputedStyle(stage).getPropertyValue("--r")) : 0;
}

export type WaveState = "ending" | "launched" | "waiting";

export function RecordWave({ state }: { state: WaveState }) {
  const [isPlayed, setIsPlayed] = useState(state === "ending");
  const armed = useRef<ArmedWave | null>(null);
  useEffect(() => {
    if (state === "launched") {
      armed.current?.launch();
    }
  }, [state]);
  if (isPlayed || matchMedia(REDUCED_MOTION).matches) {
    return null;
  }
  return (
    <canvas
      aria-hidden="true"
      className="dt-voice-wave"
      data-ending={state === "ending"}
      onTransitionEnd={(event) => {
        if (state === "ending" && event.target === event.currentTarget) {
          setIsPlayed(true);
        }
      }}
      ref={(canvas) => {
        if (!canvas) {
          return;
        }
        const wave = armWave(canvas, {
          kept: () => [
            ...(canvas.closest(".dt")?.querySelectorAll(".dt-surface") ?? []),
          ],
          onEnd: () => {
            setIsPlayed(true);
          },
          origin: () => originOf(canvas),
          speed: 1,
          tuning: { ...WAVE_TUNING, cornerRadius: cornerOf(canvas) },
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
