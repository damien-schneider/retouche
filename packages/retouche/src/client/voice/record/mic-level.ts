import type { CaptureProblem } from "../voice";

export interface MicMeter {
  close: () => void;
  isMetered: boolean;
  read: () => number;
  stream: MediaStream;
}

type MicOpening =
  | { kind: "failed"; problem: CaptureProblem }
  | { kind: "open"; meter: MicMeter };

// Browsers hide `mediaDevices` from a page served over plain HTTP from another host.
export const NO_MEDIA_DEVICES: CaptureProblem = "mic-insecure";

const FLOOR_DB = -60;
const RANGE_DB = 50;
const ATTACK = 0.6;
const RELEASE = 0.08;
const FFT_SIZE = 1024;
const FRAME_MS = 1000 / 60;

const MIC_PROBLEMS = new Map(
  Object.entries({
    NotAllowedError: "mic-denied",
    NotReadableError: "mic-busy",
    SecurityError: "mic-denied",
  } satisfies Record<string, CaptureProblem>)
);

function loudness(samples: Float32Array): number {
  let sum = 0;
  for (const sample of samples) {
    sum += sample * sample;
  }
  const rms = Math.sqrt(sum / Math.max(1, samples.length));
  const decibels = 20 * Math.log10(Math.max(rms, 1e-6));
  return Math.min(1, Math.max(0, (decibels - FLOOR_DB) / RANGE_DB));
}

function releaser(stream: MediaStream, onEnded: () => void): () => void {
  const watch = new AbortController();
  for (const track of stream.getTracks()) {
    track.addEventListener("ended", onEnded, { signal: watch.signal });
  }
  return () => {
    watch.abort();
    for (const track of stream.getTracks()) {
      track.stop();
    }
  };
}

function analyserOf(context: AudioContext, stream: MediaStream): AnalyserNode {
  try {
    const analyser = context.createAnalyser();
    analyser.fftSize = FFT_SIZE;
    context.createMediaStreamSource(stream).connect(analyser);
    return analyser;
  } catch (error) {
    void Promise.allSettled([context.close()]);
    throw error;
  }
}

function meterOf(stream: MediaStream, release: () => void): MicMeter {
  const context = new AudioContext();
  const analyser = analyserOf(context, stream);
  const waking = context.resume();
  const samples = new Float32Array(analyser.fftSize);
  let level = 0;
  let readAt = Date.now();
  return {
    close: () => {
      release();
      void Promise.allSettled([waking, context.close()]);
    },
    isMetered: true,
    read: () => {
      analyser.getFloatTimeDomainData(samples);
      const target = loudness(samples);
      const now = Date.now();
      const rate = target > level ? ATTACK : RELEASE;
      level +=
        (target - level) * (1 - (1 - rate) ** ((now - readAt) / FRAME_MS));
      readAt = now;
      return level;
    },
    stream,
  };
}

const GONE_ERRORS = new Set(["NotFoundError", "OverconstrainedError"]);

async function streamFrom(microphone: string | null): Promise<MediaStream> {
  const audio = { echoCancellation: true, noiseSuppression: true };
  if (microphone === null) {
    return await navigator.mediaDevices.getUserMedia({ audio });
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { ...audio, deviceId: { exact: microphone } },
    });
  } catch (error) {
    const isGone = error instanceof DOMException && GONE_ERRORS.has(error.name);
    if (!isGone) {
      throw error;
    }
    return await navigator.mediaDevices.getUserMedia({ audio });
  }
}

export async function openMic(
  microphone: string | null,
  onEnded: () => void
): Promise<MicOpening> {
  if (!("mediaDevices" in navigator)) {
    return { kind: "failed", problem: NO_MEDIA_DEVICES };
  }
  let stream: MediaStream;
  try {
    stream = await streamFrom(microphone);
  } catch (error) {
    const name = error instanceof DOMException ? error.name : "";
    return { kind: "failed", problem: MIC_PROBLEMS.get(name) ?? "mic-missing" };
  }
  const release = releaser(stream, onEnded);
  try {
    return { kind: "open", meter: meterOf(stream, release) };
  } catch {
    return {
      kind: "open",
      meter: { close: release, isMetered: false, read: () => 0, stream },
    };
  }
}

// For what only works from the level: a meter, or a transcriber sent what rises above the silence.
export async function openMeteredMic(
  microphone: string | null,
  onEnded: () => void
): Promise<MicOpening> {
  const mic = await openMic(microphone, onEnded);
  if (mic.kind === "failed" || mic.meter.isMetered) {
    return mic;
  }
  mic.meter.close();
  return { kind: "failed", problem: "audio-failed" };
}
