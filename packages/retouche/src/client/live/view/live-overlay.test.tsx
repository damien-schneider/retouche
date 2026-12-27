import { act, cleanup, fireEvent, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { voiceSession } from "../../voice/testing/voice-fixture";
import {
  PAUSE_NAME,
  RECORD_MORE_NAME,
  RESUME_NAME,
  START_NAME,
  STOP_NAME,
} from "../../voice/view/composer/voice-composer";
import { BACK_TO_START_NAME } from "../../voice/view/spots/voice-head";
import { SESSION_NAME } from "../../voice/voice-toggle";
import { OPEN_NAME } from "./live-overlay";
import { RETRY_NAME } from "./panel/upload-status";
import {
  barOf,
  openPanel,
  panelOf,
  PICK_NAME,
  RECORDED,
  SAID,
  showLive,
} from "./testing/fake-live";

const CLOSE_NAME = "Close Retouche panel";
const ATTENTION_NAME = `${SESSION_NAME}: needs attention`;

beforeAll(() => {
  // jsdom lays nothing out, so it has nothing to scroll.
  Object.assign(Element.prototype, { scrollIntoView: () => {} });
});

afterEach(cleanup);

function isShown(panel: HTMLElement): boolean {
  return !panel.hasAttribute("inert");
}

describe("the bar on the page", () => {
  it("opens the panel without turning the microphone on", () => {
    const live = showLive();

    const panel = openPanel(live);

    expect(live.actions.start).not.toHaveBeenCalled();
    expect(
      within(panel).getByRole("button", { name: START_NAME })
    ).toBeTruthy();
  });

  it("opens the panel from its microphone too, still without listening", () => {
    const live = showLive();

    fireEvent.click(
      within(barOf(live.overlay)).getByRole("button", { name: SESSION_NAME })
    );

    expect(isShown(panelOf(live.overlay))).toBeTruthy();
    expect(live.actions.start).not.toHaveBeenCalled();
  });

  it.each([
    { reported: { upload: "failed" }, state: "an upload failed" },
    { reported: { problem: "save-failed" }, state: "a save failed" },
    {
      reported: { listener: { kind: "off", problem: "gone" } },
      state: "the connection was lost",
    },
  ] as const)("asks for attention once $state", ({ reported }) => {
    const { overlay, report } = showLive();
    const bar = within(barOf(overlay));
    const before = bar.queryByRole("button", { name: ATTENTION_NAME });

    report(reported);

    expect(before).toBeNull();
    expect(bar.getByRole("button", { name: ATTENTION_NAME })).toBeTruthy();
  });

  it("stops picking an element while a recording holds the page", () => {
    const live = showLive({}, { hasNotes: true });
    const bar = within(barOf(live.overlay));
    const before = bar.queryByRole("button", { name: PICK_NAME });

    live.report({ phase: "recording" });

    expect(before).not.toBeNull();
    expect(bar.queryByRole("button", { name: PICK_NAME })).toBeNull();
  });
});

describe("the focus", () => {
  it("moves into the panel, and back to the bar on Escape", () => {
    const live = showLive();

    const panel = openPanel(live);
    const inside = live.focused();
    fireEvent.keyDown(within(panel).getByRole("button", { name: CLOSE_NAME }), {
      key: "Escape",
    });

    expect(panel.contains(inside)).toBeTruthy();
    expect(isShown(panel)).toBeFalsy();
    expect(live.focused()).toBe(
      within(barOf(live.overlay)).getByRole("button", { name: OPEN_NAME })
    );
  });

  it("stays in the page when a reload brings a paused recording back", () => {
    const field = document.createElement("input");
    document.body.append(field);
    field.focus();

    showLive({ phase: "paused", problem: "interrupted" });

    expect(document.activeElement).toBe(field);
    field.remove();
  });
});

describe("a recording under way", () => {
  it("shows the words as they are heard, with pause and stop at hand", () => {
    const live = showLive({ phase: "recording" });
    const panel = openPanel(live);

    act(() => {
      live.hear({ interim: "make it bigger" });
    });
    fireEvent.click(within(panel).getByRole("button", { name: PAUSE_NAME }));

    expect(panel.textContent).toContain("make it bigger");
    expect(live.actions.pause).toHaveBeenCalledOnce();
  });

  it("outlines what is pointed at only while it listens", () => {
    const button = document.createElement("button");
    document.body.append(button);
    const { hear, overlay, report } = showLive({ phase: "recording" });

    act(() => {
      hear({ pointed: button });
    });
    const whileRecording = overlay.textContent;
    report({ phase: "paused" });

    expect(whileRecording).toContain("<button>");
    expect(overlay.textContent).not.toContain("<button>");
    button.remove();
  });

  it("offers to resume after a pause, and says why it stopped", () => {
    const live = showLive({ phase: "paused", problem: "interrupted" });
    const panel = openPanel(live);

    fireEvent.click(within(panel).getByRole("button", { name: RESUME_NAME }));

    expect(within(panel).getByRole("alert").textContent).toContain(
      "reloaded while you were recording"
    );
    expect(live.actions.resume).toHaveBeenCalledOnce();
  });

  it("opens the panel on what was said once stopped", () => {
    const live = showLive({ phase: "recording" });

    fireEvent.click(
      within(barOf(live.overlay)).getByRole("button", { name: STOP_NAME })
    );
    live.report({ phase: "idle", session: RECORDED });

    const panel = panelOf(live.overlay);
    expect(live.actions.stop).toHaveBeenCalledOnce();
    expect(isShown(panel)).toBeTruthy();
    expect(within(panel).getByText(SAID)).toBeTruthy();
  });
});

describe("the panel before a recording", () => {
  it("says before a first recording what is kept, and for how long", () => {
    const text = openPanel(showLive()).textContent;

    expect(text).toMatch(/What you say/);
    expect(text).not.toMatch(/write/);
    expect(text).toMatch(/Screenshots, without what’s typed in fields/);
    expect(text).toMatch(/Kept in this browser for 7 days/);
  });

  it("says that writing is a way to ask where it is", () => {
    const panel = openPanel(showLive({}, { hasNotes: true }));

    expect(panel.textContent).toMatch(/What you say or write/);
  });

  it("never says a session stays in the browser when the site gets it", () => {
    const text = openPanel(showLive({}, { isSentToSite: true })).textContent;

    expect(text).toMatch(/Goes to this site’s team/);
    expect(text).not.toMatch(/Kept in this browser/);
  });

  it("explains why recording can’t work where the browser has no recognition", () => {
    const panel = openPanel(
      showLive({ isBlocked: true, problem: "unsupported" })
    );
    const start = within(panel).getByRole("button", { name: START_NAME });
    const reason = within(panel).getByRole("alert");

    expect(start).toHaveProperty("disabled", true);
    expect(start.getAttribute("aria-describedby")).toBe(reason.id);
    expect(reason.textContent).toMatch(/Chrome, Edge or Safari/);
  });
});

describe("the panel after a recording", () => {
  it("adds to a session that has words, instead of starting over it", () => {
    const live = showLive({ session: RECORDED });

    fireEvent.click(
      within(openPanel(live)).getByRole("button", { name: RECORD_MORE_NAME })
    );

    expect(live.actions.resume).toHaveBeenCalledOnce();
    expect(live.actions.start).not.toHaveBeenCalled();
  });

  it("goes back to an empty session, for another one", () => {
    const live = showLive({ session: RECORDED });

    fireEvent.click(
      within(openPanel(live)).getByRole("button", { name: BACK_TO_START_NAME })
    );

    expect(live.actions.newSession).toHaveBeenCalledOnce();
  });

  it("says what to check when nothing was heard", () => {
    const panel = openPanel(
      showLive({ session: voiceSession(), upload: "sent" })
    );

    expect(panel.textContent).toContain("Nothing was heard");
    expect(panel.textContent).toContain("language under Listening");
    expect(panel.textContent).not.toContain("Sent to");
    expect(
      within(panel).getByRole("button", { name: START_NAME })
    ).toBeTruthy();
  });
});

describe("the panel when nothing was heard", () => {
  it("offers no language to pick where the route hears any", () => {
    const panel = openPanel(
      showLive({ language: null, session: voiceSession() })
    );

    expect(
      within(panel).queryByRole("button", { name: /^Listening/ })
    ).toBeNull();
    expect(panel.textContent).toContain("Nothing was heard");
    expect(panel.textContent).not.toContain("Listening");
  });

  it("keeps waiting for the last words before it says nothing was heard", () => {
    const panel = openPanel(
      showLive({ isSettling: true, session: voiceSession() })
    );

    expect(panel.textContent).toContain("Writing down your last words");
    expect(panel.textContent).not.toContain("Nothing was heard");
  });

  it("opens the screenshot of what was pointed at", async () => {
    const live = showLive({ session: RECORDED });
    const panel = openPanel(live);

    fireEvent.click(await within(panel).findByRole("button", { name: /Save/ }));

    expect(
      within(live.overlay).getByRole("dialog", { name: "Screenshot" })
    ).toBeTruthy();
  });
});

describe("a recording sent to the site", () => {
  it("offers a retry, and says it is safe, when it can’t be sent", () => {
    const live = showLive(
      { session: RECORDED, upload: "failed" },
      { isSentToSite: true }
    );
    const panel = openPanel(live);

    fireEvent.click(within(panel).getByRole("button", { name: RETRY_NAME }));

    expect(panel.textContent).toContain("still saved in this browser");
    expect(live.actions.retry).toHaveBeenCalledOnce();
  });

  it("says when it arrived", () => {
    const panel = openPanel(
      showLive({ session: RECORDED, upload: "sent" }, { isSentToSite: true })
    );

    expect(panel.textContent).toContain("Sent to this site’s team");
    expect(
      within(panel).queryByRole("button", { name: RETRY_NAME })
    ).toBeNull();
  });
});

describe("the page behind the overlay", () => {
  it("never hears what is typed in the overlay", () => {
    const onKeyDown = vi.fn<(event: KeyboardEvent) => void>();
    document.addEventListener("keydown", onKeyDown);
    const panel = openPanel(showLive());

    fireEvent.keyDown(within(panel).getByRole("button", { name: CLOSE_NAME }), {
      key: "k",
    });

    expect(onKeyDown).not.toHaveBeenCalled();
    document.removeEventListener("keydown", onKeyDown);
  });
});
