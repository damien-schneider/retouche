import {
  act,
  cleanup,
  fireEvent,
  render,
  type RenderResult,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { optionLabels, pickOption } from "../../../../testing/select-field";
import {
  denyMicrophone,
  fakeVoiceBrowser,
  isMicrophoneOpen,
  openMicrophones,
  plugMicrophones,
} from "../../../session/testing/voice-browser";
import { fakeVoice } from "../../../testing/voice-fixture";
import type { Voice } from "../../../voice";
import { VoiceHarness } from "../../testing/voice-harness";
import { LISTENING_GROUP_NAME } from "../language-select";
import { MICROPHONE_NAME, TEST_MICROPHONE_NAME } from "./microphone-choice";

const MICROPHONES = ["MacBook Pro Microphone", "Studio Display Microphone"];

beforeEach(() => {
  vi.useFakeTimers();
  fakeVoiceBrowser();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

async function settle(): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(10);
  });
}

function listeningPicker(): HTMLElement {
  return screen.getByRole("button", {
    name: new RegExp(`^${LISTENING_GROUP_NAME}`, "u"),
  });
}

async function openListening(voice: Voice): Promise<RenderResult> {
  const shown = render(<VoiceHarness voice={voice} />);
  fireEvent.click(listeningPicker());
  await settle();
  return shown;
}

describe("the microphones the listening picker offers", () => {
  it("names each microphone the system has, after the system's own default", async () => {
    plugMicrophones(MICROPHONES, { isAllowed: true });
    await openListening(fakeVoice().voice);

    const [systemDefault, ...others] = optionLabels(MICROPHONE_NAME);

    expect(others).toStrictEqual(MICROPHONES);
    expect(systemDefault).not.toBe("");
  });

  it("names a USB microphone without the ids the browser appends", async () => {
    plugMicrophones(["ZV-1 (054c:0de4)", "Desk Mic (USB)"], {
      isAllowed: true,
    });
    await openListening(fakeVoice().voice);

    const [, ...others] = optionLabels(MICROPHONE_NAME);

    expect(others).toStrictEqual(["ZV-1", "Desk Mic (USB)"]);
  });

  it("keeps the microphone picked", async () => {
    plugMicrophones(MICROPHONES, { isAllowed: true });
    const { actions, voice } = fakeVoice();
    await openListening(voice);

    await pickOption(MICROPHONE_NAME, "Studio Display Microphone");

    expect(actions.setPreferences).toHaveBeenCalledWith({
      microphone: "mic-2",
    });
  });
});

describe("the microphone level in the listening picker", () => {
  it("listens to the microphone picked while the picker is open, and lets it go when folded", async () => {
    plugMicrophones(MICROPHONES, { isAllowed: true });
    const fake = fakeVoice();
    const voice = {
      ...fake.voice,
      preferences: { ...fake.voice.preferences, microphone: "mic-2" },
    };
    await openListening(voice);

    expect(openMicrophones()).toStrictEqual(["mic-2"]);

    fireEvent.click(listeningPicker());
    await settle();

    expect(isMicrophoneOpen()).toBeFalsy();
  });

  it("waits to be asked before turning on a microphone the page was never allowed", async () => {
    plugMicrophones(MICROPHONES, { isAllowed: false });
    await openListening(fakeVoice().voice);

    expect(isMicrophoneOpen()).toBeFalsy();

    fireEvent.click(screen.getByRole("button", { name: TEST_MICROPHONE_NAME }));
    await settle();

    expect(isMicrophoneOpen()).toBeTruthy();
    expect(optionLabels(MICROPHONE_NAME).slice(1)).toStrictEqual(MICROPHONES);
  });

  it("says why when the microphone is blocked", async () => {
    plugMicrophones(MICROPHONES, { isAllowed: false });
    denyMicrophone();
    await openListening(fakeVoice().voice);

    fireEvent.click(screen.getByRole("button", { name: TEST_MICROPHONE_NAME }));
    await settle();

    expect(screen.getByRole("alert").textContent).not.toBe("");
    expect(isMicrophoneOpen()).toBeFalsy();
  });
});
