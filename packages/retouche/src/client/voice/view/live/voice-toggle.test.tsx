import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SESSION_NAME, VoiceToggle } from "../../voice-toggle";
import { RESUME_NAME, STOP_NAME } from "../composer/voice-composer";
import { fakeVoice, voicePassage, voiceSession } from "../voice-fixture";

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
        place="panel"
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

describe("the recording voice toggle in the narrow panel", () => {
  it("keeps the words out of the narrow panel pill", () => {
    const { live, voice } = fakeVoice({ phase: "recording" });
    render(
      <VoiceToggle
        isPlaceShown={false}
        onOpen={vi.fn<() => void>()}
        place="panel"
        voice={voice}
      />
    );

    act(() => {
      live({ interim: "make the header lighter" });
    });

    const pill = screen.getByRole("button", { name: OPEN_PILL });
    expect(pill.textContent).not.toContain("make the header lighter");
  });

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

describe("the panel's Session while the session is open", () => {
  it.each(["recording", "paused"] as const)(
    "leaves the clock and the stop to the recording view while %s",
    (phase) => {
      const { live, voice } = fakeVoice({ phase });
      render(
        <VoiceToggle
          isPlaceShown
          onOpen={vi.fn<() => void>()}
          place="panel"
          voice={voice}
        />
      );

      act(() => {
        live({ elapsedMs: 65_400 });
      });

      const pill = screen.getByRole("button", { name: OPEN_PILL });
      expect(pill.textContent).not.toContain("1:05");
      expect(screen.queryByRole("button", { name: STOP_NAME })).toBeNull();
      expect(screen.queryByRole("button", { name: RESUME_NAME })).toBeNull();
    }
  );

  it("leaves the count to the cards it opens on", () => {
    const session = voiceSession({
      passages: [voicePassage("p1"), voicePassage("p2")],
    });
    const { voice } = fakeVoice({ session });
    render(
      <VoiceToggle
        isPlaceShown
        onOpen={vi.fn<() => void>()}
        place="panel"
        voice={voice}
      />
    );

    expect(
      screen.getByRole("button", { name: OPEN_PILL }).textContent
    ).not.toContain("2");
  });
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
