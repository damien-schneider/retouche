import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  fakeVoice,
  voicePassage,
  voiceSession,
} from "../../testing/voice-fixture";
import { RECORDER_PHASES } from "../../voice";
import { SESSION_NAME, VoiceToggle } from "../../voice-toggle";
import { RESUME_NAME, STOP_NAME } from "../composer/voice-composer";

afterEach(cleanup);

const SPACE = /space/i;
const OPEN_PILL = new RegExp(`^${SESSION_NAME}`);

describe("the idle voice toggle", () => {
  it.each(["bar", "panel"] as const)(
    "opens the session from the %s without turning the microphone on",
    (place) => {
      const { actions, voice } = fakeVoice();
      const onOpen = vi.fn<() => void>();
      render(
        <VoiceToggle
          isPlaceShown={false}
          onOpen={onOpen}
          place={place}
          voice={voice}
        />
      );

      fireEvent.click(screen.getByRole("button", { name: SESSION_NAME }));

      expect(onOpen).toHaveBeenCalledOnce();
      expect(actions.start).not.toHaveBeenCalled();
    }
  );

  it("counts what was said and opens it instead of recording over it", () => {
    const session = voiceSession({
      passages: [voicePassage("p1"), voicePassage("p2")],
    });
    const { actions, voice } = fakeVoice({ session });
    const onOpen = vi.fn<() => void>();
    render(
      <VoiceToggle
        isPlaceShown={false}
        onOpen={onOpen}
        place="bar"
        voice={voice}
      />
    );

    const button = screen.getByRole("button", { name: OPEN_PILL });
    fireEvent.click(button);

    expect(button.textContent).toContain("2");
    expect(onOpen).toHaveBeenCalledOnce();
    expect(actions.start).not.toHaveBeenCalled();
  });
});

describe("the recording voice toggle", () => {
  it("follows the clock and the words", () => {
    const { live, voice } = fakeVoice({ phase: "recording" });
    render(
      <VoiceToggle
        isPlaceShown={false}
        onOpen={vi.fn<() => void>()}
        place="bar"
        voice={voice}
      />
    );
    const pill = screen.getByRole("button", { name: OPEN_PILL });

    act(() => {
      live({ elapsedMs: 65_400, interim: "make the header lighter" });
    });

    expect(pill.textContent).toContain("1:05");
    expect(pill.textContent).toContain("make the header lighter");
  });
});

describe("the bar's Stop", () => {
  it.each(["recording", "starting"] as const)(
    "stops and opens the feedback in one press while %s",
    (phase) => {
      const { actions, voice } = fakeVoice({ phase });
      const onOpen = vi.fn<() => void>();
      render(
        <VoiceToggle
          isPlaceShown={false}
          onOpen={onOpen}
          place="bar"
          voice={voice}
        />
      );

      fireEvent.click(screen.getByRole("button", { name: STOP_NAME }));

      expect(actions.stop).toHaveBeenCalledOnce();
      expect(onOpen).toHaveBeenCalledOnce();
    }
  );
});

describe("the panel's Session tab", () => {
  it.each(RECORDER_PHASES)(
    "looks the same from either view while %s, with a dot only while the recorder is on",
    (phase) => {
      const session = voiceSession({
        passages: [voicePassage("p1"), voicePassage("p2")],
      });
      const { live, voice } = fakeVoice({ phase, session });
      const tabIn = (isPlaceShown: boolean) => {
        const { container, unmount } = render(
          <VoiceToggle
            isPlaceShown={isPlaceShown}
            onOpen={vi.fn<() => void>()}
            place="panel"
            voice={voice}
          />
        );
        act(() => {
          live({ elapsedMs: 65_400, interim: "make the header lighter" });
        });
        const tab = screen.getByRole("button", { name: OPEN_PILL });
        const look = {
          hasDot: tab.querySelector(".dt-voice-rec") !== null,
          html: tab.innerHTML,
          others: screen.queryAllByRole("button").length - 1,
          text: tab.textContent,
          wrapper:
            container.querySelector<HTMLElement>(".dt-voice-toggle")?.dataset
              .live,
        };
        unmount();
        return look;
      };

      const fromSession = tabIn(true);

      expect(tabIn(false)).toStrictEqual(fromSession);
      expect(fromSession).toMatchObject({
        hasDot: phase === "recording" || phase === "paused",
        others: 0,
        text: "Session",
      });
    }
  );
});

describe("leaving the recording", () => {
  it.each(["recording", "starting"] as const)(
    "hands focus back to the toggle when the stop button goes away while %s",
    (phase) => {
      const { voice } = fakeVoice({ phase });
      const onOpen = vi.fn<() => void>();
      const { rerender } = render(
        <VoiceToggle
          isPlaceShown={false}
          onOpen={onOpen}
          place="bar"
          voice={voice}
        />
      );
      screen.getByRole("button", { name: STOP_NAME }).focus();

      rerender(
        <VoiceToggle
          isPlaceShown={false}
          onOpen={onOpen}
          place="bar"
          voice={{ ...voice, phase: "idle" }}
        />
      );

      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: SESSION_NAME })
      );
    }
  );
});

describe("the paused voice toggle", () => {
  it("resumes", () => {
    const { actions, voice } = fakeVoice({ phase: "paused" });
    render(
      <VoiceToggle
        isPlaceShown={false}
        onOpen={vi.fn<() => void>()}
        place="bar"
        voice={voice}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: RESUME_NAME }));

    expect(actions.resume).toHaveBeenCalledOnce();
  });
});

describe("the bar while recording with nothing said", () => {
  it("tells how to hide the outline, until words come", () => {
    const { live, voice } = fakeVoice({ phase: "recording" });
    render(
      <VoiceToggle
        isPlaceShown={false}
        onOpen={vi.fn<() => void>()}
        place="bar"
        voice={voice}
      />
    );
    const pill = screen.getByRole("button", { name: OPEN_PILL });
    const quiet = pill.textContent;

    act(() => {
      live({ interim: "make the header lighter" });
    });

    expect(quiet).toMatch(SPACE);
    expect(pill.textContent).not.toMatch(SPACE);
  });

  it("says the outline is hidden while Space is held", () => {
    const { voice } = fakeVoice({ phase: "recording" });
    render(
      <VoiceToggle
        isPlaceShown={false}
        onOpen={vi.fn<() => void>()}
        place="bar"
        voice={voice}
      />
    );
    const pill = screen.getByRole("button", { name: OPEN_PILL });
    const before = pill.textContent;

    fireEvent.keyDown(window, { key: " " });

    expect(pill.textContent).not.toBe(before);
  });

  it("keeps the hint out of the paused bar", () => {
    const { voice } = fakeVoice({ phase: "paused" });
    render(
      <VoiceToggle
        isPlaceShown={false}
        onOpen={vi.fn<() => void>()}
        place="bar"
        voice={voice}
      />
    );

    expect(
      screen.getByRole("button", { name: OPEN_PILL }).textContent
    ).not.toMatch(SPACE);
  });
});
