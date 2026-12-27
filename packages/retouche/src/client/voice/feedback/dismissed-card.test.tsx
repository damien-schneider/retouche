import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { VoiceSession } from "../../../protocol";
import { UNDO_MS } from "../../shell/undo/use-undo-window";
import {
  fakeVoice,
  voiceFeedback,
  voicePassage,
  voiceSession,
} from "../testing/voice-fixture";
import { VoiceView } from "../view/spots/voice-view";
import { COPY_NAME } from "./copy/copy-button";
import { DISMISS_NAME } from "./feedback-card";
import { DISMISSED_TEXT, UNDO_DISMISS_NAME } from "./feedback-list";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const TITLE = "Make Save primary";

const reviewed = voiceSession({
  analysis: {
    agent: { id: "claude", name: "Claude Code" },
    at: 1,
    error: null,
    passageCount: 1,
    runs: [],
  },
  feedback: [voiceFeedback("f1", { passageIds: ["p1"], title: TITLE })],
  passages: [voicePassage("p1", { text: "this button should be blue" })],
});

const dismissedSession = {
  ...reviewed,
  dismissed: reviewed.feedback,
  feedback: [],
};

function dismissInPlace() {
  const fake = fakeVoice({ session: reviewed });
  const view = render(<VoiceView editor={null} voice={fake.voice} />);
  fireEvent.click(screen.getByRole("button", { name: DISMISS_NAME }));
  const show = (session: VoiceSession) => {
    view.rerender(
      <VoiceView editor={null} voice={{ ...fake.voice, session }} />
    );
  };
  show(dismissedSession);
  return { actions: fake.actions, show };
}

function undoButton(): HTMLElement | null {
  return screen.queryByRole("button", { name: UNDO_DISMISS_NAME });
}

function cardTitle(name: string): HTMLElement | null {
  return screen.queryByRole("heading", { name });
}

function wait(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe("dismissing a card", () => {
  it("leaves a Dismissed row in its place, with focus on Undo", () => {
    const { actions } = dismissInPlace();

    expect(actions.dismiss).toHaveBeenCalledWith("f1");
    expect(cardTitle(TITLE)).toBeNull();
    expect(screen.getByText(DISMISSED_TEXT)).toBeTruthy();
    expect(document.activeElement).toBe(undoButton());
  });

  it("brings the card back on Undo, with focus on its tools", () => {
    const { actions, show } = dismissInPlace();
    fireEvent.click(undoButton() ?? document.body);
    show(reviewed);

    expect(actions.restore).toHaveBeenCalledWith("f1");
    expect(undoButton()).toBeNull();
    const card = cardTitle(TITLE)?.closest("article") ?? document.body;
    expect(document.activeElement).toBe(
      within(card).getByRole("button", { name: COPY_NAME })
    );
  });
});

describe("the Dismissed row", () => {
  it("goes after a while, but not while the pointer is on it", () => {
    vi.useFakeTimers();
    dismissInPlace();
    const row = screen.getByText(DISMISSED_TEXT).parentElement ?? document.body;
    act(() => {
      undoButton()?.blur();
    });
    fireEvent.pointerEnter(row);
    wait(UNDO_MS);

    expect(undoButton()).toBeTruthy();

    fireEvent.pointerLeave(row);
    wait(UNDO_MS);

    expect(undoButton()).toBeNull();
    expect(cardTitle(TITLE)).toBeNull();
  });

  it("stays, and the card stays gone, through a run that rewrites the list", () => {
    const { show } = dismissInPlace();
    show({
      ...dismissedSession,
      analysis: { ...reviewed.analysis, at: 2 },
      feedback: [
        voiceFeedback("f2", { passageIds: ["p1"], title: "Bigger Save" }),
      ],
    });

    expect(undoButton()).toBeTruthy();
    expect(cardTitle(TITLE)).toBeNull();
    expect(cardTitle("Bigger Save")).toBeTruthy();
  });
});
