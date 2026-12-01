import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { ListedAgent } from "../../../protocol";
import { FEEDBACK_NAME } from "../feedback/feedback-list";
import { VoiceView } from "../voice-view";
import { RERUN_WITH_NAME, WRITE_NAME } from "./analysis-line";
import { HISTORY_NAME } from "./history/session-history";
import { NEXT_RUN_NAME } from "./sent/next-run";
import {
  COPY_ALL_NAME,
  NEW_SESSION_NAME,
  RECORD_MORE_NAME,
} from "./session-actions";
import {
  fakeVoice,
  voiceFeedback,
  voicePassage,
  voiceRun,
  voiceSession,
} from "./voice-fixture";
import { TRANSCRIPT_NAME } from "./voice-transcript";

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

    const list = screen.getByRole("list", { name: "Feedback" });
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

  it("names the agent and the model that wrote the feedback", () => {
    const { voice } = fakeVoice({ session: written });
    render(<VoiceView editor={null} voice={voice} />);

    const feedback = screen.getByRole("region", { name: FEEDBACK_NAME });
    expect(feedback.textContent).toContain(CLAUDE.name);
    expect(feedback.textContent).toContain("claude-sonnet-5-5");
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
  it("keeps the full transcript", () => {
    const { voice } = fakeVoice({ session: spoken });
    render(<VoiceView editor={null} voice={voice} />);

    const transcript = screen.getByText(TRANSCRIPT_NAME).closest("details");
    const lines = within(transcript ?? document.body).getAllByRole("listitem");
    expect(lines.map((line) => line.textContent)).toStrictEqual([
      "0:01The header feels heavy",
      "0:09Make the save button blue",
    ]);
  });

  it("copies the feedback from beside it", () => {
    const { voice } = fakeVoice({ session: written });
    render(<VoiceView editor={null} voice={voice} />);

    const feedback = screen.getByRole("region", { name: FEEDBACK_NAME });
    expect(
      within(feedback).getByRole("button", { name: COPY_ALL_NAME })
    ).toBeTruthy();
    expect(within(feedback).getAllByRole("article")).toHaveLength(2);
  });

  it("records more into the same session", () => {
    const { actions, voice } = fakeVoice({ session: spoken });
    render(<VoiceView editor={null} voice={voice} />);

    fireEvent.click(screen.getByRole("button", { name: RECORD_MORE_NAME }));

    expect(actions.resume).toHaveBeenCalledOnce();
  });

  it("starts a new session from the history, leaving this one there", () => {
    const { actions, voice } = fakeVoice({ session: spoken });
    render(<VoiceView editor={null} voice={voice} />);

    expect(screen.queryByRole("button", { name: NEW_SESSION_NAME })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: HISTORY_NAME }));
    fireEvent.click(screen.getByRole("button", { name: NEW_SESSION_NAME }));

    expect(actions.newSession).toHaveBeenCalledOnce();
  });
});
