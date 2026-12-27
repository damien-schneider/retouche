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

import type { ListedAgent } from "../../../../protocol";
import { openOptions, pickOption } from "../../../testing/select-field";
import {
  fakeVoice,
  voiceFeedback,
  voicePassage,
  voiceSession,
} from "../../testing/voice-fixture";
import type { Voice, VoiceProblem } from "../../voice";
import { DevComposer } from "../composer/dev-composer";
import {
  PAUSE_NAME,
  RECORD_MORE_NAME,
  START_NAME,
} from "../composer/voice-composer";
import { RETRY_NAME } from "../problem/problem-reason";
import { PROBLEM_HINTS } from "../problem/voice-problem";
import { CONVERSATION_NAME } from "../session-frame";
import { AGENT_NAME, AGENT_SELECT_NAME } from "../settings/agent/agent-choice";
import {
  LISTENING_GROUP_NAME as LISTENING_NAME,
  LANGUAGE_NAME,
} from "../settings/language-select";
import { LIVE_NAME } from "../settings/writing-options";
import { VoiceHarness } from "../testing/voice-harness";
import { VoiceView } from "./voice-view";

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
  return z.string().parse(PROBLEM_HINTS[problem]);
}

function showPlace(voice: Voice) {
  return render(
    <>
      <VoiceView editor={null} voice={voice} />
      <DevComposer voice={voice} />
    </>
  );
}

function blockedStartFor(problem: VoiceProblem): string {
  const { actions, voice } = fakeVoice({
    agents: null,
    isBlocked: true,
    problem,
  });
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
      screen.queryByRole("combobox", { name: AGENT_SELECT_NAME })
    ).toBeNull();
    expect(screen.queryByRole("switch", { name: LIVE_NAME })).toBeNull();
  });

  it("holds both pickers in place until the route answers", () => {
    const { voice } = fakeVoice({ agents: null, isChecking: true });
    render(<VoiceHarness voice={voice} />);

    const listening = screen.getByRole("button", { name: LISTENING_NAME });
    const writer = screen.getByRole("button", { name: AGENT_NAME });
    expect([listening.ariaBusy, writer.ariaBusy]).toStrictEqual([
      "true",
      "true",
    ]);
    expect(
      [listening, writer].every((picker) => picker.hasAttribute("disabled"))
    ).toBeTruthy();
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
    const { actions, voice } = fakeVoice({
      isBlocked: true,
      problem: "unsupported",
    });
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
      const recorder = render(<DevComposer voice={voice} />);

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

describe("when the agent wrote no card", () => {
  const NOTHING = /No change found/;

  it("says that nothing was found", () => {
    render(
      <VoiceView editor={null} voice={fakeVoice({ session: written }).voice} />
    );

    expect(screen.getByText(NOTHING)).toBeTruthy();
  });

  it("does not say it of cards the developer dismissed", () => {
    const session = { ...written, dismissed: [voiceFeedback("f1")] };
    render(<VoiceView editor={null} voice={fakeVoice({ session }).voice} />);

    expect(screen.queryByText(NOTHING)).toBeNull();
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

function writerPicker(): HTMLElement {
  return screen.getByRole("button", {
    name: new RegExp(`^${AGENT_NAME}`, "u"),
  });
}

function listeningPicker(): HTMLElement {
  return screen.getByRole("button", {
    name: new RegExp(`^${LISTENING_NAME}:`, "u"),
  });
}

describe("changing course while recording", () => {
  it("keeps the language folded until asked for", () => {
    const { voice } = fakeVoice({ phase: "recording" });
    render(<VoiceHarness voice={voice} />);

    const folded = screen.queryByRole("combobox", { name: LANGUAGE_NAME });
    fireEvent.click(listeningPicker());

    expect(folded).toBeNull();
    expect(screen.getByRole("combobox", { name: LANGUAGE_NAME })).toBeTruthy();
  });
});

describe("the pickers while recording", () => {
  it("switch the agent, live mode and the language as you talk", async () => {
    const { actions, voice } = fakeVoice({ phase: "recording" });
    render(<VoiceHarness voice={voice} />);

    fireEvent.click(writerPicker());
    await pickOption(AGENT_SELECT_NAME, CODEX.name);
    fireEvent.click(screen.getByRole("switch", { name: LIVE_NAME }));
    fireEvent.click(listeningPicker());
    await pickOption(LANGUAGE_NAME, "French (France)");

    expect(actions.setPreferences.mock.calls).toStrictEqual([
      [{ agent: "codex" }],
      [{ isLive: true }],
      [{ language: "fr-FR" }],
    ]);
  });

  it("offer each agent once, in the choice that applies to what comes next", () => {
    const { voice } = fakeVoice({ phase: "recording", session: written });
    render(<VoiceHarness voice={voice} />);

    fireEvent.click(writerPicker());
    openOptions(AGENT_SELECT_NAME);
    const offers = [
      ...screen.queryAllByRole("option"),
      ...screen.queryAllByRole("button"),
    ].filter((offer) => offer.textContent.includes(CODEX.name));
    expect(offers).toHaveLength(1);
  });
});
