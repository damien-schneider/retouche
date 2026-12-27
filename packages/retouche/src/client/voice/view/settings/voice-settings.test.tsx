import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import {
  BUILT_IN_AGENTS,
  type ListedAgent,
  VOICE_MAX_IMAGES,
} from "../../../../protocol";
import { openOptions, pickOption } from "../../../testing/select-field";
import { COPY_ALL_NAME } from "../../feedback/copy/copy-button";
import {
  fakeVoice,
  voicePassage,
  voiceSession,
} from "../../testing/voice-fixture";
import type { VoicePreferences } from "../../voice";
import { VoiceHarness } from "../testing/voice-harness";
import { AGENT_NAME, AGENT_SELECT_NAME } from "./agent/agent-choice";
import { SCREENSHOTS_NAME } from "./writing-options";

afterEach(cleanup);

const MANY_AGENTS: ListedAgent[] = [
  {
    id: "claude",
    hasSettings: false,
    kind: "command",
    name: "Claude Code",
    state: "ready",
  },
  {
    id: "codex",
    hasSettings: false,
    kind: "command",
    name: "Codex",
    state: "ready",
  },
  {
    id: "mastracode",
    hasSettings: false,
    kind: "command",
    name: "Mastra Code",
    state: "unchecked",
  },
  {
    id: "gemini",
    hasSettings: false,
    kind: "command",
    name: "Gemini CLI through the Agent Client Protocol",
    state: "unchecked",
  },
  {
    id: "openrouter",
    hasSettings: false,
    kind: "endpoint",
    name: "OpenRouter · anthropic/claude-sonnet-4.5",
    state: "unchecked",
  },
  {
    id: "ollama",
    hasSettings: false,
    kind: "endpoint",
    name: "Ollama on this machine · qwen3-coder:30b",
    state: "unchecked",
  },
];

const EVERY_STATE: ListedAgent[] = [
  {
    id: "claude",
    hasSettings: false,
    kind: "command",
    name: "Claude Code",
    state: "ready",
  },
  {
    id: "codex",
    hasSettings: false,
    kind: "command",
    name: "Codex",
    state: "signed-out",
  },
  {
    id: "mastracode",
    hasSettings: false,
    kind: "command",
    name: "Mastra Code",
    state: "unchecked",
  },
];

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

function namesEachBuiltInAgentOnce(): void {
  for (const { name } of BUILT_IN_AGENTS) {
    expect(screen.getAllByText(new RegExp(name))).toHaveLength(1);
  }
}

function openWriter(): HTMLElement {
  const picker = screen.getByRole("button", {
    name: new RegExp(`^${AGENT_NAME}`, "u"),
  });
  fireEvent.click(picker);
  return (
    document.querySelector<HTMLElement>(
      `#${picker.getAttribute("aria-controls") ?? ""}`
    ) ?? picker
  );
}

function isHinted(list: HTMLElement, name: string): boolean {
  return (
    within(list).queryByRole("option", { description: /./u, name }) !== null
  );
}

describe("the agent that writes feedback", () => {
  it("lists every configured agent, whatever its name", () => {
    const { voice } = fakeVoice({ agents: MANY_AGENTS });
    render(<VoiceHarness voice={voice} />);
    openWriter();

    const list = openOptions(AGENT_SELECT_NAME);
    expect(within(list).getAllByRole("option")).toStrictEqual(
      MANY_AGENTS.map(({ name }) => within(list).getByRole("option", { name }))
    );
  });

  it("saves the agent picked far down the list", async () => {
    const { actions, voice } = fakeVoice({ agents: MANY_AGENTS });
    render(<VoiceHarness voice={voice} />);

    openWriter();
    await pickOption(
      AGENT_SELECT_NAME,
      "Ollama on this machine · qwen3-coder:30b"
    );

    expect(actions.setPreferences).toHaveBeenCalledWith({ agent: "ollama" });
  });

  it("says once how agents on this computer run, and where an API agent sends what you say", () => {
    const { voice } = fakeVoice({ agents: MANY_AGENTS });
    render(<VoiceHarness voice={voice} />);
    openWriter();
    const select = screen.getByRole("combobox", { name: AGENT_SELECT_NAME });
    const tipId = select.getAttribute("aria-describedby") ?? "";

    const tip = screen
      .getAllByRole("tooltip", { hidden: true })
      .find(({ id }) => id === tipId);
    expect(tip?.textContent).toMatch(/read-only/u);
    const list = openOptions(AGENT_SELECT_NAME);
    expect(isHinted(list, "Claude Code")).toBeFalsy();
    expect(
      isHinted(list, "Ollama on this machine · qwen3-coder:30b")
    ).toBeTruthy();
  });
});

describe("the screenshots each analysis run attaches", () => {
  it("offers none up to the most a run can attach, starting from the saved count", () => {
    const { actions, voice } = fakeVoice({
      preferences: chosen({ images: 3 }),
    });
    render(<VoiceHarness voice={voice} />);
    openWriter();

    const count = screen.getByRole("textbox", { name: SCREENSHOTS_NAME });
    expect(count).toHaveProperty("value", "3");
    fireEvent.keyDown(count, { key: "Home" });
    fireEvent.keyDown(count, { key: "End" });
    expect(actions.setPreferences.mock.calls).toStrictEqual([
      [{ images: 0 }],
      [{ images: VOICE_MAX_IMAGES }],
    ]);
  });

  it("saves the count picked, none included", () => {
    const { actions, voice } = fakeVoice();
    render(<VoiceHarness voice={voice} />);
    openWriter();

    const count = screen.getByRole("textbox", { name: SCREENSHOTS_NAME });
    fireEvent.change(count, { target: { value: "0" } });
    fireEvent.change(count, { target: { value: "5" } });

    expect(actions.setPreferences.mock.calls).toStrictEqual([
      [{ images: 0 }],
      [{ images: 5 }],
    ]);
  });

  it("is not offered without an agent to send screenshots to", () => {
    const { voice } = fakeVoice({ agents: [] });
    render(<VoiceHarness voice={voice} />);
    openWriter();

    expect(
      screen.queryByRole("textbox", { name: SCREENSHOTS_NAME })
    ).toBeNull();
  });
});

describe("whether an agent can write feedback", () => {
  it("flags only the agents that are signed out", () => {
    const { voice } = fakeVoice({ agents: EVERY_STATE });
    render(<VoiceHarness voice={voice} />);
    openWriter();

    const list = openOptions(AGENT_SELECT_NAME);
    expect(isHinted(list, "Codex")).toBeTruthy();
    expect(isHinted(list, "Mastra Code")).toBeFalsy();
  });

  it("names the command that signs the chosen agent in when it is signed out", () => {
    const { voice } = fakeVoice({
      agents: EVERY_STATE,
      preferences: chosen({ agent: "codex" }),
    });
    render(<VoiceHarness voice={voice} />);
    const tray = openWriter();

    expect(within(tray).getByText("codex")).toBeTruthy();
  });
});

describe("with no agent to write feedback", () => {
  it("says where an agent would come from", () => {
    const { voice } = fakeVoice({ agents: [] });
    render(<VoiceHarness voice={voice} />);
    openWriter();

    expect(screen.getByRole("group", { name: AGENT_SELECT_NAME })).toBeTruthy();
    namesEachBuiltInAgentOnce();
  });

  it("hands what was said to any agent after the recording, saying how to have it written here behind the writer", () => {
    const session = voiceSession({
      passages: [voicePassage("p1", { text: "The header feels heavy" })],
    });
    const { voice } = fakeVoice({ agents: [], session });
    render(<VoiceHarness voice={voice} />);

    expect(screen.getByRole("button", { name: COPY_ALL_NAME })).toBeTruthy();
    expect(screen.queryByText(new RegExp(BUILT_IN_AGENTS[0].name))).toBeNull();

    openWriter();

    namesEachBuiltInAgentOnce();
  });
});
