import { fireEvent, render, within } from "@testing-library/react";
import { type Mock, vi } from "vitest";

import {
  fakeVoice,
  voiceMoment,
  voicePassage,
  voiceSession,
  voiceShot,
} from "../../../voice/testing/voice-fixture";
import type { VoiceLive } from "../../../voice/voice";
import type { Live, LiveActions, LiveSummary } from "../../live";
import { OPEN_NAME } from "../live-dock";
import { LiveOverlay } from "../live-overlay";
import { PANEL_NAME } from "../panel/live-panel";

type FakeLiveActions = {
  [Name in keyof LiveActions]: Mock<LiveActions[Name]>;
};

export const SAID = "This button should be bigger";

export const RECORDED = voiceSession({
  moments: [voiceMoment("m1", { shotId: "shot1" })],
  passages: [voicePassage("p1", { momentIds: ["m1"], text: SAID })],
  shots: [voiceShot("shot1")],
});

export function liveSummary(
  id: string,
  overrides: Partial<LiveSummary> = {}
): LiveSummary {
  return {
    id,
    isRecording: false,
    label: `Recording ${id}`,
    page: "/",
    passages: 1,
    recordedMs: 12_000,
    startedAt: Date.UTC(2025, 0, 1, 9),
    ...overrides,
  };
}

function fakeActions(): FakeLiveActions {
  return {
    connect: vi.fn<LiveActions["connect"]>().mockResolvedValue(),
    disconnect: vi.fn<LiveActions["disconnect"]>(),
    download: vi.fn<LiveActions["download"]>().mockResolvedValue(),
    loadShot: vi.fn<LiveActions["loadShot"]>().mockResolvedValue("blob:shot"),
    pause: vi.fn<LiveActions["pause"]>(),
    readCode: vi
      .fn<LiveActions["readCode"]>()
      .mockResolvedValue({ places: null }),
    remove: vi.fn<LiveActions["remove"]>().mockResolvedValue(),
    resume: vi.fn<LiveActions["resume"]>(),
    retry: vi.fn<LiveActions["retry"]>(),
    setLanguage: vi.fn<LiveActions["setLanguage"]>(),
    start: vi.fn<LiveActions["start"]>(),
    stop: vi.fn<LiveActions["stop"]>(),
    write: vi.fn<LiveActions["write"]>(),
  };
}

type LiveState = Partial<Omit<Live, "actions" | "feed">>;

interface ShownLive {
  actions: FakeLiveActions;
  /** What has the focus inside the overlay. */
  focused: () => Element | null;
  hear: (next: Partial<VoiceLive>) => void;
  overlay: HTMLElement;
  /** What the recorder reports next, on top of what it reported last. */
  report: (next: LiveState) => void;
}

function overlayIn(host: Element | undefined): HTMLElement {
  const root = host?.shadowRoot?.querySelector(".dt");
  if (!(root instanceof HTMLElement)) {
    throw new TypeError("The overlay is not mounted");
  }
  return root;
}

/** The overlay over a recorder a test speaks for. */
export function showLive(
  first: LiveState = {},
  { hasNotes = false, isSentToSite = false } = {}
): ShownLive {
  const actions = fakeActions();
  const { live: hear, voice } = fakeVoice();
  let live: Live = {
    actions,
    feed: voice.feed,
    isBlocked: false,
    isSettling: false,
    language: "en-US",
    listener: { kind: "off", problem: null },
    phase: "idle",
    problem: null,
    session: null,
    sessions: [],
    upload: null,
    ...first,
  };
  const place = () => (
    <LiveOverlay hasNotes={hasNotes} isSentToSite={isSentToSite} live={live} />
  );
  const { rerender } = render(place());
  const host = [...document.querySelectorAll("[data-retouche]")].at(-1);
  return {
    actions,
    focused: () => host?.shadowRoot?.activeElement ?? null,
    hear,
    overlay: overlayIn(host),
    report: (next) => {
      live = { ...live, ...next };
      rerender(place());
    },
  };
}

/** The panel of the same overlay, opened the way its reader opens it. */
export function openPanel({ overlay }: ShownLive): HTMLElement {
  fireEvent.click(
    within(overlay).getByRole("button", { name: new RegExp(`^${OPEN_NAME}`) })
  );
  return within(overlay).getByRole("dialog", { name: PANEL_NAME });
}
