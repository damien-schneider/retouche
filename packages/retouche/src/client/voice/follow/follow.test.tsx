import "../../../instrument";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  ENDPOINTS,
  RETOUCHE_VERSION,
  STATUS_MARKER,
  type VoiceSession,
} from "../../../protocol";
import type { VoiceFollow } from "../../../voice/follow-cards";
import type { DevRouteState, RefreshRoute } from "../../route/use-dev-route";
import { captureClipboard, focusedIn } from "../../testing/layer-page";
import { UNDO_NAME } from "../feedback/feedback-card";
import { storeSession } from "../session/sync/voice-storage";
import { setUpVoicePage, wait } from "../session/testing/voice-page";
import {
  voiceFeedback,
  voicePassage,
  voiceSession,
} from "../testing/voice-fixture";
import { useVoice } from "../use-voice";
import { START_NAME } from "../view/composer/voice-composer";
import { COPY_LEFT_NAME } from "../view/session-actions";
import { AGENT_NAME } from "../view/settings/agent/agent-choice";
import { VoiceHarness } from "../view/testing/voice-harness";
import { CONTEXT_NAME } from "./follow-context";
import { UNDO_ASKED_NAME } from "./follow-status";
import {
  COPY_PROMPT_NAME,
  FAST_NAME,
  FOLLOWING_NAME,
  PREVIEW_NAME,
  PROMPT_PREVIEW_NAME,
  WAITING_NAME,
} from "./follow-tray";

const route = setUpVoicePage();

const FOLLOWABLE: DevRouteState = {
  kind: "ready",
  status: {
    agents: [
      {
        id: "claude",
        hasSettings: false,
        kind: "command",
        name: "Claude Code",
        state: "ready",
      },
    ],
    catalog: [],
    editor: "vscode",
    follow: { command: "node retouche", project: "app" },
    isListing: false,
    marker: STATUS_MARKER,
    transcribers: [],
    version: RETOUCHE_VERSION,
  },
};

const APPLIED_NOTE = "Save now uses the primary variant";

const REVIEWED = voiceSession({
  feedback: [
    voiceFeedback("f1", { title: "Make Save primary" }),
    voiceFeedback("f2", { title: "Tighten the price" }),
  ],
  id: "session-7",
  passages: [voicePassage("p1")],
});

const APPLIED_F1: VoiceFollow = {
  cards: { f1: { note: APPLIED_NOTE, state: "applied" } },
  isFast: false,
  isFollowing: false,
};

function VoicePlace() {
  const voice = useVoice({
    components: [],
    isOffered: true,
    isShown: true,
    refreshRoute: vi.fn<RefreshRoute>(),
    route: FOLLOWABLE,
  });
  return <VoiceHarness voice={voice} />;
}

async function showPlace(session: VoiceSession | null = null): Promise<void> {
  if (session) {
    route.server().sessions.set(session.id, session);
    storeSession({
      beatAt: Date.now(),
      elapsedMs: 0,
      id: session.id,
      isRecording: false,
    });
  }
  render(<VoicePlace />);
  await wait(50);
}

async function showWriterTray(
  session: VoiceSession | null = null
): Promise<void> {
  await showPlace(session);
  fireEvent.click(
    screen.getByRole("button", { name: new RegExp(`^${AGENT_NAME}`, "u") })
  );
}

function cardTitled(title: string): HTMLElement {
  const heading = screen.getByRole("heading", { name: title });
  const card = heading.closest("article");
  if (!card) {
    throw new Error(`No card is titled "${title}"`);
  }
  return card;
}

describe("following a session from the developer's coding agent", () => {
  it("offers the prompt that runs the next command before recording, then waits for the agent", async () => {
    const writeText = captureClipboard();
    await showWriterTray();

    expect(screen.getByRole("button", { name: START_NAME })).toBeTruthy();
    expect(screen.queryByText(WAITING_NAME)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: COPY_PROMPT_NAME }));

    await wait(50);

    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining("node retouche next --project app")
    );
    expect(screen.getByText(WAITING_NAME)).toBeTruthy();
  });

  it("does not wait for an agent when the prompt never reached the clipboard", async () => {
    captureClipboard().mockRejectedValue(new Error("Denied"));
    await showWriterTray();
    fireEvent.click(screen.getByRole("button", { name: COPY_PROMPT_NAME }));
    await wait(50);

    expect(screen.getByRole("button", { name: "Copy failed" })).toBeTruthy();
    expect(screen.queryByText(WAITING_NAME)).toBeNull();
  });

  it("previews exactly what Copy prompt copies", async () => {
    const writeText = captureClipboard();
    await showWriterTray();
    fireEvent.click(screen.getByText(PREVIEW_NAME));

    fireEvent.click(screen.getByRole("button", { name: COPY_PROMPT_NAME }));
    await wait(50);

    expect(writeText).toHaveBeenLastCalledWith(
      screen.getByLabelText(PROMPT_PREVIEW_NAME).textContent
    );
  });

  it("marks the agent as following once it called in, and stops offering the prompt", async () => {
    await showWriterTray();
    fireEvent.click(screen.getByRole("button", { name: COPY_PROMPT_NAME }));

    route.server().follow = { cards: {}, isFast: false, isFollowing: true };
    await wait(2100);

    expect(screen.getByText(FOLLOWING_NAME)).toBeTruthy();
    expect(screen.queryByText(WAITING_NAME)).toBeNull();
    expect(screen.queryByRole("button", { name: COPY_PROMPT_NAME })).toBeNull();
  });
});

describe("showing whether the agent still follows", () => {
  it("offers the prompt again once the agent is gone", async () => {
    route.server().follow = { cards: {}, isFast: false, isFollowing: true };
    await showWriterTray();

    route.server().follow = { cards: {}, isFast: false, isFollowing: false };
    await wait(2100);

    expect(screen.queryByText(FOLLOWING_NAME)).toBeNull();
    expect(screen.getByRole("button", { name: COPY_PROMPT_NAME })).toBeTruthy();
  });

  it("keeps showing who follows while a session runs", async () => {
    route.server().follow = {
      cards: { f1: { note: null, state: "working" } },
      isFast: false,
      isFollowing: true,
    };
    await showWriterTray(
      voiceSession({
        feedback: [voiceFeedback("f1")],
        passages: [voicePassage("p1")],
      })
    );

    expect(screen.getByText(FOLLOWING_NAME)).toBeTruthy();
  });
});

describe("choosing what the following agent gets", () => {
  it("goes back to the mode the server kept when the switch can't be saved", async () => {
    await showWriterTray();
    route.server().goDown();
    const fast = screen.getByRole("button", { name: FAST_NAME });
    fireEvent.click(fast);
    expect(fast.getAttribute("aria-pressed")).toBe("true");
    await wait(100);

    expect(fast.getAttribute("aria-pressed")).toBe("false");
  });

  it("switches the agent to fast mode", async () => {
    route.server().follow = { cards: {}, isFast: false, isFollowing: true };
    await showWriterTray();
    fireEvent.click(screen.getByRole("button", { name: FAST_NAME }));
    await wait(2100);

    expect(route.server().follow.isFast).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: FAST_NAME })
        .getAttribute("aria-pressed")
    ).toBe("true");
  });
});

describe("adding context for the agent to the prompt", () => {
  const CONTEXT = "For every feedback, create a work item in the factory";

  it("copies what the developer adds, and keeps it for the next session", async () => {
    const writeText = captureClipboard();
    await showWriterTray();
    fireEvent.click(screen.getByText(PREVIEW_NAME));
    fireEvent.change(screen.getByRole("textbox", { name: CONTEXT_NAME }), {
      target: { value: CONTEXT },
    });
    fireEvent.click(screen.getByRole("button", { name: COPY_PROMPT_NAME }));
    await wait(50);

    expect(writeText).toHaveBeenLastCalledWith(
      expect.stringContaining(CONTEXT)
    );

    cleanup();
    await showWriterTray();
    fireEvent.click(screen.getByText(PREVIEW_NAME));

    expect(screen.getByRole("textbox", { name: CONTEXT_NAME })).toHaveProperty(
      "value",
      CONTEXT
    );
  });

  it("copies the prompt alone while nothing is added", async () => {
    const writeText = captureClipboard();
    await showWriterTray();
    fireEvent.click(screen.getByText(PREVIEW_NAME));
    const alone = screen.getByLabelText(PROMPT_PREVIEW_NAME).textContent;

    fireEvent.change(screen.getByRole("textbox", { name: CONTEXT_NAME }), {
      target: { value: "   " },
    });
    fireEvent.click(screen.getByRole("button", { name: COPY_PROMPT_NAME }));
    await wait(50);

    expect(writeText).toHaveBeenLastCalledWith(alone);
  });
});

describe("the cards a following agent works on", () => {
  it("shows what the agent applied, and asks it to undo", async () => {
    route.server().follow = APPLIED_F1;
    await showPlace(REVIEWED);
    const card = cardTitled("Make Save primary");
    expect(within(card).getByText(APPLIED_NOTE)).toBeTruthy();

    fireEvent.click(within(card).getByRole("button", { name: UNDO_NAME }));
    await wait(50);

    const posted = route
      .server()
      .calls.filter(({ path }) => path === ENDPOINTS.voiceSession)
      .map(({ body }) => body);
    expect(posted).toContainEqual(
      expect.objectContaining({ feedbackId: "f1", kind: "undo" })
    );
    const asked = cardTitled("Make Save primary");
    expect(within(asked).getByText(UNDO_ASKED_NAME)).toBeTruthy();
    expect(within(asked).queryByRole("button", { name: UNDO_NAME })).toBeNull();
  });

  it("keeps the keyboard on the card once the undo button is gone", async () => {
    route.server().follow = APPLIED_F1;
    await showPlace(REVIEWED);
    const card = cardTitled("Make Save primary");
    const undo = within(card).getByRole("button", { name: UNDO_NAME });
    undo.focus();
    fireEvent.click(undo);
    await wait(50);

    expect(
      card.contains(focusedIn(card) ?? document.activeElement)
    ).toBeTruthy();
  });

  it("copies only the feedback the agent has not applied", async () => {
    const writeText = captureClipboard();
    route.server().follow = APPLIED_F1;
    await showPlace(REVIEWED);

    fireEvent.click(screen.getByRole("button", { name: COPY_LEFT_NAME }));

    await wait(50);

    expect(writeText).toHaveBeenCalledOnce();
    const copied = writeText.mock.calls[0]?.[0] ?? "";
    expect(copied).toContain("Tighten the price");
    expect(copied).not.toContain("Make Save primary");
  });
});
