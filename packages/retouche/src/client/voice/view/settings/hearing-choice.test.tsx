import {
  cleanup,
  fireEvent,
  render,
  type RenderResult,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { type ListedTranscriber, VOICE_MAX_IMAGES } from "../../../../protocol";
import { focusedIn } from "../../../testing/layer-page";
import {
  optionLabels,
  pickedLabel,
  pickOption,
} from "../../../testing/select-field";
import { localModel } from "../../session/testing/server/fake-model-route";
import { fakeVoice } from "../../testing/voice-fixture";
import type { Voice, VoicePreferences } from "../../voice";
import { VoiceHarness } from "../testing/voice-harness";
import { DEVICE_NAME, SPEECH_TO_TEXT_NAME } from "./hearing-choice";
import { BROWSER_NAME, LISTENING_GROUP_NAME } from "./language-select";
import { MICROPHONE_NAME } from "./microphone/microphone-choice";
import {
  ADD_KEY_NAME,
  CONFIRM_FORGET_NAME,
  FORGET_KEY_NAME,
  KEY_NAME,
  PROVIDER_NAME,
  SAVE_KEY_NAME,
} from "./transcriber-key";

afterEach(cleanup);

const CONFIGURED: ListedTranscriber = {
  id: "configured",
  name: "Groq Whisper",
  source: "config",
};
const SAVED: ListedTranscriber = { id: "groq", name: "Groq", source: "saved" };
const FROM_ENV: ListedTranscriber = {
  id: "openai",
  keyEnv: "OPENAI_API_KEY",
  name: "OpenAI",
  source: "env",
};

function chosen(next: Partial<VoicePreferences>): VoicePreferences {
  return {
    agent: "claude",
    agentSettings: {},
    hearing: "browser",
    images: VOICE_MAX_IMAGES,
    isLive: false,
    language: "en-US",
    microphone: null,
    transcriber: null,
    ...next,
  };
}

function listeningPicker(): HTMLElement | null {
  return screen.queryByRole("button", {
    name: new RegExp(`^${LISTENING_GROUP_NAME}`, "u"),
  });
}

function showListening(voice: Voice): RenderResult {
  const shown = render(<VoiceHarness voice={voice} />);
  const picker = listeningPicker();
  if (picker) {
    fireEvent.click(picker);
  }
  return shown;
}

function named(name: string): RegExp {
  return new RegExp(`^${name}`, "u");
}

function listeningOptions(): string[] {
  return optionLabels(SPEECH_TO_TEXT_NAME);
}

function enterKey(provider: string, key: string): void {
  fireEvent.click(screen.getByRole("button", { name: ADD_KEY_NAME }));
  fireEvent.click(
    within(screen.getByRole("group", { name: PROVIDER_NAME })).getByRole(
      "button",
      { name: provider }
    )
  );
  fireEvent.change(screen.getByLabelText(KEY_NAME), {
    target: { value: key },
  });
  fireEvent.click(screen.getByRole("button", { name: SAVE_KEY_NAME }));
}

describe("how Retouche listens", () => {
  it("offers the ways of listening this browser can use, then each speech-to-text key", () => {
    const { voice } = fakeVoice({
      hearings: ["browser"],
      transcribers: [CONFIGURED, FROM_ENV],
    });
    showListening(voice);

    const options = listeningOptions();
    expect(options).toHaveLength(3);
    for (const [index, name] of [
      BROWSER_NAME,
      "Groq Whisper",
      "OpenAI",
    ].entries()) {
      expect(options[index]).toMatch(named(name));
    }
  });

  it("saves the way of listening", async () => {
    const { actions, voice } = fakeVoice({ hearings: ["browser", "device"] });
    showListening(voice);

    await pickOption(SPEECH_TO_TEXT_NAME, DEVICE_NAME);

    expect(actions.setPreferences).toHaveBeenCalledWith({ hearing: "device" });
  });

  it("listens through a key found on the dev server only once it is picked", async () => {
    const { actions, voice } = fakeVoice({
      hearings: ["browser"],
      transcribers: [FROM_ENV],
    });
    showListening(voice);
    const pickedFirst = pickedLabel(SPEECH_TO_TEXT_NAME);

    await pickOption(SPEECH_TO_TEXT_NAME, "OpenAI");

    expect(pickedFirst).toBe(BROWSER_NAME);
    expect(actions.setPreferences).toHaveBeenCalledWith({
      hearing: "transcriber",
      transcriber: "openai",
    });
  });
});

describe("when Retouche asks how to listen", () => {
  it("still opens on the one way it can listen, to pick the microphone", () => {
    const { voice } = fakeVoice({ hearings: ["browser"] });
    showListening(voice);

    expect(listeningOptions()).toHaveLength(1);
    expect(
      screen.getByRole("combobox", { name: MICROPHONE_NAME })
    ).toBeTruthy();
  });

  it("names no way of listening while the saved one does not work in this browser", () => {
    const { voice } = fakeVoice({ hearings: [], transcribers: [FROM_ENV] });
    render(<VoiceHarness voice={voice} />);

    expect(listeningPicker()?.textContent).toBe("None");
  });

  it("asks how to listen only before the session starts", () => {
    const { voice } = fakeVoice({
      hearings: ["browser", "device"],
      phase: "recording",
    });
    showListening(voice);

    expect(
      screen.queryByRole("combobox", { name: SPEECH_TO_TEXT_NAME })
    ).toBeNull();
  });
});

describe("a speech-to-text key added from the start screen", () => {
  it("is handed to the dev server with its provider, and the form closes", async () => {
    const { actions, voice } = fakeVoice({ canAddKey: true });
    showListening(voice);

    enterKey("Groq", "gsk-1");

    await waitFor(() => {
      expect(screen.queryByLabelText(KEY_NAME)).toBeNull();
    });
    expect(actions.saveKey).toHaveBeenCalledWith("groq", "gsk-1");
  });

  it("stays typed in, with the provider's reason, when it is refused", async () => {
    const { actions, voice } = fakeVoice({ canAddKey: true });
    actions.saveKey.mockResolvedValue("Groq turned the key down.");
    showListening(voice);

    enterKey("Groq", "gsk-typo");

    await expect(
      screen.findByText("Groq turned the key down.")
    ).resolves.toBeTruthy();
    expect(screen.getByDisplayValue("gsk-typo")).toBeTruthy();
  });

  it("is not offered where this browser cannot send audio", () => {
    const { voice } = fakeVoice({ canAddKey: false });
    showListening(voice);

    expect(screen.queryByRole("button", { name: ADD_KEY_NAME })).toBeNull();
  });

  it("is forgotten on a second press while listening through it, unlike a key the dev server holds", () => {
    const { actions, voice } = fakeVoice({
      canAddKey: true,
      preferences: chosen({ hearing: "transcriber", transcriber: "groq" }),
      transcribers: [SAVED, FROM_ENV],
    });
    showListening(voice);

    fireEvent.click(screen.getByRole("button", { name: FORGET_KEY_NAME }));
    expect(actions.forgetKey).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: CONFIRM_FORGET_NAME }));
    cleanup();
    const { voice: throughEnv } = fakeVoice({
      canAddKey: true,
      preferences: chosen({ hearing: "transcriber", transcriber: "openai" }),
      transcribers: [SAVED, FROM_ENV],
    });
    showListening(throughEnv);

    expect(actions.forgetKey).toHaveBeenCalledWith("groq");
    expect(screen.queryByRole("button", { name: FORGET_KEY_NAME })).toBeNull();
  });
});

describe("forgetting the key in use", () => {
  it("moves the keyboard to the select, as its own button leaves", async () => {
    const { voice } = fakeVoice({
      preferences: chosen({ hearing: "transcriber", transcriber: "groq" }),
      transcribers: [SAVED, FROM_ENV],
    });
    showListening(voice);
    fireEvent.click(screen.getByRole("button", { name: FORGET_KEY_NAME }));
    fireEvent.click(screen.getByRole("button", { name: CONFIRM_FORGET_NAME }));

    const select = screen.getByRole("combobox", { name: SPEECH_TO_TEXT_NAME });
    await waitFor(() => {
      expect(focusedIn(select) ?? document.activeElement).toBe(select);
    });
  });
});

describe("a computer that runs local models", () => {
  it("still offers a speech-to-text key", () => {
    const { voice } = fakeVoice({
      canAddKey: true,
      transcribers: [localModel("local-small", "ready")],
    });
    showListening(voice);

    expect(screen.getByRole("button", { name: ADD_KEY_NAME })).toBeTruthy();
  });
});

describe("once a key is ready to listen through", () => {
  it("offers no other key to add", () => {
    const { voice } = fakeVoice({ canAddKey: true, transcribers: [FROM_ENV] });
    showListening(voice);

    expect(screen.queryByRole("button", { name: ADD_KEY_NAME })).toBeNull();
  });

  it("lands on the way of listening the saved key gives", async () => {
    const { actions, voice } = fakeVoice({ canAddKey: true });
    const { voice: withKey } = fakeVoice({
      canAddKey: true,
      preferences: chosen({ hearing: "transcriber", transcriber: "groq" }),
      transcribers: [SAVED],
    });
    const { rerender } = showListening(voice);
    actions.saveKey.mockImplementation(async () => {
      await Promise.resolve();
      rerender(<VoiceHarness voice={withKey} />);
      return null;
    });

    enterKey("Groq", "gsk-1");

    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("combobox", { name: SPEECH_TO_TEXT_NAME })
      );
    });
  });
});
