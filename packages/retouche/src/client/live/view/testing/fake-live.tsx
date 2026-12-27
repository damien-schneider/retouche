import { fireEvent, render, within } from "@testing-library/react";
import { type Mock, vi } from "vitest";

import type { VoiceSessionSummary } from "../../../../protocol";
import { UNNAMED } from "../../../picker/element/element-naming";
import {
  fakeVoice,
  voiceMoment,
  voicePassage,
  voiceSession,
  voiceShot,
} from "../../../voice/testing/voice-fixture";
import type { VoiceLive } from "../../../voice/voice";
import type { Live, LiveActions } from "../../live";
import { LiveOverlay, OPEN_NAME } from "../live-overlay";

export const PICK_NAME = "Pick an element";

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
  overrides: Partial<VoiceSessionSummary> = {}
): VoiceSessionSummary {
  return {
    id,
    itemCount: 1,
    label: `Session ${id}`,
    page: "/",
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
    newSession: vi.fn<LiveActions["newSession"]>(),
    openSession: vi.fn<LiveActions["openSession"]>().mockResolvedValue("found"),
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

export interface ShownLive {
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
  // Whether the panel is open outlives a reload, so the test before would open this one.
  sessionStorage.clear();
  const actions = fakeActions();
  const { live: hear, voice } = fakeVoice();
  let live: Live = {
    actions,
    feed: voice.feed,
    isBlocked: false,
    isSettling: false,
    language: "en-US",
    listener: { kind: "off", problem: null },
    naming: UNNAMED,
    phase: "idle",
    problem: null,
    recordStarts: 0,
    session: null,
    sessions: [],
    shotUrls: new Map([["shot1", "blob:shot"]]),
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
    within(barOf(overlay)).getByRole("button", { name: OPEN_NAME })
  );
  return panelOf(overlay);
}

/** Both the bar and the panel stay in the document, and hold some of the same buttons. */
export function barOf(overlay: HTMLElement): HTMLElement {
  return within(overlay).getByRole("toolbar", { name: "Retouche" });
}

export function panelOf(overlay: HTMLElement): HTMLElement {
  return within(overlay).getByRole("complementary", { name: "Retouche panel" });
}
