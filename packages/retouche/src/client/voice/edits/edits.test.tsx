import "../../../instrument";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  ENDPOINTS,
  type ListedAgent,
  RETOUCHE_VERSION,
  STATUS_MARKER,
  type VoiceSession,
} from "../../../protocol";
import type { ApplyEnding, ApplyLine } from "../../../voice/apply/apply-wire";
import type { DevRouteState, RefreshRoute } from "../../route/use-dev-route";
import { storeSession } from "../session/sync/voice-storage";
import { setUpVoicePage, wait } from "../session/testing/voice-page";
import {
  voiceFeedback,
  voicePassage,
  voiceSession,
} from "../testing/voice-fixture";
import { useVoice } from "../use-voice";
import { AGENT_NAME } from "../view/settings/agent/agent-choice";
import { VoiceHarness } from "../view/testing/voice-harness";
import { START_EDITING_NAME } from "./edit-section";
import { STOP_EDITING_NAME } from "./edit-turn";

const route = setUpVoicePage();

const CLAUDE: ListedAgent = {
  adapter: "claude-acp",
  hasSettings: false,
  id: "claude",
  kind: "command",
  name: "Claude Code",
  state: "ready",
};

const MASTRA: ListedAgent = {
  hasSettings: false,
  id: "mastracode",
  kind: "acp",
  name: "Mastra Code",
  state: "ready",
};

const ADAPTER_INSTALL = "npm install -g @agentclientprotocol/claude-agent-acp";

const EDITABLE: DevRouteState = {
  kind: "ready",
  status: {
    agents: [CLAUDE, MASTRA],
    catalog: [
      {
        description: "Claude Code over ACP.",
        id: "claude-acp",
        install: ADAPTER_INSTALL,
        name: "Claude Agent",
        url: null,
      },
    ],
    editor: "vscode",
    follow: { command: "node retouche", project: "app" },
    isListing: false,
    marker: STATUS_MARKER,
    transcribers: [],
    version: RETOUCHE_VERSION,
  },
};

const REVIEWED = voiceSession({
  feedback: [voiceFeedback("f1", { title: "Make Save primary" })],
  id: "session-7",
  passages: [voicePassage("p1")],
});

const ASKED: ApplyLine = {
  id: "ask-1",
  kind: "approval",
  options: [
    { id: "allow", kind: "allow_once", name: "Allow" },
    { id: "reject", kind: "reject_once", name: "Reject" },
  ],
  title: "Edit src/save.tsx",
};

const ENDINGS: [ApplyEnding["end"], string][] = [
  ["failed", "Mastra Code left: exit code 1."],
  ["rested", "No voice session for 30 minutes."],
];

function EditPlace() {
  const voice = useVoice({
    components: [],
    isOffered: true,
    isShown: true,
    refreshRoute: vi.fn<RefreshRoute>(),
    route: EDITABLE,
  });
  return <VoiceHarness voice={voice} />;
}

async function showEditTray(session: VoiceSession = REVIEWED): Promise<void> {
  route.server().apply.isEnabled = true;
  route.server().sessions.set(session.id, session);
  storeSession({
    beatAt: Date.now(),
    elapsedMs: 0,
    id: session.id,
    isRecording: false,
  });
  render(<EditPlace />);
  await wait(50);
  fireEvent.click(
    screen.getByRole("button", { name: new RegExp(`^${AGENT_NAME}`, "u") })
  );
}

async function startEditing(): Promise<void> {
  await showEditTray();
  fireEvent.click(screen.getByRole("button", { name: START_EDITING_NAME }));
  await wait(100);
}

async function harnessWrites(...lines: ApplyLine[]): Promise<void> {
  for (const line of lines) {
    route.server().apply.write(line);
  }
  await wait(50);
}

function applyAsks(): unknown[] {
  return route
    .server()
    .calls.filter(
      ({ method, path }) => method === "POST" && path === ENDPOINTS.voiceApply
    )
    .map(({ body }) => body);
}

function savedCard(): HTMLElement {
  const card = screen
    .getByRole("heading", { name: "Make Save primary" })
    .closest("article");
  if (!card) {
    throw new Error("The Save card is gone");
  }
  return card;
}

describe("running the edit agent from the page", () => {
  it("keeps only the prompt while edit mode is off", async () => {
    route.server().apply.isEnabled = false;
    render(<EditPlace />);
    await wait(50);
    fireEvent.click(
      screen.getByRole("button", { name: new RegExp(`^${AGENT_NAME}`, "u") })
    );

    expect(
      screen.queryByRole("button", { name: START_EDITING_NAME })
    ).toBeNull();
  });

  it("starts the first agent that can edit, then stops it without a word", async () => {
    await startEditing();

    expect(applyAsks()).toStrictEqual([
      {
        agent: "mastracode",
        kind: "start",
        session: REVIEWED.id,
        settings: {},
      },
    ]);
    expect(screen.getByText("Mastra Code ready to edit")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: STOP_EDITING_NAME }));
    await wait(100);

    expect(applyAsks().at(-1)).toStrictEqual({ kind: "stop" });
    expect(
      screen.getByRole("button", { name: START_EDITING_NAME })
    ).toBeTruthy();
    expect(screen.queryByText("Stopped.")).toBeNull();
  });
});

describe("sharing the edit agent with another tab", () => {
  it("can stop the run that comes after a stopped one", async () => {
    await startEditing();
    fireEvent.click(screen.getByRole("button", { name: STOP_EDITING_NAME }));
    await wait(100);
    const at = Date.now();
    const { apply } = route.server();
    apply.run = { agent: "Mastra Code", startedAt: at };
    apply.lines = [{ agent: "Mastra Code", at, kind: "started" }];
    await wait(3100);

    const stop = screen.getByRole("button", { name: STOP_EDITING_NAME });
    expect(stop.getAttribute("aria-busy")).toBe("false");
    fireEvent.click(stop);
    await wait(100);
    expect(apply.run).toBeNull();
  });

  it("shows a run another tab started", async () => {
    const at = Date.now();
    const { apply } = route.server();
    apply.run = { agent: "Mastra Code", startedAt: at };
    apply.lines = [{ agent: "Mastra Code", at, kind: "started" }];
    await showEditTray();

    expect(screen.getByText("Mastra Code ready to edit")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: START_EDITING_NAME })
    ).toBeNull();
  });
});

describe("telling why the agent can't edit", () => {
  it("says what the route refused", async () => {
    route.server().apply.refusal = "Edit mode did not start within 10 seconds.";
    await startEditing();

    expect(
      screen.getByText("Edit mode did not start within 10 seconds.")
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: START_EDITING_NAME })
    ).toBeTruthy();
  });

  it("points to the adapter an agent needs before it can edit", async () => {
    localStorage.setItem(
      "retouche-edit-preferences",
      JSON.stringify({ agent: "claude", settings: {} })
    );
    await showEditTray();

    expect(screen.getByText(ADAPTER_INSTALL)).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: START_EDITING_NAME })
    ).toBeNull();
  });
});

describe("showing the agent's edit on its card", () => {
  it("shows the tools and the question on the card, then sends the picked option", async () => {
    await startEditing();
    await harnessWrites(
      { card: "f1", event: "new", kind: "turn" },
      {
        kind: "step",
        step: {
          act: "read",
          id: "t1",
          kind: "tool",
          state: "done",
          title: "src/save.tsx",
        },
      },
      ASKED
    );
    const card = within(savedCard());

    expect(card.getByText("Waiting for your OK")).toBeTruthy();
    expect(card.getByText("src/save.tsx")).toBeTruthy();
    expect(card.getByText("Mastra Code asks: Edit src/save.tsx")).toBeTruthy();

    fireEvent.click(card.getByRole("button", { name: "Allow" }));
    await wait(100);

    expect(applyAsks().at(-1)).toStrictEqual({
      id: "ask-1",
      kind: "answer",
      optionId: "allow",
    });
    expect(card.queryByRole("button", { name: "Allow" })).toBeNull();
    expect(card.getByText("Mastra Code applying it")).toBeTruthy();
  });

  it("shows work on what was said, before a card holds it, below the cards", async () => {
    await startEditing();
    await harnessWrites({ card: null, event: "said", kind: "turn" });

    const status = screen.getByText("Mastra Code applying it");

    expect(status.closest("article")).toBeNull();
    expect(status.closest("li")).toBeTruthy();
  });
});

describe("saying how edit mode ended", () => {
  it.each(ENDINGS)("explains a %s run", async (end, reason) => {
    await startEditing();
    await harnessWrites({ at: Date.now(), end, kind: "exited", reason });

    expect(screen.getByText(reason, { exact: false })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: START_EDITING_NAME })
    ).toBeTruthy();
  });
});
