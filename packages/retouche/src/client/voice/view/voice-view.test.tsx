import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";

import type { ListedAgent } from "../../../protocol";
import { CONVERSATION_NAME } from "../feedback/feedback-list";
import type { Voice, VoiceProblem } from "../voice";
import { VoiceView } from "../voice-view";
import { SETTINGS_NAME } from "./composer/pickers/composer-tray";
import {
  PAUSE_NAME,
  RECORD_MORE_NAME,
  START_NAME,
  VoiceComposer,
} from "./composer/voice-composer";
import { AGENT_NAME } from "./settings/agent/agent-choice";
import {
  FEEDBACK_GROUP_NAME,
  LANGUAGE_NAME,
  LIVE_NAME,
} from "./settings/voice-options";
import { VoiceHarness } from "./testing/voice-harness";
import { fakeVoice, voicePassage, voiceSession } from "./voice-fixture";
import { PROBLEM_HINTS, RETRY_NAME } from "./voice-problem";

const CLAUDE: ListedAgent = {
  id: "claude",
  hasSettings: false,
  kind: "command",
  name: "Claude Code",
  state: "ready",
};
const CODEX: ListedAgent = {
  id: "codex",
  hasSettings: false,
  kind: "command",
  name: "Codex",
  state: "ready",
};
const MASTRA: ListedAgent = {
  id: "mastracode",
  hasSettings: false,
  kind: "command",
  name: "Mastra Code",
  state: "unchecked",
};

afterEach(cleanup);

const spoken = voiceSession({
  passages: [
    voicePassage("p1", { startMs: 1000, text: "The header feels heavy" }),
    voicePassage("p2", { startMs: 9000, text: "Make the save button blue" }),
  ],
});
const written = voiceSession({
  ...spoken,
  analysis: {
    agent: CLAUDE,
    at: Date.now(),
    error: null,
    passageCount: 2,
    runs: [],
  },
});

function hintOf(problem: VoiceProblem): string {
  return z.string().parse(PROBLEM_HINTS[problem].text);
}

function showPlace(voice: Voice) {
  return render(
    <>
      <VoiceView editor={null} voice={voice} />
      <VoiceComposer voice={voice} />
    </>
  );
}

function blockedStartFor(problem: VoiceProblem): string {
  const { actions, voice } = fakeVoice({ agents: null, problem });
  const { container, unmount } = showPlace(voice);
  const shown = container.textContent;
  fireEvent.click(
    screen.getByRole("button", { description: /\S/, name: START_NAME })
  );
  expect(actions.start).not.toHaveBeenCalled();
  unmount();
  return shown;
}

describe("before recording", () => {
  it("records from the big button", () => {
    const { actions, voice } = fakeVoice();
    showPlace(voice);

    fireEvent.click(screen.getByRole("button", { name: START_NAME }));

    expect(actions.start).toHaveBeenCalledOnce();
  });

  it("offers only the agents installed on this machine", () => {
    const { voice } = fakeVoice({ agents: [] });
    render(<VoiceHarness voice={voice} />);

    fireEvent.click(
      screen.getByRole("button", { name: new RegExp(`^${AGENT_NAME}`, "u") })
    );
    expect(
      within(screen.getByRole("group", { name: AGENT_NAME })).queryAllByRole(
        "button"
      )
    ).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: SETTINGS_NAME }));
    expect(
      screen.queryByRole("group", { name: FEEDBACK_GROUP_NAME })
    ).toBeNull();
  });
});

describe("what keeps a session from starting", () => {
  it("blames only the missing dev route when nothing answers", () => {
    const { voice } = fakeVoice({ agents: null, problem: "route-missing" });
    render(<VoiceView editor={null} voice={voice} />);

    expect(screen.queryByText(new RegExp(CLAUDE.name))).toBeNull();
  });

  it("asks for a restart rather than for the route when the dev server runs another version of Retouche", () => {
    expect(blockedStartFor("route-outdated")).not.toBe(
      blockedStartFor("route-missing")
    );
  });

  it("says at the Start button why a browser without speech recognition cannot start", () => {
    const { actions, voice } = fakeVoice({ problem: "unsupported" });
    showPlace(voice);

    fireEvent.click(
      screen.getByRole("button", { description: /\S/, name: START_NAME })
    );

    expect(actions.start).not.toHaveBeenCalled();
  });
});

describe("when something goes wrong", () => {
  it("starts again from the Start button, which says why the last start failed", () => {
    const { actions, voice } = fakeVoice({ problem: "mic-denied" });
    showPlace(voice);

    fireEvent.click(
      screen.getByRole("button", { description: /\S/, name: START_NAME })
    );

    expect(actions.start).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: RETRY_NAME })).toBeNull();
  });

  it.each(["speech-network", "interrupted"] as const)(
    "records more from the recorder, which says why it stopped (%s)",
    (problem) => {
      const { actions, voice } = fakeVoice({ problem, session: spoken });
      showPlace(voice);

      fireEvent.click(
        screen.getByRole("button", {
          description: hintOf(problem),
          name: RECORD_MORE_NAME,
        })
      );

      expect(actions.resume).toHaveBeenCalledOnce();
      expect(actions.start).not.toHaveBeenCalled();
    }
  );
});

describe("the recorder saying why", () => {
  it.each(["idle", "paused", "recording"] as const)(
    "says why in the recorder alone, never in the session (%s)",
    (phase) => {
      const problem = "speech-silent";
      const { voice } = fakeVoice({ phase, problem, session: spoken });
      const session = render(<VoiceView editor={null} voice={voice} />);
      const recorder = render(<VoiceComposer voice={voice} />);

      expect(session.container.textContent).not.toContain(hintOf(problem));
      expect(recorder.container.textContent).toContain(hintOf(problem));
    }
  );

  it("saves again from the recorder when the dev server could not be reached", () => {
    const { actions, voice } = fakeVoice({
      phase: "recording",
      problem: "save-failed",
      session: spoken,
    });
    showPlace(voice);

    fireEvent.click(
      within(screen.getByRole("group", { name: "Recorder" })).getByRole(
        "button",
        { name: RETRY_NAME }
      )
    );

    expect(actions.retrySync).toHaveBeenCalledOnce();
  });
});

describe("when the agent's run fails", () => {
  it("lets a failed agent run again or hand over to the other agent", () => {
    const { actions, voice } = fakeVoice({
      analysis: { agent: CLAUDE, error: "Timed out", kind: "failed" },
      session: spoken,
    });
    render(<VoiceView editor={null} voice={voice} />);

    fireEvent.click(screen.getByRole("button", { name: RETRY_NAME }));
    fireEvent.click(
      screen.getByRole("button", { name: new RegExp(CODEX.name) })
    );

    expect(actions.analyze).toHaveBeenCalledTimes(2);
    expect(actions.setPreferences).toHaveBeenCalledWith({ agent: "codex" });
    expect(screen.getByText(/Timed out/)).toBeTruthy();
  });
});

describe("when the agent fails", () => {
  it("names the failed agent once", () => {
    const { voice } = fakeVoice({
      analysis: {
        agent: CLAUDE,
        error: "Claude Code is not signed in.",
        kind: "failed",
      },
      session: spoken,
    });
    const { container } = render(<VoiceView editor={null} voice={voice} />);

    expect(container.textContent.split(CLAUDE.name)).toHaveLength(2);
  });
});

describe("with every agent installed", () => {
  it("hands a failed run over to any of the others", () => {
    const { actions, voice } = fakeVoice({
      agents: [CLAUDE, CODEX, MASTRA],
      analysis: { agent: CLAUDE, error: "Timed out", kind: "failed" },
      session: spoken,
    });
    render(<VoiceView editor={null} voice={voice} />);

    fireEvent.click(
      screen.getByRole("button", { name: new RegExp(MASTRA.name) })
    );

    expect(actions.setPreferences).toHaveBeenCalledWith({
      agent: "mastracode",
    });
    expect(actions.analyze).toHaveBeenCalledOnce();
  });

  it("hands a failed run to no agent that is signed out", () => {
    const { voice } = fakeVoice({
      agents: [CLAUDE, { ...CODEX, state: "signed-out" }, MASTRA],
      analysis: { agent: CLAUDE, error: "Timed out", kind: "failed" },
      session: spoken,
    });
    render(<VoiceView editor={null} voice={voice} />);

    expect(
      screen.getByRole("button", { name: new RegExp(MASTRA.name) })
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: new RegExp(CODEX.name) })
    ).toBeNull();
  });
});

describe("the words being said", () => {
  it("streams what is being said as the conversation's last line, under the sentences already kept", () => {
    const { live, voice } = fakeVoice({ phase: "recording", session: spoken });
    showPlace(voice);

    act(() => {
      live({ interim: "and the footer" });
    });

    const conversation = screen.getByRole("list", { name: CONVERSATION_NAME });
    const lines = within(conversation).getAllByRole("listitem");
    expect(lines.at(-1)?.textContent).toContain("and the footer");
    expect(lines.at(-2)?.textContent).toContain("Make the save button blue");
    expect(screen.getAllByText("Make the save button blue")).toHaveLength(1);
  });

  it("keeps listening while a sentence is heard but its words are not in yet", () => {
    const { live, voice } = fakeVoice({ phase: "recording" });
    showPlace(voice);

    const conversation = screen.getByRole("list", { name: CONVERSATION_NAME });
    const recording = within(conversation).getAllByRole("listitem").at(-1);
    const listening = recording?.textContent;
    act(() => {
      live({ interim: "…" });
    });

    expect(recording?.textContent).toBe(listening);
  });
});

describe("while recording", () => {
  it("names the element under the pointer, not its text", () => {
    const { live, voice } = fakeVoice({ phase: "recording" });
    const target = document.createElement("button");
    target.textContent = "Save changes";
    document.body.append(target);
    showPlace(voice);

    act(() => {
      live({ pointed: target });
    });

    const recording = screen.getByRole("region", { name: "Recording" });
    expect(recording.textContent).toContain("<button>");
    expect(recording.textContent).not.toContain("Save changes");
    target.remove();
  });

  it("pauses", () => {
    const { actions, voice } = fakeVoice({ phase: "recording" });
    showPlace(voice);

    fireEvent.click(screen.getByRole("button", { name: PAUSE_NAME }));

    expect(actions.pause).toHaveBeenCalledOnce();
  });
});

describe("changing course while recording", () => {
  it("keeps the settings folded until asked for", () => {
    const { voice } = fakeVoice({ phase: "recording" });
    render(<VoiceHarness voice={voice} />);

    const folded = screen.queryByRole("combobox", { name: LANGUAGE_NAME });
    fireEvent.click(screen.getByRole("button", { name: SETTINGS_NAME }));

    expect(folded).toBeNull();
    expect(screen.getByRole("combobox", { name: LANGUAGE_NAME })).toBeTruthy();
  });
});

describe("the settings while recording", () => {
  it("switches the agent, live mode and the language as you talk", () => {
    const { actions, voice } = fakeVoice({ phase: "recording" });
    render(<VoiceHarness voice={voice} />);

    fireEvent.click(screen.getByRole("button", { name: SETTINGS_NAME }));
    fireEvent.click(
      within(screen.getByRole("group", { name: AGENT_NAME })).getByRole(
        "button",
        { name: new RegExp(`^${CODEX.name}`, "u") }
      )
    );
    const feedback = screen.getByRole("group", { name: FEEDBACK_GROUP_NAME });
    fireEvent.click(within(feedback).getByRole("button", { name: LIVE_NAME }));
    fireEvent.change(screen.getByRole("combobox", { name: LANGUAGE_NAME }), {
      target: { value: "fr-FR" },
    });

    expect(actions.setPreferences.mock.calls).toStrictEqual([
      [{ agent: "codex" }],
      [{ isLive: true }],
      [{ language: "fr-FR" }],
    ]);
  });

  it("offers each agent once, in the choice that applies to what comes next", () => {
    const { voice } = fakeVoice({ phase: "recording", session: written });
    render(<VoiceHarness voice={voice} />);

    fireEvent.click(screen.getByRole("button", { name: SETTINGS_NAME }));
    const offers = [
      ...screen.queryAllByRole("option"),
      ...screen.queryAllByRole("button"),
    ].filter((offer) => offer.textContent.includes(CODEX.name));
    expect(offers).toHaveLength(1);
  });

  it("leaves re-running to after the recording", () => {
    const { voice } = fakeVoice({ phase: "recording", session: written });
    render(<VoiceView editor={null} voice={voice} />);

    expect(
      screen.queryByRole("button", {
        expanded: false,
        name: new RegExp(CLAUDE.name),
      })
    ).toBeNull();
  });
});
