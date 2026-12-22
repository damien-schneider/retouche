import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { pickOption } from "../../../testing/select-field";
import {
  fakeVoice,
  voicePassage,
  voiceSession,
} from "../../testing/voice-fixture";
import {
  AGENT_SELECT_NAME,
  AGENT_NAME as WRITER_NAME,
} from "../settings/agent/agent-choice";
import {
  DEVICE_NAME,
  LISTENING_GROUP_NAME as LISTENING_NAME,
  SPEECH_TO_TEXT_NAME,
} from "../settings/hearing-choice";
import { LANGUAGE_NAME } from "../settings/language-select";
import { LIVE_NAME, SCREENSHOTS_NAME } from "../settings/writing-options";
import { KEEPS_NAME } from "../start/voice-start";
import { VoiceHarness } from "../testing/voice-harness";
import { SESSIONS_NAME } from "./voice-head";

afterEach(cleanup);

const spoken = voiceSession({
  passages: [
    voicePassage("p1", { startMs: 1000, text: "The header feels heavy" }),
  ],
});

function picker(name: string): HTMLElement {
  return screen.getByRole("button", { name: new RegExp(`^${name}`, "u") });
}

describe("the start of a session", () => {
  it("says what a session keeps and asks nothing before recording", () => {
    const { voice } = fakeVoice();
    render(<VoiceHarness voice={voice} />);

    const keeps = screen.getByRole("list", { name: KEEPS_NAME });
    expect(within(keeps).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.queryAllByRole("combobox")).toHaveLength(0);
    expect(screen.getAllByRole("heading")).toHaveLength(1);
  });

  it("leaves the screenshots per run to the agent's choices", () => {
    const { voice } = fakeVoice();
    const preferences = { ...voice.preferences, images: 5 };
    render(<VoiceHarness voice={{ ...voice, preferences }} />);

    const keeps = screen.getByRole("list", { name: KEEPS_NAME });
    expect(keeps.textContent).not.toContain("5");
  });
});

describe("how the session listens", () => {
  it("is picked beside the record button, and stays open to compare the ways", async () => {
    const { actions, voice } = fakeVoice({ hearings: ["browser", "device"] });
    render(<VoiceHarness voice={voice} />);
    const listening = picker(LISTENING_NAME);

    fireEvent.click(listening);
    expect(listening.getAttribute("aria-expanded")).toBe("true");
    await pickOption(SPEECH_TO_TEXT_NAME, DEVICE_NAME);

    expect(actions.setPreferences).toHaveBeenCalledWith({ hearing: "device" });
    expect(listening.getAttribute("aria-expanded")).toBe("true");
  });

  it("folds away on Escape, back to its button", async () => {
    const { voice } = fakeVoice({ hearings: ["browser", "device"] });
    render(<VoiceHarness voice={voice} />);
    const listening = picker(LISTENING_NAME);
    fireEvent.click(listening);

    fireEvent.keyDown(
      screen.getByRole("combobox", { name: SPEECH_TO_TEXT_NAME }),
      { key: "Escape" }
    );

    expect(
      screen.queryByRole("combobox", { name: SPEECH_TO_TEXT_NAME })
    ).toBeNull();
    await waitFor(() => {
      expect(document.activeElement).toBe(listening);
    });
  });
});

describe("the language a session listens in", () => {
  it("offers only its language while recording", () => {
    const { voice } = fakeVoice({
      hearings: ["browser", "device"],
      phase: "recording",
    });
    render(<VoiceHarness voice={voice} />);

    fireEvent.click(picker(LISTENING_NAME));

    expect(
      screen.queryByRole("combobox", { name: SPEECH_TO_TEXT_NAME })
    ).toBeNull();
    expect(screen.getByRole("combobox", { name: LANGUAGE_NAME })).toBeTruthy();
  });

  it("saves the language it listens for", async () => {
    const { actions, voice } = fakeVoice();
    render(<VoiceHarness voice={voice} />);

    fireEvent.click(picker(LISTENING_NAME));
    await pickOption(LANGUAGE_NAME, "French (France)");

    expect(actions.setPreferences).toHaveBeenCalledWith({ language: "fr-FR" });
  });

  it("is asked only of a way to listen that takes it", () => {
    const { voice } = fakeVoice({
      hearings: ["browser"],
      transcribers: [{ id: "groq", name: "Groq", source: "saved" }],
    });
    const preferences = {
      ...voice.preferences,
      hearing: "transcriber" as const,
      transcriber: "groq",
    };
    render(<VoiceHarness voice={{ ...voice, preferences }} />);

    fireEvent.click(picker(LISTENING_NAME));

    expect(
      screen.getByRole("combobox", { name: SPEECH_TO_TEXT_NAME }).textContent
    ).toBe("Groq");
    expect(screen.queryByRole("combobox", { name: LANGUAGE_NAME })).toBeNull();
  });

  it("has nothing to change while a transcriber hears", () => {
    const { voice } = fakeVoice({ phase: "recording" });
    const preferences = {
      ...voice.preferences,
      hearing: "transcriber" as const,
    };
    render(<VoiceHarness voice={{ ...voice, preferences }} />);

    expect(screen.queryByRole("button", { name: LISTENING_NAME })).toBeNull();
  });
});

describe("the agent that writes the feedback", () => {
  it("is picked beside the record button among the agents installed", async () => {
    const { actions, voice } = fakeVoice();
    render(<VoiceHarness voice={voice} />);

    fireEvent.click(picker(WRITER_NAME));
    await pickOption(AGENT_SELECT_NAME, "Codex");

    expect(actions.setPreferences).toHaveBeenCalledWith({ agent: "codex" });
  });

  it("names the chosen agent on its button", () => {
    const { voice } = fakeVoice();
    render(<VoiceHarness voice={voice} />);

    expect(picker(WRITER_NAME).textContent).toContain("Claude Code");
  });

  it("saves when it writes and the screenshots it attaches", async () => {
    const { actions, voice } = fakeVoice();
    render(<VoiceHarness voice={voice} />);

    fireEvent.click(picker(WRITER_NAME));
    fireEvent.click(screen.getByRole("switch", { name: LIVE_NAME }));
    const count = screen.getByRole("textbox", { name: SCREENSHOTS_NAME });
    fireEvent.change(count, { target: { value: "2" } });

    expect(actions.setPreferences.mock.calls).toStrictEqual([
      [{ isLive: true }],
      [{ images: 2 }],
    ]);
  });
});

describe("the pickers while recording", () => {
  it("fold away on Escape, back to their button", async () => {
    const { voice } = fakeVoice({ phase: "recording" });
    render(<VoiceHarness voice={voice} />);
    const open = picker(LISTENING_NAME);
    fireEvent.click(open);

    fireEvent.keyDown(screen.getByRole("combobox", { name: LANGUAGE_NAME }), {
      key: "Escape",
    });

    expect(screen.queryByRole("combobox", { name: LANGUAGE_NAME })).toBeNull();
    await waitFor(() => {
      expect(document.activeElement).toBe(open);
    });
  });

  it("stay reachable while recording, unlike the saved sessions", () => {
    const { voice } = fakeVoice({ phase: "recording" });
    render(<VoiceHarness voice={voice} />);

    expect(picker(LISTENING_NAME)).toBeTruthy();
    expect(picker(WRITER_NAME)).toBeTruthy();
    expect(screen.queryByRole("button", { name: SESSIONS_NAME })).toBeNull();
  });
});

describe("a recording that ends because of how it listens", () => {
  it("opens the ways to listen when the browser returns no words", () => {
    const { voice } = fakeVoice({
      hearings: ["browser", "device"],
      phase: "recording",
    });
    const { rerender } = render(<VoiceHarness voice={voice} />);

    rerender(
      <VoiceHarness
        voice={{ ...voice, phase: "idle", problem: "speech-silent" }}
      />
    );

    expect(picker(LISTENING_NAME).getAttribute("aria-expanded")).toBe("true");
    expect(
      screen.getByRole("combobox", { name: SPEECH_TO_TEXT_NAME })
    ).toBeTruthy();
  });

  it("opens the language when the browser doesn't know it", () => {
    const { voice } = fakeVoice({ phase: "recording" });
    const { rerender } = render(<VoiceHarness voice={voice} />);

    rerender(
      <VoiceHarness
        voice={{ ...voice, phase: "idle", problem: "speech-language" }}
      />
    );

    expect(picker(LISTENING_NAME).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("combobox", { name: LANGUAGE_NAME })).toBeTruthy();
  });

  it("opens the ways to listen in place of the session's own choice when recording more fails", () => {
    const { voice } = fakeVoice({ phase: "starting", session: spoken });
    const { rerender } = render(<VoiceHarness voice={voice} />);

    rerender(
      <VoiceHarness
        voice={{ ...voice, phase: "idle", problem: "speech-network" }}
      />
    );

    expect(picker(LISTENING_NAME).getAttribute("aria-expanded")).toBe("true");
    expect(
      screen.getByRole("combobox", { name: SPEECH_TO_TEXT_NAME })
    ).toBeTruthy();
  });

  it("opens nothing for a problem shown before any recording", () => {
    const { voice } = fakeVoice({ problem: "unsupported" });
    render(<VoiceHarness voice={voice} />);

    expect(picker(LISTENING_NAME).getAttribute("aria-expanded")).toBe("false");
  });
});

describe("a recording that pauses because of how it listens", () => {
  it.each([
    [
      "speech-silent",
      () => screen.getByRole("combobox", { name: SPEECH_TO_TEXT_NAME }),
    ],
    [
      "speech-language",
      () => screen.getByRole("combobox", { name: LANGUAGE_NAME }),
    ],
  ] as const)(
    "opens the listening tray with what changes it when a recording pauses on %s",
    (problem, fix) => {
      const { voice } = fakeVoice({ phase: "recording", session: spoken });
      const { rerender } = render(<VoiceHarness voice={voice} />);

      rerender(<VoiceHarness voice={{ ...voice, phase: "paused", problem }} />);

      expect(picker(LISTENING_NAME).getAttribute("aria-expanded")).toBe("true");
      expect(fix()).toBeTruthy();
    }
  );
});

describe("the day a session was recorded", () => {
  const NOW = new Date(2026, 11, 5, 17, 50);

  afterEach(() => {
    vi.useRealTimers();
  });

  function titleOn(startedAt: Date): string {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    const session = { ...spoken, startedAt: startedAt.getTime() };
    render(<VoiceHarness voice={fakeVoice({ session }).voice} />);
    const { textContent } = screen.getByRole("heading", { level: 2 });
    return textContent.replaceAll("\u202F", " ");
  }

  it.each([
    ["today", new Date(2026, 11, 5, 17, 48), "Today, 5:48 PM"],
    ["yesterday", new Date(2026, 11, 4, 9, 2), "Yesterday, 9:02 AM"],
  ])("names a session from %s by the word for its day", (_, startedAt, day) => {
    expect(titleOn(startedAt)).toBe(day);
  });

  it("dates an older session without the year it shares with today", () => {
    const title = titleOn(new Date(2026, 11, 3, 17, 48));

    expect(title).not.toMatch(/Today|Yesterday|2026/u);
    expect(title).toContain("5:48 PM");
  });

  it("adds the year to a session from another year", () => {
    expect(titleOn(new Date(2025, 2, 7, 9, 5))).toContain("2025");
  });
});
