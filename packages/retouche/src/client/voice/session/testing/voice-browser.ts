import { vi } from "vitest";
import { z } from "zod";

import {
  FakeMediaRecorder,
  forgetRecorders,
  hearAloud,
} from "./fake-media-recorder";
import { FakeSpeechPhrase } from "./fake-speech-phrase";

interface HeardLine {
  isFinal: boolean;
  text: string;
}

interface FakeTrack extends EventTarget {
  device: string;
  isLive: boolean;
  kind: "audio";
  stop: () => void;
}

interface FakeMicrophone {
  deviceId: string;
  groupId: string;
  kind: "audioinput";
  label: string;
}

const SYSTEM_DEFAULT = "default";

const micPermission = Object.assign<EventTarget, { state: PermissionState }>(
  new EventTarget(),
  { state: "prompt" }
);

const microphone = {
  devices: new Array<FakeMicrophone>(),
  isActivated: false,
  isAllowed: false,
  isAudioStuck: false,
  isDenied: false,
  isGraphBroken: false,
  isSeized: false,
  loudness: 0,
  openContexts: 0,
  prompt: Promise.resolve(null),
  said: new Array<string>(),
  tracks: new Array<FakeTrack>(),
};
const recognitions: FakeRecognition[] = [];
const installs: (() => void)[] = [];
const deviceChecks: string[] = [];

function resultList(lines: readonly HeardLine[]) {
  const results = Object.fromEntries(
    lines.map(({ isFinal, text }, index) => [
      index,
      { 0: { transcript: text }, isFinal, length: 1 },
    ])
  );
  return { ...results, length: lines.length };
}

class FakeRecognition extends EventTarget {
  continuous = false;
  interimResults = false;
  lang = "";
  processLocally = false;
  phrases: FakeSpeechPhrase[] = [];
  isListening = false;
  hears = SYSTEM_DEFAULT;
  #finals: HeardLine[] = [];

  constructor() {
    super();
    recognitions.push(this);
  }

  start(track?: FakeTrack): void {
    this.hears = track?.device ?? SYSTEM_DEFAULT;
    this.isListening = true;
    this.#finals = [];
  }

  abort(): void {
    this.isListening = false;
  }

  say(text: string): void {
    this.#emit([...this.#finals, { isFinal: false, text }]);
  }

  conclude(text: string): void {
    this.#finals = [...this.#finals, { isFinal: true, text }];
    this.#emit(this.#finals);
  }

  fail(error: string): void {
    this.dispatchEvent(Object.assign(new Event("error"), { error }));
  }

  end(): void {
    this.isListening = false;
    this.dispatchEvent(new Event("end"));
  }

  #emit(lines: readonly HeardLine[]): void {
    const resultIndex = Math.max(0, lines.length - 1);
    this.dispatchEvent(
      Object.assign(new Event("result"), {
        resultIndex,
        results: resultList(lines),
      })
    );
  }
}

export function listening(): FakeRecognition {
  const recognition = recognitions.findLast(({ isListening }) => isListening);
  if (!recognition) {
    throw new Error("Nothing is listening");
  }
  return recognition;
}

export function isAnyoneListening(): boolean {
  return recognitions.some(({ isListening }) => isListening);
}

export function speakAt(loudness: number): void {
  microphone.loudness = loudness;
}

export function sayAloud(text: string): void {
  microphone.loudness = 0.3;
  microphone.said.push(text);
  hearAloud(text);
}

export function sayQuietly(text: string): void {
  microphone.loudness = 0.002;
  microphone.said.push(text);
  hearAloud(text);
}

export function wordsSaid(): string {
  return microphone.said.join(" ").trim();
}

export function forgetWordsSaid(): void {
  microphone.said = [];
}

export function withActivation(action: () => void): void {
  microphone.isActivated = true;
  try {
    action();
  } finally {
    microphone.isActivated = false;
  }
}

export function setMicPermission(state: PermissionState): void {
  micPermission.state = state;
  micPermission.dispatchEvent(new Event("change"));
}

export function unplugMicrophone(): void {
  for (const track of microphone.tracks) {
    track.dispatchEvent(new Event("ended"));
  }
}

export function askedOnDevice(): readonly string[] {
  return deviceChecks;
}

export function offerOnDevice(statuses: Record<string, string>): void {
  Object.assign(FakeRecognition, {
    available: async (options: { langs: string[] }) => {
      deviceChecks.push(options.langs[0] ?? "");
      await Promise.resolve();
      return statuses[options.langs[0] ?? ""] ?? "unavailable";
    },
    install: async (options: { langs: string[] }) => {
      if (!microphone.isActivated) {
        throw new DOMException("Needs a click", "NotAllowedError");
      }
      const installed = Promise.withResolvers<boolean>();
      installs.push(() => {
        statuses[options.langs[0] ?? ""] = "available";
        installed.resolve(true);
      });
      return await installed.promise;
    },
  });
}

export function finishInstalling(): void {
  for (const install of installs.splice(0)) {
    install();
  }
}

export function supportPhrases(): void {
  vi.stubGlobal("SpeechRecognitionPhrase", FakeSpeechPhrase);
}

export function denyMicrophone(): void {
  microphone.isDenied = true;
}

export function seizeMicrophone(): void {
  microphone.isSeized = true;
}

export function breakAudioGraph(): void {
  microphone.isGraphBroken = true;
}

export function openAudioContexts(): number {
  return microphone.openContexts;
}

export function stallAudio(): void {
  microphone.isAudioStuck = true;
}

export function holdMicrophone(): () => void {
  const prompt = Promise.withResolvers<null>();
  microphone.prompt = prompt.promise;
  return () => {
    prompt.resolve(null);
  };
}

export function isMicrophoneOpen(): boolean {
  return microphone.tracks.some(({ isLive }) => isLive);
}

export function openMicrophones(): string[] {
  return microphone.tracks
    .filter(({ isLive }) => isLive)
    .map(({ device }) => device);
}

export function plugMicrophones(
  names: readonly string[],
  { isAllowed }: { isAllowed: boolean }
): void {
  microphone.isAllowed = isAllowed;
  microphone.devices = [
    { label: `Default - ${names[0] ?? ""}`, name: SYSTEM_DEFAULT },
    ...names.map((label, index) => ({ label, name: `mic-${index + 1}` })),
  ].map(({ label, name }) => ({
    deviceId: name,
    groupId: name,
    kind: "audioinput",
    label,
  }));
}

function fakeWorkletNode() {
  return {
    port: Object.assign(new EventTarget(), {
      close: () => null,
      start: () => null,
    }),
  };
}

function fakeAudioContext() {
  microphone.openContexts++;
  return {
    audioWorklet: {
      addModule: async () => {
        await (microphone.isAudioStuck
          ? Promise.withResolvers<null>().promise
          : Promise.resolve());
      },
    },
    close: async () => {
      microphone.openContexts--;
      await Promise.resolve();
    },
    createAnalyser: () => ({
      fftSize: 0,
      getFloatTimeDomainData: (samples: Float32Array) => {
        samples.fill(microphone.loudness);
      },
    }),
    createMediaStreamSource: () => {
      if (microphone.isGraphBroken) {
        throw new DOMException("Another sample rate", "NotSupportedError");
      }
      return { connect: () => null };
    },
    resume: async () => {
      await Promise.resolve();
    },
    sampleRate: 48_000,
  };
}

function deviceAsked(constraints: MediaStreamConstraints): string {
  const asked = z
    .object({ audio: z.object({ deviceId: z.object({ exact: z.string() }) }) })
    .safeParse(constraints);
  return asked.success ? asked.data.audio.deviceId.exact : SYSTEM_DEFAULT;
}

async function getUserMedia(constraints: MediaStreamConstraints) {
  await microphone.prompt;
  if (microphone.isDenied) {
    throw new DOMException("Permission denied", "NotAllowedError");
  }
  if (microphone.isSeized) {
    throw new DOMException("Device in use", "NotReadableError");
  }
  const device = deviceAsked(constraints);
  const isPlugged = microphone.devices.some(
    ({ deviceId }) => deviceId === device
  );
  if (device !== SYSTEM_DEFAULT && !isPlugged) {
    throw new DOMException("No such microphone", "OverconstrainedError");
  }
  microphone.isAllowed = true;
  const track: FakeTrack = Object.assign(new EventTarget(), {
    device,
    isLive: true,
    kind: "audio" as const,
    stop: () => {
      track.isLive = false;
    },
  });
  microphone.tracks.push(track);
  return { getAudioTracks: () => [track], getTracks: () => [track] };
}

async function enumerateDevices() {
  await Promise.resolve();
  return microphone.devices.map((device) => ({
    ...device,
    label: microphone.isAllowed ? device.label : "",
  }));
}

export function browseWith(brands: readonly string[]): void {
  Object.defineProperty(navigator, "userAgentData", {
    configurable: true,
    value: { brands: brands.map((brand) => ({ brand, version: "1" })) },
  });
}

function fakeMicPermission(): void {
  micPermission.state = "prompt";
  Object.defineProperty(navigator, "permissions", {
    configurable: true,
    value: {
      query: async ({ name }: PermissionDescriptor) => {
        await Promise.resolve();
        if (name !== "microphone") {
          throw new TypeError(`No fake permission for ${name}`);
        }
        return micPermission;
      },
    },
  });
}

function resetMicrophone(): void {
  microphone.isDenied = false;
  microphone.isSeized = false;
  microphone.isGraphBroken = false;
  microphone.openContexts = 0;
  microphone.isAudioStuck = false;
  microphone.isActivated = false;
  microphone.isAllowed = false;
  microphone.devices = [];
  microphone.loudness = 0;
  microphone.prompt = Promise.resolve(null);
  microphone.tracks = [];
  microphone.said = [];
}

export function fakeVoiceBrowser(): void {
  Reflect.deleteProperty(navigator, "userAgentData");
  resetMicrophone();
  fakeMicPermission();
  recognitions.length = 0;
  forgetRecorders();
  installs.length = 0;
  deviceChecks.length = 0;
  Reflect.deleteProperty(FakeRecognition, "available");
  Reflect.deleteProperty(FakeRecognition, "install");
  vi.stubGlobal("SpeechRecognition", FakeRecognition);
  vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
  vi.stubGlobal("AudioContext", fakeAudioContext);
  vi.stubGlobal("AudioWorkletNode", fakeWorkletNode);
  Object.defineProperty(Element.prototype, "checkVisibility", {
    configurable: true,
    value(this: Element) {
      return this.closest("[hidden]") === null;
    },
  });
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: Object.assign(new EventTarget(), {
      enumerateDevices,
      getUserMedia,
    }),
  });
  let made = 0;
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: () => {
      made++;
      return `blob:shot-${made}`;
    },
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: () => null,
  });
}
