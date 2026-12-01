import { armWave } from "../src/client/voice/page/wave/play-wave";
import {
  WAVE_TUNING,
  type WaveTuning,
} from "../src/client/voice/page/wave/wave-tuning";
import { startHardCases } from "./hard-cases";
import { element, holdMovers, startMovers } from "./moving-content";

interface Slider {
  key: keyof WaveTuning;
  max: number;
  step: number;
}

const SLIDERS: Slider[] = [
  { key: "travel", max: 3, step: 0.05 },
  { key: "amplitude", max: 80, step: 1 },
  { key: "lensWidth", max: 300, step: 5 },
  { key: "aberration", max: 1, step: 0.02 },
  { key: "blur", max: 40, step: 1 },
  { key: "swell", max: 60, step: 1 },
  { key: "lead", max: 300, step: 5 },
  { key: "tail", max: 500, step: 10 },
  { key: "strength", max: 1, step: 0.02 },
  { key: "rimWidth", max: 40, step: 1 },
  { key: "rimUnevenness", max: 2, step: 0.05 },
  { key: "rimStrength", max: 1, step: 0.02 },
  { key: "rimFade", max: 4, step: 0.05 },
  { key: "cornerRadius", max: 80, step: 1 },
];

const tuning: WaveTuning = { ...WAVE_TUNING };
const params = new URLSearchParams(location.search);
const record = element("record", HTMLButtonElement);
const speed = element("speed", HTMLSelectElement);
const loop = element("loop", HTMLInputElement);
const still = element("still", HTMLInputElement);
let stopWave: (() => void) | undefined;

function sliderRow({ key, max, step }: Slider) {
  const label = document.createElement("label");
  const input = document.createElement("input");
  const value = document.createElement("output");
  input.type = "range";
  input.min = "0";
  input.max = String(max);
  input.step = String(step);
  input.value = String(tuning[key]);
  value.textContent = input.value;
  input.addEventListener("input", () => {
    tuning[key] = Number(input.value);
    value.textContent = input.value;
  });
  label.append(key, input, value);
  return label;
}

function recordCenter() {
  const box = record.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

function play() {
  stopWave?.();
  document.querySelector(".wave")?.remove();
  const canvas = document.createElement("canvas");
  canvas.className = "wave";
  canvas.dataset.retouche = "";
  document.body.append(canvas);
  const wave = armWave(canvas, {
    onEnd: () => {
      stopWave?.();
      stopWave = undefined;
      canvas.remove();
      if (loop.checked) {
        setTimeout(play, 500);
      }
    },
    kept: () => [],
    origin: recordCenter,
    speed: Number(speed.value),
    tuning: { ...tuning },
  });
  stopWave = wave.stop;
  wave.launch();
}

function toggle(id: string, apply: (isOn: boolean) => void) {
  const input = element(id, HTMLInputElement);
  input.checked = params.has(id);
  apply(input.checked);
  input.addEventListener("change", () => {
    apply(input.checked);
  });
}

element("sliders", HTMLDivElement).append(...SLIDERS.map(sliderRow));
speed.value = params.get("speed") ?? "1";
toggle("dark", (isOn) => {
  document.documentElement.dataset.theme = isOn ? "dark" : "light";
});
toggle("pinned", (isOn) => {
  document.documentElement.toggleAttribute("data-pinned", isOn);
});
loop.checked = params.has("loop");
startMovers(() => still.checked);
startHardCases(() => still.checked);
toggle("still", holdMovers);
toggle("crowded", (isOn) => {
  element("crowd", HTMLDivElement).hidden = !isOn;
});
toggle("backdropped", (isOn) => {
  element("backdrop", HTMLDivElement).hidden = !isOn;
});
record.addEventListener("click", play);
element("play", HTMLButtonElement).addEventListener("click", play);
Object.assign(window, { playWave: play });
