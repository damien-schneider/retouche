import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { fakeVoice } from "../../testing/voice-fixture";
import { DevComposer } from "../../view/composer/dev-composer";
import { STOP_NAME } from "../../view/composer/voice-composer";
import { VoiceToggle } from "../../voice-toggle";
import { cornerOf, originOf } from "./record-wave";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("where the recording wave is born", () => {
  it("starts at the button the developer pressed, not at the bar's recording dot", () => {
    const { voice } = fakeVoice({ phase: "recording" });
    const { container } = render(
      <div className="dt">
        <VoiceToggle
          isPlaceShown={false}
          onOpen={vi.fn<() => void>()}
          place="bar"
          voice={voice}
        />
        <DevComposer voice={voice} />
        <canvas />
      </div>
    );
    const stop = within(
      screen.getByRole("group", { name: "Recorder" })
    ).getByRole("button", { name: STOP_NAME });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function placed(this: Element) {
        return this === stop
          ? new DOMRect(182, 790, 56, 56)
          : new DOMRect(96, 16, 8, 8);
      }
    );
    const canvas = container.querySelector("canvas");

    expect(canvas && originOf(canvas)).toStrictEqual({ x: 210, y: 818 });
  });
});

describe("the page's corner the wave runs along", () => {
  it("follows the corner the overlay rounds the page with", () => {
    const { container } = render(
      <div className="dt">
        <div
          className="dt-stage"
          ref={(stage) => {
            stage?.style.setProperty("--r", "32px");
          }}
        />
        <canvas />
      </div>
    );
    const canvas = container.querySelector("canvas");

    expect(canvas && cornerOf(canvas)).toBe(32);
  });
});
