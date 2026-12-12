import "../../../../../instrument";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  type AgentChoices,
  type CatalogAgent,
  ENDPOINTS,
  type ListedAgent,
  voiceAnalysisRequestSchema,
} from "../../../../../protocol";
import type {
  AgentSetting,
  AgentSettings,
} from "../../../../../voice/analysis-wire";
import type {
  DevRouteState,
  RefreshRoute,
} from "../../../../route/use-dev-route";
import { captureClipboard } from "../../../../testing/layer-page";
import {
  openOptions,
  pickedLabel,
  pickOption,
} from "../../../../testing/select-field";
import { listening } from "../../../session/testing/voice-browser";
import {
  readyRoute,
  setUpVoicePage,
  wait,
} from "../../../session/testing/voice-page";
import { useVoice } from "../../../use-voice";
import { START_NAME, STOP_NAME } from "../../composer/voice-composer";
import { VoiceHarness } from "../../testing/voice-harness";
import { SCREENSHOTS_NAME } from "../writing-options";
import {
  CATALOG_NAME,
  CATALOG_SEARCH_NAME,
  COPY_INSTALL_NAME,
} from "./agent-catalog";
import { AGENT_NAME, AGENT_SELECT_NAME } from "./agent-choice";

const route = setUpVoicePage();

function listed(id: string, name: string, hasSettings: boolean): ListedAgent {
  return { hasSettings, id, kind: "command", name, state: "ready" };
}

const CLAUDE = listed("claude", "Claude Code", true);
const CODEX = listed("codex", "Codex", true);
const PLAIN_CLAUDE = listed("claude", "Claude Code", false);

const CLAUDE_MODEL: AgentSetting = {
  category: "model",
  id: "model",
  name: "Model",
  options: [
    { description: null, name: "Sonnet", value: "sonnet" },
    { description: "Slower, sharper", name: "Opus", value: "opus" },
  ],
  value: "sonnet",
};

const CLAUDE_SETTINGS: AgentSettings = {
  kind: "ready",
  settings: [
    CLAUDE_MODEL,
    {
      category: "thought_level",
      id: "effort",
      name: "Effort",
      options: [
        { description: null, name: "Low", value: "low" },
        { description: null, name: "High", value: "high" },
      ],
      value: "low",
    },
  ],
};

const OPUS_SETTINGS: AgentSettings = {
  kind: "ready",
  settings: [
    { ...CLAUDE_MODEL, value: "opus" },
    {
      category: "thought_level",
      id: "effort",
      name: "Effort",
      options: ["Low", "High", "Max"].map((name) => ({
        description: null,
        name,
        value: name.toLowerCase(),
      })),
      value: "low",
    },
  ],
};

const CODEX_SETTINGS: AgentSettings = {
  kind: "ready",
  settings: [
    {
      category: "speed",
      id: "speed",
      name: "Speed",
      options: [
        { description: null, name: "Standard", value: "standard" },
        { description: null, name: "Fast", value: "fast" },
      ],
      value: "standard",
    },
  ],
};

beforeEach(() => {
  route.server().agentSettings.set("claude", CLAUDE_SETTINGS);
  route.server().agentSettings.set("codex", CODEX_SETTINGS);
});

function catalogAgent(
  id: string,
  overrides: Partial<CatalogAgent> = {}
): CatalogAgent {
  return {
    description: `${id} writes code`,
    id,
    install: `npm install -g ${id}`,
    name: `${id} agent`,
    url: null,
    ...overrides,
  };
}

const GEMINI = catalogAgent("gemini");
const BINARY_ONLY = catalogAgent("goose", {
  install: null,
  url: "https://example.com/goose",
});

function VoicePlace({ state }: { state: DevRouteState }) {
  const voice = useVoice({
    components: [],
    isOffered: true,
    isShown: true,
    refreshRoute: vi.fn<RefreshRoute>(),
    route: state,
  });
  return <VoiceHarness voice={voice} />;
}

async function showPlace(
  agents: ListedAgent[],
  catalog: CatalogAgent[] = []
): Promise<void> {
  render(<VoicePlace state={readyRoute(agents, [], catalog)} />);
  await wait(50);
  fireEvent.click(
    screen.getByRole("button", { name: new RegExp(`^${AGENT_NAME}`, "u") })
  );
  await wait(50);
}

async function recordAndStop(sentence: string): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: START_NAME }));
  await wait(50);
  listening().conclude(sentence);
  await wait(1500);
  fireEvent.click(screen.getByRole("button", { name: STOP_NAME }));
  await wait(3000);
}

function sentSettings(): AgentChoices[] {
  return route
    .server()
    .calls.filter(
      ({ method, path }) =>
        method === "POST" && path === ENDPOINTS.voiceAnalysis
    )
    .map(({ body }) => voiceAnalysisRequestSchema.parse(body).settings);
}

// The effort sits under the model list, in the same popup.
function effortSlider(): HTMLInputElement {
  openOptions("Model");
  return screen.getByRole<HTMLInputElement>("slider", { name: "Effort" });
}

function pickEffort(levels: string[], level: string): void {
  fireEvent.change(effortSlider(), {
    target: { value: String(levels.indexOf(level)) },
  });
}

describe("an agent that offers settings", () => {
  it("shows the agent's own choices under Written by", async () => {
    await showPlace([CLAUDE, CODEX]);

    expect(pickedLabel("Model")).toBe("SonnetLow");
    const list = openOptions("Model");
    expect(within(list).getByRole("option", { name: "Sonnet" })).toBeTruthy();
    expect(
      within(list).getByRole("option", {
        description: "Slower, sharper",
        name: "Opus",
      })
    ).toBeTruthy();
    expect(
      screen
        .getByRole("slider", { name: "Effort" })
        .getAttribute("aria-valuetext")
    ).toBe("Low");
  });

  it("shows another agent's choices once it is picked", async () => {
    await showPlace([CLAUDE, CODEX]);
    await pickOption(AGENT_SELECT_NAME, "Codex");
    await wait(50);

    expect(screen.queryByRole("combobox", { name: "Model" })).toBeNull();
    expect(screen.getByRole("combobox", { name: "Speed" })).toBeTruthy();
  });

  it("keeps a choice across visits", async () => {
    await showPlace([CLAUDE, CODEX]);
    await pickOption("Model", "Opus");
    cleanup();
    await showPlace([CLAUDE, CODEX]);

    expect(pickedLabel("Model")).toBe("OpusLow");
  });
});

describe("picking another model", () => {
  it("offers the efforts of the model picked", async () => {
    route.server().agentSettings.set("claude/opus", OPUS_SETTINGS);
    await showPlace([CLAUDE, CODEX]);
    await pickOption("Model", "Opus");
    await wait(50);

    const effort = effortSlider();
    expect(effort.disabled).toBeFalsy();
    expect(effort.max).toBe("2");
  });

  it("keeps the model choosable when a model's settings can't be read", async () => {
    route.server().agentSettings.set("claude/opus", {
      error: "Claude Code didn't list its models.",
      kind: "failed",
    });
    await showPlace([CLAUDE, CODEX]);
    await pickOption("Model", "Opus");
    await wait(50);

    expect(
      screen.getByText("Claude Code didn't list its models.")
    ).toBeTruthy();
    expect(
      screen.getByRole<HTMLButtonElement>("combobox", { name: "Model" })
        .disabled
    ).toBeFalsy();
    expect(effortSlider().disabled).toBeTruthy();
  });
});

describe("choices stored by an earlier version", () => {
  it("still reads choices stored before agents had settings", async () => {
    localStorage.setItem(
      "retouche-voice-preferences",
      JSON.stringify({ agent: "codex", isLive: true, language: "en-US" })
    );
    await showPlace([CLAUDE, CODEX]);

    expect(pickedLabel(AGENT_SELECT_NAME)).toBe("Codex");
  });
});

describe("running with the chosen settings", () => {
  it("sends the chosen values with the run", async () => {
    await showPlace([CLAUDE, CODEX]);
    await pickOption("Model", "Opus");
    await recordAndStop("the title is too small");

    expect(sentSettings().at(-1)).toStrictEqual({ model: "opus" });
  });

  it("sends an effort only the picked model offers", async () => {
    route.server().agentSettings.set("claude/opus", OPUS_SETTINGS);
    await showPlace([CLAUDE, CODEX]);
    await pickOption("Model", "Opus");
    await wait(50);
    pickEffort(["Low", "High", "Max"], "Max");
    await recordAndStop("the title is too small");

    expect(sentSettings().at(-1)).toStrictEqual({
      model: "opus",
      thought_level: "max",
    });
  });

  it("keeps each agent's own values when switching back", async () => {
    await showPlace([CLAUDE, CODEX]);
    await pickOption(AGENT_SELECT_NAME, "Codex");
    await wait(50);
    await pickOption("Speed", "Fast");
    await pickOption(AGENT_SELECT_NAME, "Claude Code");
    await wait(50);
    pickEffort(["Low", "High"], "High");
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
    await wait(50);
    await pickOption(AGENT_SELECT_NAME, "Codex");
    await wait(50);
    await recordAndStop("the title is too small");

    expect(sentSettings().at(-1)).toStrictEqual({ speed: "fast" });
  });
});

describe("an agent that can't list its settings", () => {
  it("says why when the agent is signed out", async () => {
    route.server().agentSettings.set("codex", {
      kind: "signed-out",
      message: "Codex needs you to sign in.",
    });
    await showPlace([CLAUDE, CODEX]);
    await pickOption(AGENT_SELECT_NAME, "Codex");
    await wait(50);

    expect(screen.getByText("Codex needs you to sign in.")).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: "Speed" })).toBeNull();
  });

  it("says why when the agent couldn't be asked", async () => {
    await showPlace([CLAUDE, CODEX]);
    route.server().agentSettings.set("codex", {
      error: "Codex didn't start.",
      kind: "failed",
    });
    await pickOption(AGENT_SELECT_NAME, "Codex");
    await wait(50);

    expect(screen.getByText("Codex didn't start.")).toBeTruthy();
  });

  it("says why when the dev server doesn't answer", async () => {
    await showPlace([CLAUDE, CODEX]);
    route.server().goDown();
    await pickOption(AGENT_SELECT_NAME, "Codex");
    await wait(50);

    expect(screen.getByText("Down.")).toBeTruthy();
    expect(pickedLabel(AGENT_SELECT_NAME)).toBe("Codex");
  });

  it("adds nothing when the agent has no choices", async () => {
    route.server().agentSettings.set("codex", { kind: "ready", settings: [] });
    await showPlace([CODEX]);

    expect(screen.getAllByRole("combobox")).toStrictEqual([
      screen.getByRole("combobox", { name: AGENT_SELECT_NAME }),
    ]);
    expect(
      screen.getByRole("textbox", { name: SCREENSHOTS_NAME })
    ).toBeTruthy();
  });
});

describe("agents that are not installed", () => {
  it("lists them with how to install each", async () => {
    await showPlace([PLAIN_CLAUDE], [GEMINI, BINARY_ONLY]);
    fireEvent.click(screen.getByRole("button", { name: CATALOG_NAME }));
    await wait(0);

    const list = screen.getByRole("list", { name: CATALOG_NAME });
    const [gemini, goose] = within(list).getAllByRole("listitem");
    expect(gemini?.textContent).toContain(GEMINI.name);
    expect(gemini?.textContent).toContain(GEMINI.description);
    expect(gemini?.textContent).toContain(GEMINI.install);
    expect(
      within(goose ?? list)
        .getByRole("link")
        .getAttribute("href")
    ).toBe(BINARY_ONLY.url);
  });

  it("copies an install command", async () => {
    const writeText = captureClipboard();
    await showPlace([PLAIN_CLAUDE], [GEMINI]);
    fireEvent.click(screen.getByRole("button", { name: CATALOG_NAME }));
    fireEvent.click(
      screen.getByRole("button", { name: new RegExp(COPY_INSTALL_NAME, "u") })
    );
    await wait(50);

    expect(writeText).toHaveBeenCalledWith(GEMINI.install);
  });
});

describe("finding an agent to install", () => {
  it("points to them when no agent is installed", async () => {
    await showPlace([], [GEMINI]);
    fireEvent.click(screen.getByRole("button", { name: CATALOG_NAME }));
    await wait(0);

    expect(
      within(screen.getByRole("list", { name: CATALOG_NAME })).getAllByRole(
        "listitem"
      )
    ).toHaveLength(1);
  });

  it("keeps the agents whose name or description has every word typed", async () => {
    await showPlace([PLAIN_CLAUDE], [GEMINI, BINARY_ONLY]);
    fireEvent.click(screen.getByRole("button", { name: CATALOG_NAME }));
    await wait(0);
    const search = screen.getByRole("searchbox", { name: CATALOG_SEARCH_NAME });

    fireEvent.change(search, { target: { value: " GOOSE  code " } });
    const list = screen.getByRole("list", { name: CATALOG_NAME });
    expect(
      within(list)
        .getAllByRole("listitem")
        .map(({ firstChild }) => firstChild?.textContent)
    ).toStrictEqual([BINARY_ONLY.name]);

    fireEvent.change(search, { target: { value: "goose rust" } });
    expect(screen.getByText("No agent matches “goose rust”.")).toBeTruthy();
  });
});
