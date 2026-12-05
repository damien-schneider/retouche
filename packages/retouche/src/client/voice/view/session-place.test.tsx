import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { ListedAgent } from "../../../protocol";
import { CONVERSATION_NAME } from "../feedback/feedback-list";
import { VoiceView } from "../voice-view";
import { RERUN_WITH_NAME, WRITE_NAME } from "./analysis-line";
import { NEXT_RUN_NAME } from "./sent/next-run";
import { COPY_ALL_NAME } from "./session-actions";
import { BACK_TO_START_NAME } from "./spots/voice-head";
import { VoiceHarness } from "./testing/voice-harness";
import {
  fakeVoice,
  voiceFeedback,
  voicePassage,
  voiceRun,
  voiceSession,
} from "./voice-fixture";

const CLAUDE: ListedAgent = {
  id: "claude",
  hasSettings: false,
  kind: "command",
  name: "Claude Code",
  state: "ready",
};
const CODEX = { id: "codex", name: "Codex" };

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
    runs: [voiceRun({ at: Date.now(), model: "claude-sonnet-5-5" })],
  },
  feedback: [
    voiceFeedback("f1", { passageIds: ["p1"], title: "Lighten the header" }),
    voiceFeedback("f2", { passageIds: ["p2"], title: "Make Save blue" }),
  ],
});

function writerLine(): HTMLElement {
  return screen.getByRole("button", {
    expanded: false,
    name: new RegExp(CLAUDE.name),
  });
}

describe("after recording", () => {
  it("shows each passage raw until feedback is written", () => {
    const { actions, voice } = fakeVoice({ session: spoken });
    render(<VoiceView editor={null} voice={voice} />);

    const list = screen.getByRole("list", { name: CONVERSATION_NAME });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: WRITE_NAME }));
    expect(actions.analyze).toHaveBeenCalledOnce();
  });

  it("marks the raw passages while the agent reads them", () => {
    const { voice } = fakeVoice({
      analysis: { agent: CLAUDE, kind: "running" },
      session: spoken,
    });
    render(<VoiceView editor={null} voice={voice} />);

    const cards = screen.getAllByRole("article");
    expect(cards.map((card) => card.dataset.understanding)).toStrictEqual([
      "true",
      "true",
    ]);
  });

  it("names the agent and the model that wrote the feedback, after the conversation", () => {
    const { voice } = fakeVoice({ session: written });
    render(<VoiceView editor={null} voice={voice} />);

    const conversation = screen.getByRole("list", { name: CONVERSATION_NAME });
    expect(writerLine().textContent).toContain("claude-sonnet-5-5");
    expect(conversation.compareDocumentPosition(writerLine())).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
  });
});

describe("the writer line after recording", () => {
  it("keeps re-running folded under the writer line", () => {
    const { actions, voice } = fakeVoice({ session: written });
    render(<VoiceView editor={null} voice={voice} />);

    expect(screen.queryByRole("group", { name: RERUN_WITH_NAME })).toBeNull();
    fireEvent.click(writerLine());
    const rerun = screen.getByRole("group", { name: RERUN_WITH_NAME });
    fireEvent.click(within(rerun).getByRole("button", { name: CLAUDE.name }));

    expect(actions.analyze).toHaveBeenCalledOnce();
  });

  it("re-runs with another agent from the writer line", () => {
    const { actions, voice } = fakeVoice({ session: written });
    render(<VoiceView editor={null} voice={voice} />);

    fireEvent.click(writerLine());
    const rerun = screen.getByRole("group", { name: RERUN_WITH_NAME });
    fireEvent.click(within(rerun).getByRole("button", { name: CODEX.name }));

    expect(actions.setPreferences).toHaveBeenCalledWith({ agent: "codex" });
    expect(actions.analyze).toHaveBeenCalledOnce();
  });

  it("tucks what the next run sends under the writer line", () => {
    const { voice } = fakeVoice({ session: written });
    render(<VoiceView editor={null} voice={voice} />);

    expect(screen.queryByRole("button", { name: NEXT_RUN_NAME })).toBeNull();
    fireEvent.click(writerLine());

    expect(screen.getByRole("button", { name: NEXT_RUN_NAME })).toBeTruthy();
  });
});

describe("the session afterwards", () => {
  it("reads as one conversation, each card under the sentence it came from", () => {
    const { voice } = fakeVoice({ session: written });
    render(<VoiceView editor={null} voice={voice} />);

    const conversation = screen.getByRole("list", { name: CONVERSATION_NAME });
    const lines = within(conversation).getAllByRole("heading", { level: 3 });
    expect(lines.map((line) => line.textContent)).toStrictEqual([
      "The header feels heavy",
      "Lighten the header",
      "Make the save button blue",
      "Make Save blue",
    ]);
    expect(screen.getAllByText("The header feels heavy")).toHaveLength(1);
  });

  it("copies the feedback from after the conversation", () => {
    const { voice } = fakeVoice({ session: written });
    render(<VoiceView editor={null} voice={voice} />);

    const conversation = screen.getByRole("list", { name: CONVERSATION_NAME });
    const copyAll = screen.getByRole("button", { name: COPY_ALL_NAME });
    expect(conversation.contains(copyAll)).toBeFalsy();
    expect(conversation.compareDocumentPosition(copyAll)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
  });

  it("goes back to the start from a session, leaving it in the history", () => {
    const { actions, voice } = fakeVoice({ session: spoken });
    render(<VoiceHarness voice={voice} />);

    fireEvent.click(screen.getByRole("button", { name: BACK_TO_START_NAME }));

    expect(actions.newSession).toHaveBeenCalledOnce();
  });

  it.each(["recording", "paused"] as const)(
    "keeps the session in front while %s",
    (phase) => {
      const { voice } = fakeVoice({ phase, session: spoken });
      render(<VoiceHarness voice={voice} />);

      expect(
        screen.queryByRole("button", { name: BACK_TO_START_NAME })
      ).toBeNull();
    }
  );
});
