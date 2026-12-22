import "../../../instrument";
import { describe, expect, it, vi } from "vitest";

import {
  breakAudioGraph,
  isMicrophoneOpen,
  listening,
  openAudioContexts,
  openMicrophones,
  plugMicrophones,
  seizeMicrophone,
} from "./testing/voice-browser";
import {
  chooseHearing,
  clickStart,
  passages,
  startListening,
} from "./testing/voice-listening";
import {
  press,
  readyRoute,
  setUpVoicePage,
  showVoicePage,
  startRecording,
  TRANSCRIBER,
  voice,
  wait,
} from "./testing/voice-page";

setUpVoicePage();

const MICROPHONES = ["MacBook Pro Microphone", "Studio Display Microphone"];

async function recordFrom(microphone: string | null): Promise<void> {
  plugMicrophones(MICROPHONES, { isAllowed: true });
  await chooseHearing("browser");
  await press(() => {
    voice().actions.setPreferences({ microphone });
  });
  await clickStart();
}

describe("the microphone a session records from", () => {
  it("is the system's default until another is picked", async () => {
    await recordFrom(null);

    expect(openMicrophones()).toStrictEqual(["default"]);
    expect(listening().hears).toBe("default");
  });

  it("is the one picked, for the level and for the browser's speech service alike", async () => {
    await recordFrom("mic-2");

    expect(openMicrophones()).toStrictEqual(["mic-2"]);
    expect(listening().hears).toBe("mic-2");
  });

  it("falls back to the system's default when the one picked is unplugged", async () => {
    await recordFrom("mic-9");

    expect(openMicrophones()).toStrictEqual(["default"]);
    expect(voice().problem).toBeNull();
  });
});

describe("a microphone the browser will not hand over", () => {
  it("is told apart from a missing one when another app holds it", async () => {
    seizeMicrophone();
    await startRecording();

    expect(voice()).toMatchObject({ phase: "idle", problem: "mic-busy" });
  });

  it("is told apart from a missing one on a page served over plain HTTP", async () => {
    Reflect.deleteProperty(navigator, "mediaDevices");
    showVoicePage();
    await wait(0);

    expect(voice().problem).toBe("mic-insecure");
  });
});

describe("a microphone whose sound cannot be measured", () => {
  it("stops a transcriber from listening to nothing", async () => {
    breakAudioGraph();
    await startListening("transcriber", readyRoute(undefined, [TRANSCRIBER]));

    expect(voice()).toMatchObject({ phase: "idle", problem: "audio-failed" });
    expect(isMicrophoneOpen()).toBeFalsy();
    expect(openAudioContexts()).toBe(0);
  });

  it("still lets the browser listen, which needs no level", async () => {
    breakAudioGraph();
    await startRecording();
    listening().conclude("the logo is blurry");
    await wait(1500);

    expect(passages()).toStrictEqual(["the logo is blurry"]);
    expect(voice()).toMatchObject({ phase: "recording", problem: null });
  });

  it("frees the browser's audio when a streamed key cannot tap it", async () => {
    vi.stubGlobal("AudioWorkletNode", null);
    await startListening(
      "transcriber",
      readyRoute(undefined, [
        { id: "mistral", name: "Mistral", source: "saved" },
      ])
    );
    await wait(100);

    expect(voice().problem).toBe("audio-failed");
    expect(openAudioContexts()).toBe(0);
  });
});
