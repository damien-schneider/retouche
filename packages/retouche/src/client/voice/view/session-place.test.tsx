import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { ListedAgent } from "../../../protocol";
import { COPY_ALL_NAME } from "../feedback/copy/copy-button";
import {
  fakeVoice,
  voiceFeedback,
  voicePassage,
  voiceRun,
  voiceSession,
} from "../testing/voice-fixture";
import { WRITE_NAME } from "./analysis-line";
import { CONVERSATION_NAME } from "./session-frame";
import { BACK_TO_START_NAME } from "./spots/voice-head";
import { VoiceView } from "./spots/voice-view";
import { VoiceHarness } from "./testing/voice-harness";

const CLAUDE: ListedAgent = {
  id: "claude",
  hasSettings: false,
  kind: "command",
  name: "Claude Code",
  state: "ready",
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
    runs: [voiceRun({ at: Date.now(), model: "claude-sonnet-5-5" })],
  },
  feedback: [
    voiceFeedback("f1", { passageIds: ["p1"], title: "Lighten the header" }),
    voiceFeedback("f2", { passageIds: ["p2"], title: "Make Save blue" }),
  ],
});

function writerLine(): HTMLElement {
  return screen.getByRole("button", { name: new RegExp(CLAUDE.name) });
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

  it("offers no Write feedback while the recording settles", () => {
    const { voice } = fakeVoice({ isSettling: true, session: spoken });
    render(<VoiceView editor={null} voice={voice} />);

    expect(screen.queryByRole("button", { name: WRITE_NAME })).toBeNull();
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

  it("names the agent that wrote the feedback under its replies, and its model in the line's tip", () => {
    const { voice } = fakeVoice({ session: written });
    render(<VoiceView editor={null} voice={voice} />);

    expect(
      screen.getByText("Make Save blue").compareDocumentPosition(writerLine())
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(writerLine().textContent).not.toContain("Claude Sonnet 5.5");
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.click(writerLine());
    expect(screen.getByRole("tooltip").textContent).toContain(
      "Claude Sonnet 5.5"
    );
  });
});

describe("recording again after feedback", () => {
  it("keeps the agent's line between its replies and what is said next", () => {
    const more = voiceSession({
      ...written,
      passages: [
        ...written.passages,
        voicePassage("p3", { startMs: 20_000, text: "Move the link lower" }),
      ],
    });
    const { voice } = fakeVoice({ phase: "recording", session: more });
    render(<VoiceView editor={null} voice={voice} />);

    expect(
      writerLine().compareDocumentPosition(
        screen.getByText("Move the link lower")
      )
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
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

  it("copies the feedback from above the conversation", () => {
    const { voice } = fakeVoice({ session: written });
    render(<VoiceView editor={null} voice={voice} />);

    const conversation = screen.getByRole("list", { name: CONVERSATION_NAME });
    const copyAll = screen.getByRole("button", { name: COPY_ALL_NAME });
    expect(conversation.contains(copyAll)).toBeFalsy();
    expect(conversation.compareDocumentPosition(copyAll)).toBe(
      Node.DOCUMENT_POSITION_PRECEDING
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
