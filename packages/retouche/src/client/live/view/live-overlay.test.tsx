import { act, cleanup, fireEvent, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { voiceSession } from "../../voice/testing/voice-fixture";
import { LANGUAGE_NAME } from "../../voice/view/settings/language-select";
import {
  BAR_NAME,
  OPEN_ATTENTION_NAME,
  OPEN_NAME,
  PAUSE_NAME,
  RESUME_NAME,
  STOP_NAME,
} from "./live-dock";
import {
  CLOSE_NAME,
  NEW_RECORDING_NAME,
  PANEL_NAME,
  RECORD_MORE_NAME,
  RECORD_NAME,
} from "./panel/live-panel";
import { RETRY_NAME } from "./panel/upload-status";
import { openPanel, RECORDED, SAID, showLive } from "./testing/fake-live";

beforeAll(() => {
  // jsdom lays nothing out, so it has nothing to scroll.
  Object.assign(Element.prototype, { scrollIntoView: () => {} });
});

afterEach(cleanup);

describe("the button on the page", () => {
  it("opens the panel without turning the microphone on", () => {
    const live = showLive();

    const panel = openPanel(live);

    expect(live.actions.start).not.toHaveBeenCalled();
    expect(
      within(panel).getByRole("button", { name: RECORD_NAME })
    ).toBeTruthy();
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
    const before = within(overlay).queryByRole("button", {
      name: OPEN_ATTENTION_NAME,
    });

    report(reported);

    expect(before).toBeNull();
    expect(
      within(overlay).getByRole("button", { name: OPEN_ATTENTION_NAME })
    ).toBeTruthy();
  });
});

describe("the focus", () => {
  it("moves into the panel, and back to the button on Escape", () => {
    const live = showLive();

    const panel = openPanel(live);
    const inside = live.focused();
    fireEvent.keyDown(within(panel).getByRole("button", { name: CLOSE_NAME }), {
      key: "Escape",
    });

    expect(panel.contains(inside)).toBeTruthy();
    expect(within(live.overlay).queryByRole("dialog")).toBeNull();
    expect(live.focused()).toBe(
      within(live.overlay).getByRole("button", { name: OPEN_NAME })
    );
  });

  it("never lands on a control of the recorder, which a Space would press", () => {
    const live = showLive();
    openPanel(live);

    live.report({ phase: "recording" });

    expect(live.focused()).toBe(
      within(live.overlay).getByRole("group", { name: BAR_NAME })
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
    const { actions, hear, overlay } = showLive({ phase: "recording" });

    act(() => {
      hear({ interim: "make it bigger" });
    });
    fireEvent.click(within(overlay).getByRole("button", { name: PAUSE_NAME }));

    expect(within(overlay).getByText("make it bigger")).toBeTruthy();
    expect(actions.pause).toHaveBeenCalledOnce();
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
    const { actions, overlay } = showLive({
      phase: "paused",
      problem: "interrupted",
    });

    fireEvent.click(within(overlay).getByRole("button", { name: RESUME_NAME }));

    expect(within(overlay).getByRole("alert").textContent).toContain(
      "reloaded while you were recording"
    );
    expect(actions.resume).toHaveBeenCalledOnce();
  });

  it("opens the panel on what was said once stopped", () => {
    const live = showLive({ phase: "recording" });

    fireEvent.click(
      within(live.overlay).getByRole("button", { name: STOP_NAME })
    );
    live.report({ phase: "idle", session: RECORDED });

    const panel = within(live.overlay).getByRole("dialog", {
      name: PANEL_NAME,
    });
    expect(live.actions.stop).toHaveBeenCalledOnce();
    expect(within(panel).getByText(SAID)).toBeTruthy();
  });
});

describe("the panel before a recording", () => {
  it("says before a first recording what is kept, and for how long", () => {
    const text = openPanel(showLive()).textContent;

    expect(text).toMatch(/voice/);
    expect(text).toMatch(/screenshots of the page/);
    expect(text).toMatch(/typed in fields/);
    expect(text).toMatch(/7 days unless you send it/);
  });

  it("never says a recording stays in the browser when the site gets it", () => {
    const live = showLive({}, { isSentToSite: true });

    const text = openPanel(live).textContent;

    expect(text).toMatch(/goes to this site’s team as you talk/);
    expect(text).not.toMatch(/unless you send it/);
  });

  it("explains why Record can’t work where the browser has no recognition", () => {
    const panel = openPanel(
      showLive({ isBlocked: true, problem: "unsupported" })
    );
    const record = within(panel).getByRole("button", { name: RECORD_NAME });
    const reason = within(panel).getByRole("alert");

    expect(record).toHaveProperty("disabled", true);
    expect(record.getAttribute("aria-describedby")).toBe(reason.id);
    expect(reason.textContent).toMatch(/Chrome, Edge or Safari/);
  });
});

describe("the panel after a recording", () => {
  it("adds to a recording that has words, instead of starting over it", () => {
    const live = showLive({ session: RECORDED });

    fireEvent.click(
      within(openPanel(live)).getByRole("button", { name: RECORD_MORE_NAME })
    );

    expect(live.actions.resume).toHaveBeenCalledOnce();
    expect(live.actions.start).not.toHaveBeenCalled();
  });

  it("starts another recording beside the one that is open", () => {
    const live = showLive({ session: RECORDED });

    fireEvent.click(
      within(openPanel(live)).getByRole("button", { name: NEW_RECORDING_NAME })
    );

    expect(live.actions.start).toHaveBeenCalledOnce();
    expect(live.actions.resume).not.toHaveBeenCalled();
  });

  it("says what to check when nothing was heard", () => {
    const panel = openPanel(
      showLive({ session: voiceSession(), upload: "sent" })
    );

    expect(panel.textContent).toContain("Nothing was heard");
    expect(panel.textContent).not.toContain("Sent to");
    expect(
      within(panel).getByRole("button", { name: RECORD_NAME })
    ).toBeTruthy();
  });

  it("offers no language to pick where the route hears any", () => {
    const panel = openPanel(
      showLive({ language: null, session: voiceSession() })
    );

    expect(within(panel).queryByText(LANGUAGE_NAME)).toBeNull();
    expect(panel.textContent).toContain("Nothing was heard");
    expect(panel.textContent).not.toContain("language below");
  });

  it("keeps waiting for the last words before it says nothing was heard", () => {
    const panel = openPanel(
      showLive({ isSettling: true, session: voiceSession() })
    );

    expect(panel.textContent).toContain("Writing down your last words");
    expect(panel.textContent).not.toContain("Nothing was heard");
  });

  it("opens the screenshot of what was pointed at", async () => {
    const panel = openPanel(showLive({ session: RECORDED }));

    fireEvent.click(await within(panel).findByRole("button", { name: /Save/ }));

    expect(
      within(panel).getByRole("dialog", { name: "Screenshot" })
    ).toBeTruthy();
  });
});

describe("a recording sent to the site", () => {
  it("offers a retry, and says the recording is safe, when it can’t be sent", () => {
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
