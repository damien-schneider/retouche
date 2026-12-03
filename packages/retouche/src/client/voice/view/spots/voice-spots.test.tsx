import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { SETTINGS_NAME } from "../composer/pickers/composer-tray";
import { AGENT_NAME as WRITER_NAME } from "../settings/agent/agent-choice";
import { LISTENING_GROUP_NAME as LISTENING_NAME } from "../settings/hearing-choice";
import {
  LANGUAGE_NAME,
  LIVE_NAME,
  SCREENSHOTS_NAME,
} from "../settings/voice-options";
import { KEEPS_NAME } from "../start/voice-start";
import { VoiceHarness } from "../testing/voice-harness";
import { fakeVoice } from "../voice-fixture";
import { SESSIONS_NAME } from "./voice-head";

afterEach(cleanup);

function picker(name: string): HTMLElement {
  return screen.getByRole("button", { name: new RegExp(`^${name}`, "u") });
}

function choices(name: string): HTMLElement {
  return screen.getByRole("group", { name });
}

function settingsButton(): HTMLElement {
  return within(screen.getByRole("group", { name: "Recorder" })).getByRole(
    "button",
    { name: SETTINGS_NAME }
  );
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

  it("leaves the screenshots per run to the settings", () => {
    const { voice } = fakeVoice();
    const preferences = { ...voice.preferences, images: 5 };
    render(<VoiceHarness voice={{ ...voice, preferences }} />);

    const keeps = screen.getByRole("list", { name: KEEPS_NAME });
    expect(keeps.textContent).not.toContain("5");
  });
});

describe("how the session listens", () => {
  it("is picked beside the record button, which folds the choice away and keeps focus", () => {
    const { actions, voice } = fakeVoice({ hearings: ["browser", "device"] });
    render(<VoiceHarness voice={voice} />);
    const listening = picker(LISTENING_NAME);

    fireEvent.click(listening);
    expect(listening.getAttribute("aria-expanded")).toBe("true");
    const ways = within(choices(LISTENING_NAME)).getAllByRole("button");
    fireEvent.click(ways[1] ?? listening);

    expect(actions.setPreferences).toHaveBeenCalledWith({ hearing: "device" });
    expect(screen.queryByRole("group", { name: LISTENING_NAME })).toBeNull();
    expect(document.activeElement).toBe(listening);
  });

  it("folds away on Escape, back to its button, leaving the panel where it is", () => {
    const { voice } = fakeVoice({ hearings: ["browser", "device"] });
    const { container } = render(<VoiceHarness voice={voice} />);
    const panelKeys: string[] = [];
    container.addEventListener("keydown", ({ key }) => {
      panelKeys.push(key);
    });
    const listening = picker(LISTENING_NAME);
    fireEvent.click(listening);

    const [first] = within(choices(LISTENING_NAME)).getAllByRole("button");
    fireEvent.keyDown(first ?? listening, { key: "Escape" });

    expect(screen.queryByRole("group", { name: LISTENING_NAME })).toBeNull();
    expect(document.activeElement).toBe(listening);
    expect(panelKeys).toStrictEqual([]);
  });

  it("is not offered while recording", () => {
    const { voice } = fakeVoice({
      hearings: ["browser", "device"],
      phase: "recording",
    });
    render(<VoiceHarness voice={voice} />);

    expect(
      screen.queryByRole("button", { name: new RegExp(`^${LISTENING_NAME}`) })
    ).toBeNull();
  });
});

describe("the agent that writes the feedback", () => {
  it("is picked beside the record button among the agents installed", () => {
    const { actions, voice } = fakeVoice();
    render(<VoiceHarness voice={voice} />);

    fireEvent.click(picker(WRITER_NAME));
    const agents = within(choices(WRITER_NAME)).getAllByRole("button", {
      pressed: false,
    });
    fireEvent.click(agents[0] ?? picker(WRITER_NAME));

    expect(actions.setPreferences).toHaveBeenCalledWith({ agent: "codex" });
  });

  it("names the chosen agent on its button", () => {
    const { voice } = fakeVoice();
    render(<VoiceHarness voice={voice} />);

    expect(picker(WRITER_NAME).textContent).toContain("Claude Code");
  });
});

describe("the session's settings", () => {
  it("open beside how the session listens and save the language, live mode and screenshots", () => {
    const { actions, voice } = fakeVoice();
    render(<VoiceHarness voice={voice} />);

    fireEvent.click(settingsButton());
    fireEvent.change(screen.getByRole("combobox", { name: LANGUAGE_NAME }), {
      target: { value: "fr-FR" },
    });
    fireEvent.click(screen.getByRole("button", { name: LIVE_NAME }));
    fireEvent.change(screen.getByRole("combobox", { name: SCREENSHOTS_NAME }), {
      target: { value: "2" },
    });

    expect(actions.setPreferences.mock.calls).toStrictEqual([
      [{ language: "fr-FR" }],
      [{ isLive: true }],
      [{ images: 2 }],
    ]);
  });

  it("fold away on Escape, back to their button", () => {
    const { voice } = fakeVoice();
    render(<VoiceHarness voice={voice} />);
    const open = settingsButton();
    fireEvent.click(open);

    fireEvent.keyDown(screen.getByRole("combobox", { name: LANGUAGE_NAME }), {
      key: "Escape",
    });

    expect(screen.queryByRole("combobox", { name: LANGUAGE_NAME })).toBeNull();
    expect(document.activeElement).toBe(open);
  });

  it("stay reachable while recording, unlike the saved sessions", () => {
    const { voice } = fakeVoice({ phase: "recording" });
    render(<VoiceHarness voice={voice} />);

    expect(settingsButton()).toBeTruthy();
    expect(screen.queryByRole("button", { name: SESSIONS_NAME })).toBeNull();
  });
});
