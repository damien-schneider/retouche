import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { fakeVoice } from "../../testing/voice-fixture";
import { VoiceRecording } from "./voice-recording";

afterEach(cleanup);

function recordingView() {
  return screen.getByRole("region", { name: "Recording" });
}

describe("the panel's recording view", () => {
  it("says the outline is hidden while Space is held", () => {
    render(<VoiceRecording voice={fakeVoice({ phase: "recording" }).voice} />);
    const before = recordingView().textContent;

    fireEvent.keyDown(window, { key: " " });
    const held = recordingView().textContent;
    fireEvent.keyUp(window, { key: " " });

    expect(held).not.toBe(before);
    expect(recordingView().textContent).toBe(before);
  });
});
