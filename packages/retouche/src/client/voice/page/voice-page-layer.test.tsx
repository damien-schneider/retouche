import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { fakeVoice } from "../testing/voice-fixture";
import { VoicePageLayer } from "./voice-page-layer";

afterEach(cleanup);

function pointedButton(): HTMLButtonElement {
  const button = document.createElement("button");
  button.textContent = "Save";
  document.body.append(button);
  return button;
}

function outlineFor(phase: "paused" | "recording") {
  const { live, voice } = fakeVoice({ phase });
  const { container } = render(<VoicePageLayer voice={voice} />);
  act(() => {
    live({ pointed: pointedButton() });
  });
  return container;
}

describe("holding Space while recording", () => {
  it("hides the outline until Space is released", () => {
    const container = outlineFor("recording");

    const isPageKept = fireEvent.keyDown(window, { key: " " });
    const hidden = container.textContent;
    fireEvent.keyUp(window, { key: " " });

    expect(isPageKept).toBeFalsy();
    expect(hidden).not.toContain("<button>");
    expect(container.textContent).toContain("<button>");
  });

  it("brings the outline back when the window loses focus", () => {
    const container = outlineFor("recording");

    fireEvent.keyDown(window, { key: " " });
    const hidden = container.textContent;
    fireEvent.blur(window);

    expect(hidden).not.toContain("<button>");
    expect(container.textContent).toContain("<button>");
  });

  it("leaves a space typed in the page's fields alone", () => {
    const container = outlineFor("recording");
    const field = document.createElement("input");
    document.body.append(field);

    const isTyped = fireEvent.keyDown(field, { key: " " });

    expect(isTyped).toBeTruthy();
    expect(container.textContent).toContain("<button>");
    field.remove();
  });

  it("lets Space through while paused", () => {
    outlineFor("paused");

    expect(fireEvent.keyDown(window, { key: " " })).toBeTruthy();
  });

  it("lets Space through when no session runs", () => {
    render(<VoicePageLayer voice={fakeVoice().voice} />);

    expect(fireEvent.keyDown(window, { key: " " })).toBeTruthy();
  });
});

describe("holding Space over the page's controls while recording", () => {
  it.each(["checkbox", "radio", "submit", "range"])(
    "never presses a focused %s",
    (type) => {
      const container = outlineFor("recording");
      const control = document.createElement("input");
      control.type = type;
      document.body.append(control);

      const isPressed = fireEvent.keyDown(control, { key: " " });
      const hidden = container.textContent;
      const isReleased = fireEvent.keyUp(control, { key: " " });

      expect(isPressed || isReleased).toBeFalsy();
      expect(control.checked).toBeFalsy();
      expect(hidden).not.toContain("<button>");
      control.remove();
    }
  );
});

describe("the wave across the page when recording stops", () => {
  it("fades out instead of vanishing, then leaves the page", () => {
    const starting = fakeVoice({ phase: "starting", recordStarts: 1 });
    const { container, rerender } = render(
      <VoicePageLayer voice={starting.voice} />
    );
    const wave = container.querySelector("canvas");

    rerender(
      <VoicePageLayer
        voice={fakeVoice({ phase: "idle", recordStarts: 1 }).voice}
      />
    );
    const isKeptWhileFading = wave?.isConnected;
    if (wave) {
      fireEvent.transitionEnd(wave);
    }

    expect(wave).not.toBeNull();
    expect(isKeptWhileFading).toBeTruthy();
    expect(container.querySelector("canvas")).toBeNull();
  });

  it("draws nothing when the page opens after the recording stopped", () => {
    const { voice } = fakeVoice({ phase: "idle", recordStarts: 1 });
    const { container } = render(<VoicePageLayer voice={voice} />);

    expect(container.querySelector("canvas")).toBeNull();
  });
});
