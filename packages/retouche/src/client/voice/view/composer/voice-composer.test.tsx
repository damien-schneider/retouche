import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { VoicePageLayer } from "../../page/voice-page-layer";
import {
  fakeVoice,
  voicePassage,
  voiceSession,
} from "../../testing/voice-fixture";
import { DevComposer } from "./dev-composer";
import {
  PAUSE_NAME,
  RECORD_MORE_NAME,
  RESUME_NAME,
  START_NAME,
  STOP_NAME,
} from "./voice-composer";

afterEach(cleanup);

function recorder() {
  return screen.getByRole("group", { name: "Recorder" });
}

describe("the recorder before recording", () => {
  it("turns the start button into the stop button without losing focus", () => {
    const idle = fakeVoice();
    const { rerender } = render(<DevComposer voice={idle.voice} />);
    const start = screen.getByRole("button", { name: START_NAME });
    start.focus();

    fireEvent.click(start);
    rerender(<DevComposer voice={fakeVoice({ phase: "starting" }).voice} />);

    expect(idle.actions.start).toHaveBeenCalledOnce();
    const stop = screen.getByRole("button", { name: STOP_NAME });
    expect(stop).toBe(start);
    expect(document.activeElement).toBe(stop);
  });

  it("records more where a session left off", () => {
    const session = voiceSession({ passages: [voicePassage("p1")] });
    const { actions, voice } = fakeVoice({ session });
    render(<DevComposer voice={voice} />);

    fireEvent.click(screen.getByRole("button", { name: RECORD_MORE_NAME }));

    expect(actions.resume).toHaveBeenCalledOnce();
    expect(actions.start).not.toHaveBeenCalled();
  });

  it("says why it can't start and stays off", () => {
    const { actions, voice } = fakeVoice({
      isBlocked: true,
      problem: "route-missing",
    });
    render(<DevComposer voice={voice} />);

    fireEvent.click(
      screen.getByRole("button", { description: /\S/, name: START_NAME })
    );

    expect(actions.start).not.toHaveBeenCalled();
  });

  it("reads out the reason right after the start button", () => {
    const { voice } = fakeVoice({ problem: "route-missing" });
    render(<DevComposer voice={voice} />);
    const start = screen.getByRole("button", { name: START_NAME });
    const describedBy = start.getAttribute("aria-describedby");
    const reason = screen.getByText(
      (_, element) => element?.id === describedBy
    );

    expect(reason.textContent).toMatch(/\S/u);
    expect(start.compareDocumentPosition(reason)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
  });
});

describe("the recorder while recording", () => {
  it("keeps the time beside the stop button", () => {
    const { live, voice } = fakeVoice({ phase: "recording" });
    render(<DevComposer voice={voice} />);

    act(() => {
      live({ elapsedMs: 65_400 });
    });

    expect(recorder().textContent).toContain("1:05");
  });

  it("stops while still waiting for the microphone", () => {
    const { actions, voice } = fakeVoice({ phase: "starting" });
    render(<DevComposer voice={voice} />);

    fireEvent.click(screen.getByRole("button", { name: STOP_NAME }));

    expect(actions.stop).toHaveBeenCalledOnce();
  });

  it("never pauses when Space is held on the focused Pause button", () => {
    const { actions, voice } = fakeVoice({ phase: "recording" });
    render(
      <>
        <VoicePageLayer voice={voice} />
        <DevComposer voice={voice} />
      </>
    );
    const pause = screen.getByRole("button", { name: PAUSE_NAME });
    pause.focus();

    const isPressed = fireEvent.keyDown(pause, { key: " " });
    fireEvent.keyUp(pause, { key: " " });

    expect(isPressed).toBeFalsy();
    expect(actions.pause).not.toHaveBeenCalled();
  });

  it("resumes from where it paused", () => {
    const { actions, voice } = fakeVoice({ phase: "paused" });
    render(<DevComposer voice={voice} />);

    fireEvent.click(screen.getByRole("button", { name: RESUME_NAME }));

    expect(screen.queryByRole("button", { name: PAUSE_NAME })).toBeNull();
    expect(actions.resume).toHaveBeenCalledOnce();
  });
});
