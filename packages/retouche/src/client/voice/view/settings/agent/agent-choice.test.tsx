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
  type CatalogAgent,
  ENDPOINTS,
  type ListedAgent,
  voiceAnalysisRequestSchema,
} from "../../../../../protocol";
import type { AgentSettings } from "../../../../../voice/analysis-wire";
import type {
  DevRouteState,
  RefreshRoute,
} from "../../../../route/use-dev-route";
import { captureClipboard } from "../../../../testing/layer-page";
import { listening } from "../../../session/testing/voice-browser";
import {
  readyRoute,
  setUpVoicePage,
  wait,
} from "../../../session/testing/voice-page";
import { useVoice } from "../../../use-voice";
import { RERUN_WITH_NAME } from "../../analysis-line";
import { START_NAME, STOP_NAME } from "../../composer/voice-composer";
import { VoiceHarness } from "../../testing/voice-harness";
import { CATALOG_NAME, COPY_INSTALL_NAME } from "./agent-catalog";
import { AGENT_NAME } from "./agent-choice";

const route = setUpVoicePage();

function listed(id: string, name: string, hasSettings: boolean): ListedAgent {
  return { hasSettings, id, kind: "command", name, state: "ready" };
}

const CLAUDE = listed("claude", "Claude Code", true);
const CODEX = listed("codex", "Codex", true);
const PLAIN_CLAUDE = listed("claude", "Claude Code", false);

const CLAUDE_SETTINGS: AgentSettings = {
  kind: "ready",
  settings: [
    {
      category: "model",
      id: "model",
      name: "Model",
      options: [
        { description: null, name: "Sonnet", value: "sonnet" },
        { description: "Slower, sharper", name: "Opus", value: "opus" },
      ],
      value: "sonnet",
    },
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
    adapterFor: null,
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
const CLAUDE_ADAPTER = catalogAgent("claude-acp", {
  adapterFor: "claude",
  install: "npm install -g @agentclientprotocol/claude-agent-acp",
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

function pickAgent(name: string): void {
  fireEvent.click(
    within(screen.getByRole("group", { name: AGENT_NAME })).getByRole(
      "button",
      { name: new RegExp(`^${name}`, "u") }
    )
  );
}

function choose(name: string, value: string): void {
  fireEvent.change(screen.getByRole("combobox", { name }), {
    target: { value },
  });
}

async function recordAndStop(sentence: string): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: START_NAME }));
  await wait(50);
  listening().conclude(sentence);
  await wait(1500);
  fireEvent.click(screen.getByRole("button", { name: STOP_NAME }));
  await wait(3000);
}

function sentSettings(): Record<string, string>[] {
  return route
    .server()
    .calls.filter(
      ({ method, path }) =>
        method === "POST" && path === ENDPOINTS.voiceAnalysis
    )
    .map(({ body }) => voiceAnalysisRequestSchema.parse(body).settings);
}

async function rerunWith(name: string): Promise<void> {
  fireEvent.click(
    screen.getByRole("button", {
      expanded: false,
      name: /^(?:Claude Code|Codex)/u,
    })
  );
  await wait(50);
  const group = screen.getByRole("group", { name: RERUN_WITH_NAME });
  fireEvent.click(within(group).getByRole("button", { name }));
  await wait(3000);
}

describe("an agent that offers settings", () => {
  it("shows the agent's own choices under Written by", async () => {
    await showPlace([CLAUDE, CODEX]);

    const model = screen.getByRole<HTMLSelectElement>("combobox", {
      name: "Model",
    });
    expect(model.value).toBe("sonnet");
    expect(
      within(model)
        .getAllByRole("option")
        .map(({ textContent }) => textContent)
    ).toStrictEqual(["Sonnet", "Opus"]);
    expect(screen.getByRole("combobox", { name: "Effort" })).toBeTruthy();
  });

  it("shows another agent's choices once it is picked", async () => {
    await showPlace([CLAUDE, CODEX]);
    pickAgent("Codex");
    await wait(50);

    expect(screen.queryByRole("combobox", { name: "Model" })).toBeNull();
    expect(screen.getByRole("combobox", { name: "Speed" })).toBeTruthy();
  });

  it("keeps a choice across visits", async () => {
    await showPlace([CLAUDE, CODEX]);
    choose("Model", "opus");
    cleanup();
    await showPlace([CLAUDE, CODEX]);

    expect(
      screen.getByRole<HTMLSelectElement>("combobox", { name: "Model" }).value
    ).toBe("opus");
  });

  it("still reads choices stored before agents had settings", async () => {
    localStorage.setItem(
      "retouche-voice-preferences",
      JSON.stringify({ agent: "codex", isLive: true, language: "en-US" })
    );
    await showPlace([CLAUDE, CODEX]);

    expect(
      within(screen.getByRole("group", { name: AGENT_NAME })).getByRole(
        "button",
        { pressed: true }
      ).textContent
    ).toMatch(/^Codex/u);
  });
});

describe("running with the chosen settings", () => {
  it("sends the chosen values with the run", async () => {
    await showPlace([CLAUDE, CODEX]);
    choose("Model", "opus");
    await recordAndStop("the title is too small");

    expect(sentSettings().at(-1)).toStrictEqual({ model: "opus" });
  });

  it("sends each agent's own values with a re-run", async () => {
    await showPlace([CLAUDE, CODEX]);
    pickAgent("Codex");
    await wait(50);
    choose("Speed", "fast");
    pickAgent("Claude Code");
    await wait(50);
    choose("Effort", "high");
    await recordAndStop("the title is too small");
    await rerunWith("Codex");

    const sent = sentSettings();
    expect(sent.at(0)).toStrictEqual({ effort: "high" });
    expect(sent.at(-1)).toStrictEqual({ speed: "fast" });
  });
});

describe("an agent that can't list its settings", () => {
  it("says why when the agent is signed out", async () => {
    route.server().agentSettings.set("codex", {
      kind: "signed-out",
      message: "Codex needs you to sign in.",
    });
    await showPlace([CLAUDE, CODEX]);
    pickAgent("Codex");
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
    pickAgent("Codex");
    await wait(50);

    expect(screen.getByText("Codex didn't start.")).toBeTruthy();
  });

  it("says why when the dev server doesn't answer", async () => {
    await showPlace([CLAUDE, CODEX]);
    route.server().goDown();
    pickAgent("Codex");
    await wait(50);

    expect(screen.getByText("Down.")).toBeTruthy();
    expect(screen.getByRole("group", { name: AGENT_NAME })).toBeTruthy();
  });

  it("adds nothing when the agent has no choices", async () => {
    route.server().agentSettings.set("codex", { kind: "ready", settings: [] });
    await showPlace([CODEX]);

    expect(screen.getByRole("group", { name: AGENT_NAME })).toBeTruthy();
    expect(screen.queryAllByRole("combobox")).toHaveLength(0);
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

  it("offers the adapter that adds model choice to a built-in agent, once", async () => {
    await showPlace([PLAIN_CLAUDE], [CLAUDE_ADAPTER, GEMINI]);
    fireEvent.click(screen.getByRole("button", { name: CATALOG_NAME }));
    await wait(0);

    expect(screen.getAllByText(CLAUDE_ADAPTER.install ?? "")).toHaveLength(1);
    expect(
      within(screen.getByRole("list", { name: CATALOG_NAME })).getAllByRole(
        "listitem"
      )
    ).toHaveLength(1);
  });

  it("drops the adapter hint once the agent has settings", async () => {
    await showPlace([CLAUDE], [CLAUDE_ADAPTER]);

    expect(screen.queryByText(CLAUDE_ADAPTER.install ?? "")).toBeNull();
  });
});
