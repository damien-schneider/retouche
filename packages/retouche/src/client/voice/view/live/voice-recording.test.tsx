import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { fakeVoice } from "../voice-fixture";
import {
  PAUSE_NAME,
  RESUME_NAME,
  STOP_NAME,
  VoiceRecording,
} from "./voice-recording";

afterEach(cleanup);

const SPACE = /space/i;

function recordingView() {
  return screen.getByRole("region", { name: "Recording" });
}

describe("the panel's recording view", () => {
  it("tells how to hide the outline while recording", () => {
    render(<VoiceRecording voice={fakeVoice({ phase: "recording" }).voice} />);

    expect(within(recordingView()).getByText(SPACE)).toBeTruthy();
  });

  it("says the outline is hidden while Space is held", () => {
    render(<VoiceRecording voice={fakeVoice({ phase: "recording" }).voice} />);
    const before = recordingView().textContent;

    fireEvent.keyDown(window, { key: " " });
    const held = recordingView().textContent;
    fireEvent.keyUp(window, { key: " " });

    expect(held).not.toBe(before);
    expect(recordingView().textContent).toBe(before);
  });

  it("leaves the hint out while paused", () => {
    render(<VoiceRecording voice={fakeVoice({ phase: "paused" }).voice} />);

    expect(within(recordingView()).queryByText(SPACE)).toBeNull();
  });

  it("never pauses when Space is held on the focused Pause button", () => {
    const { actions, voice } = fakeVoice({ phase: "recording" });
    render(<VoiceRecording voice={voice} />);
    const pause = screen.getByRole("button", { name: PAUSE_NAME });
    pause.focus();

    const isPressed = fireEvent.keyDown(pause, { key: " " });
    fireEvent.keyUp(pause, { key: " " });

    expect(isPressed).toBeFalsy();
    expect(actions.pause).not.toHaveBeenCalled();
  });

  it("stops while still waiting for the microphone", () => {
    const { actions, voice } = fakeVoice({ phase: "starting" });
    render(<VoiceRecording voice={voice} />);

    fireEvent.click(screen.getByRole("button", { name: STOP_NAME }));

    expect(actions.stop).toHaveBeenCalledOnce();
  });
});

describe("the one control that stops", () => {
  it("stops from the button that keeps the time", () => {
    const { actions, live, voice } = fakeVoice({ phase: "recording" });
    render(<VoiceRecording voice={voice} />);

    act(() => {
      live({ elapsedMs: 65_400 });
    });
    const stop = within(recordingView()).getByRole("button", {
      name: STOP_NAME,
    });
    fireEvent.click(stop);

    expect(stop.textContent).toContain("1:05");
    expect(actions.stop).toHaveBeenCalledOnce();
  });

  it("resumes from where it paused", () => {
    const { actions, voice } = fakeVoice({ phase: "paused" });
    render(<VoiceRecording voice={voice} />);

    fireEvent.click(screen.getByRole("button", { name: RESUME_NAME }));

    expect(screen.queryByRole("button", { name: PAUSE_NAME })).toBeNull();
    expect(actions.resume).toHaveBeenCalledOnce();
  });
});
