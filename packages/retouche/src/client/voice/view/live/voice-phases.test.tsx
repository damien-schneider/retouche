import { act, cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { VoicePageLayer } from "../../page/voice-page-layer";
import { RECORDER_PHASES, type RecorderPhase } from "../../voice";
import { SESSION_NAME, VoiceToggle } from "../../voice-toggle";
import { SETTINGS_NAME } from "../composer/pickers/composer-tray";
import {
  PAUSE_NAME,
  RECORD_MORE_NAME,
  RESUME_NAME,
  STOP_NAME,
  VoiceComposer,
} from "../composer/voice-composer";
import { COPY_ALL_NAME } from "../session-actions";
import { AGENT_NAME } from "../settings/agent/agent-choice";
import { BROWSER_NAME, LISTENING_GROUP_NAME } from "../settings/hearing-choice";
import { SESSIONS_NAME } from "../spots/voice-head";
import { VoiceHarness } from "../testing/voice-harness";
import {
  type FakeVoice,
  fakeVoice,
  voiceFeedback,
  voicePassage,
  voiceSession,
} from "../voice-fixture";
import { VoiceRecording } from "./voice-recording";

afterEach(cleanup);

const PAUSED = /paused/i;
const SPACE = /space/i;
const OPEN_PILL = new RegExp(`^${SESSION_NAME}`);

const session = voiceSession({
  feedback: [voiceFeedback("f1", { passageIds: ["p1"] })],
  passages: [voicePassage("p1", { text: "The header feels heavy" })],
});

function voiceIn(phase: RecorderPhase): FakeVoice {
  return fakeVoice({ phase, recordStarts: 1, session });
}

function pointAtButton(live: FakeVoice["live"]): void {
  const button = document.createElement("button");
  document.body.append(button);
  act(() => {
    live({ pointed: button });
  });
}

function buttonsIn(scope: HTMLElement) {
  return within(scope)
    .queryAllByRole("button")
    .map((button) => ({
      isDisabled: button.hasAttribute("disabled"),
      name: button.getAttribute("aria-label"),
    }));
}

const PANEL: Record<
  RecorderPhase,
  {
    canCopy: boolean;
    hasHistory: boolean;
    hasSettings: boolean;
    isLive: boolean;
  }
> = {
  idle: { canCopy: true, hasHistory: true, hasSettings: true, isLive: false },
  paused: {
    canCopy: false,
    hasHistory: false,
    hasSettings: true,
    isLive: true,
  },
  recording: {
    canCopy: false,
    hasHistory: false,
    hasSettings: true,
    isLive: true,
  },
  starting: {
    canCopy: false,
    hasHistory: false,
    hasSettings: true,
    isLive: true,
  },
};

const RECORDER: Record<RecorderPhase, { isDisabled: boolean; name: string }[]> =
  {
    idle: [
      { isDisabled: false, name: SETTINGS_NAME },
      { isDisabled: false, name: `${LISTENING_GROUP_NAME}: ${BROWSER_NAME}` },
      { isDisabled: false, name: RECORD_MORE_NAME },
      { isDisabled: false, name: `${AGENT_NAME}: Claude Code` },
    ],
    paused: [
      { isDisabled: false, name: SETTINGS_NAME },
      { isDisabled: false, name: STOP_NAME },
      { isDisabled: false, name: RESUME_NAME },
    ],
    recording: [
      { isDisabled: false, name: SETTINGS_NAME },
      { isDisabled: false, name: STOP_NAME },
      { isDisabled: false, name: PAUSE_NAME },
    ],
    starting: [
      { isDisabled: false, name: SETTINGS_NAME },
      { isDisabled: false, name: STOP_NAME },
      { isDisabled: true, name: PAUSE_NAME },
    ],
  };

const RECORDING: Record<
  RecorderPhase,
  {
    hasHint: boolean;
    isBusy: boolean;
    isPaused: boolean;
    isPointing: boolean;
  } | null
> = {
  idle: null,
  paused: { hasHint: false, isBusy: false, isPaused: true, isPointing: false },
  recording: {
    hasHint: true,
    isBusy: false,
    isPaused: false,
    isPointing: true,
  },
  starting: { hasHint: false, isBusy: true, isPaused: false, isPointing: true },
};

const BAR: Record<
  RecorderPhase,
  { isBusy: boolean; isPaused: boolean; others: string[] }
> = {
  idle: { isBusy: false, isPaused: false, others: [] },
  paused: { isBusy: false, isPaused: true, others: [RESUME_NAME, STOP_NAME] },
  recording: { isBusy: false, isPaused: false, others: [STOP_NAME] },
  starting: { isBusy: true, isPaused: false, others: [STOP_NAME] },
};

const PAGE: Record<
  RecorderPhase,
  { isOutlined: boolean; isWaveWaiting: boolean }
> = {
  idle: { isOutlined: false, isWaveWaiting: false },
  paused: { isOutlined: false, isWaveWaiting: false },
  recording: { isOutlined: true, isWaveWaiting: false },
  starting: { isOutlined: false, isWaveWaiting: true },
};

function besidesSession(scope: HTMLElement): string[] {
  return buttonsIn(scope)
    .map(({ name }) => name ?? "")
    .filter((name) => !OPEN_PILL.test(name));
}

function isNamed(name: string): boolean {
  return screen.queryByRole("button", { name }) !== null;
}

describe("the panel's voice place in every phase", () => {
  it.each(RECORDER_PHASES)("while %s", (phase) => {
    render(<VoiceHarness voice={voiceIn(phase).voice} />);

    expect({
      canCopy: isNamed(COPY_ALL_NAME),
      hasHistory: isNamed(SESSIONS_NAME),
      hasSettings: isNamed(SETTINGS_NAME),
      isLive: screen.queryByRole("region", { name: "Recording" }) !== null,
    }).toStrictEqual(PANEL[phase]);
  });
});

describe("the recorder in every phase", () => {
  it.each(RECORDER_PHASES)("while %s", (phase) => {
    render(<VoiceComposer voice={voiceIn(phase).voice} />);
    const recorder = screen.getByRole("group", { name: "Recorder" });

    expect(buttonsIn(recorder)).toStrictEqual(RECORDER[phase]);
  });
});

describe("the recording view in every phase", () => {
  it.each(RECORDER_PHASES)("while %s", (phase) => {
    const { live, voice } = voiceIn(phase);
    render(<VoiceRecording voice={voice} />);
    pointAtButton(live);
    const view = screen.queryByRole("region", { name: "Recording" });

    expect(
      view && {
        hasHint: SPACE.test(view.textContent),
        isBusy: view.getAttribute("aria-busy") === "true",
        isPaused: PAUSED.test(view.textContent),
        isPointing: view.textContent.includes("<button>"),
      }
    ).toStrictEqual(RECORDING[phase]);
  });
});

describe("the voice toggle in every phase", () => {
  it.each(RECORDER_PHASES)("the bar's Session while %s", (phase) => {
    const { container } = render(
      <VoiceToggle
        isPlaceShown={false}
        onOpen={vi.fn<() => void>()}
        place="bar"
        voice={voiceIn(phase).voice}
      />
    );
    const main = screen.getByRole("button", { name: OPEN_PILL });

    expect({
      isBusy: main.getAttribute("aria-busy") === "true",
      isPaused: PAUSED.test(container.textContent),
      others: besidesSession(container),
    }).toStrictEqual(BAR[phase]);
  });

  it.each(RECORDER_PHASES)(
    "the panel's Session tab leaves recording to the place while %s",
    (phase) => {
      const { container } = render(
        <VoiceToggle
          isPlaceShown
          onOpen={vi.fn<() => void>()}
          place="panel"
          voice={voiceIn(phase).voice}
        />
      );

      expect(besidesSession(container)).toStrictEqual([]);
    }
  );
});

describe("the page in every phase", () => {
  it.each(RECORDER_PHASES)("while %s", (phase) => {
    const { live, voice } = voiceIn(phase);
    const { container } = render(<VoicePageLayer voice={voice} />);
    pointAtButton(live);

    expect({
      isOutlined: container.textContent.includes("<button>"),
      isWaveWaiting: container.querySelector("canvas") !== null,
    }).toStrictEqual(PAGE[phase]);
  });
});
