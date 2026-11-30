import type { Viewport } from "../../../surface/dock-geometry";
import type { WaveCourse, WaveFrame } from "./wave-motion";
import { smoothstep } from "./wave-motion";
import type { WaveTuning } from "./wave-tuning";

export const SPARK_COUNT = 16;
export const EDGE_ROUND = 96;
export const LUMP_COUNT = 7;

const GAP = 8;
const FLIGHT = 36;
const REACH = 90;
const SPREAD = 0.8;
const GATHER_DOTS = 0.65;

interface Spark {
  brightness: number;
  drift: number;
  heading: number;
  hop: number;
  hopOffset: number;
  index: number;
  life: number;
  pace: number;
  phase: number;
  size: number;
  sway: number;
  swayRate: number;
  twinkleRate: number;
}

export interface SparkScene {
  course: WaveCourse;
  frame: WaveFrame;
  tuning: WaveTuning;
}

const fraction = (value: number) => value - Math.floor(value);
const hash = (index: number, beat: number, salt: number) =>
  fraction(
    Math.sin(index * 12.9898 + beat * 78.233 + salt * 37.719) * 43_758.5453
  );
const seeded = (index: number, step: number, salt: number) =>
  fraction(Math.sin(index * step + salt) * 43_758.5453);

const SPARKS: Spark[] = Array.from({ length: SPARK_COUNT }, (_, slot) => {
  const index = slot + 1;
  const at = (step: number) => (index * step) % 1;
  const grain = at(0.5497004779);
  return {
    brightness: 0.3 + 0.7 * at(0.6055512755),
    drift: 15 + 50 * at(0.6710436067),
    heading: at(0.7548776662) * 2 * Math.PI,
    hop: 0.16 + 0.14 * at(0.1231056256),
    hopOffset: at(0.472135955),
    index,
    life: 0.4 + 0.6 * at(0.6457513111),
    pace: 0.35 + 0.72 * Math.sqrt(at(0.8191725134)),
    phase: at(0.6180339887) * 2 * Math.PI,
    size: 2.2 * (0.55 + 0.45 * grain * grain),
    sway: 3 + 11 * at(0.4142135624),
    swayRate: 2.5 + 3.5 * at(0.7320508076),
    twinkleRate: 8 + 12 * at(0.2360679775),
  };
});

function gathering(spark: Spark, { course, frame, tuning }: SparkScene) {
  const beat = frame.time / spark.hop + spark.hopOffset;
  const hop = fraction(beat);
  const shown = smoothstep(0, 0.25, hop) * (1 - smoothstep(0.55, 1, hop));
  const closing =
    1 - smoothstep(tuning.anticipation * 0.75, tuning.anticipation, frame.time);
  const start = course.base + GAP + FLIGHT;
  return {
    alpha: frame.sparkle * shown * closing * GATHER_DOTS,
    angle: hash(spark.index, Math.floor(beat), 1) * 2 * Math.PI,
    distance:
      start +
      Math.max(REACH - start, 0) * hash(spark.index, Math.floor(beat), 2) -
      FLIGHT * hop * hop,
    sway: 0,
  };
}

function flying(spark: Spark, { course, frame, tuning }: SparkScene) {
  const life = spark.life * tuning.particleLife;
  return {
    alpha: 1 - smoothstep(life * 0.55, life, frame.flying),
    angle: spark.heading,
    distance:
      course.base +
      ((frame.radius - course.base) * spark.pace + spark.drift * frame.flying) *
        SPREAD,
    sway:
      spark.sway *
      Math.sin(spark.swayRate * frame.flying + spark.phase) *
      Math.min(frame.flying / 0.25, 1),
  };
}

export function sparksAt(scene: SparkScene, into: Float32Array): Float32Array {
  const { course, frame } = scene;
  for (const [slot, spark] of SPARKS.entries()) {
    const twinkle =
      0.5 + 0.5 * Math.sin(frame.time * spark.twinkleRate + spark.phase);
    const at = frame.launched ? flying(spark, scene) : gathering(spark, scene);
    const cos = Math.cos(at.angle);
    const sin = Math.sin(at.angle);
    into.set(
      [
        course.origin.x + cos * at.distance - sin * at.sway,
        course.origin.y + sin * at.distance + cos * at.sway,
        spark.size,
        at.alpha * spark.brightness * (0.7 + 0.3 * twinkle),
      ],
      slot * 4
    );
  }
  return into;
}

export function lumpsAt(
  { size, time }: { size: Viewport; time: number },
  pulse: number,
  into: Float32Array
): Float32Array {
  const radius = Math.min(EDGE_ROUND, size.width / 2, size.height / 2);
  const perimeter = 2 * (size.width + size.height) - (8 - 2 * Math.PI) * radius;
  for (let slot = 0; slot < LUMP_COUNT; slot++) {
    const spread = seeded(slot, 12.9898, 1.3);
    const pace = seeded(slot, 78.233, 4.1);
    const width = seeded(slot, 39.425, 2.7);
    const swing =
      (0.25 + 0.3 * pulse) *
      Math.sin(time * (1.1 + 1.2 * spread) * (1 + pulse) + slot * 2.4);
    into.set(
      [
        (perimeter * (slot + 0.35 * spread)) / LUMP_COUNT +
          time * (-22 + 44 * pace) * (1 + 2 * pulse),
        (perimeter / LUMP_COUNT) * (0.2 + 0.25 * width),
        (0.2 + 2.6 * pace) * (1 + swing),
      ],
      slot * 3
    );
  }
  return into;
}
