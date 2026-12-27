import { act, cleanup, fireEvent, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { giveElementsSize } from "../../../testing/layer-page";
import {
  voicePassage,
  voiceSession,
} from "../../../voice/testing/voice-fixture";
import { START_NAME } from "../../../voice/view/composer/voice-composer";
import { openPanel, PICK_NAME, RECORDED, showLive } from "../testing/fake-live";
import { NOTES_PAGE, onPage, showNotes } from "../testing/notes-page";
import { SEND_NOTE_NAME, STYLES_NAME } from "./live-note-card";

beforeAll(giveElementsSize);

beforeEach(() => {
  document.body.innerHTML = NOTES_PAGE;
});

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

/** What the recorder reports once it has the notes with these ids. */
function sessionWith(...ids: string[]) {
  return voiceSession({ passages: ids.map((id) => voicePassage(id)) });
}

describe("a site that has not turned notes on", () => {
  it("offers only to record", () => {
    const shown = showLive();
    const panel = openPanel(shown);

    expect(
      within(panel).getByRole("button", { name: START_NAME })
    ).toBeTruthy();
    expect(within(panel).queryByRole("button", { name: PICK_NAME })).toBeNull();
    expect(panel.textContent).not.toMatch(/write/i);
  });
});

describe("writing about an element", () => {
  it("sends what was typed with the element it is about, on Enter", () => {
    const shown = showNotes();
    shown.togglePicking();
    shown.pick("button");
    shown.type("  Make it green ");
    shown.pressKey("Enter");

    expect(shown.actions.write.mock.calls).toStrictEqual([
      [onPage("button"), "Make it green"],
    ]);
    expect(shown.field()).toBeNull();
    expect(shown.layer()).not.toBeNull();
  });

  it("sends nothing for an empty note", () => {
    const shown = showNotes();
    shown.togglePicking();
    shown.pick("button");
    shown.type("   ");
    shown.pressKey("Enter");

    expect(shown.actions.write).not.toHaveBeenCalled();
    expect(shown.button(SEND_NOTE_NAME)).toHaveProperty("disabled", true);
    expect(shown.field()).not.toBeNull();
  });

  it("moves to another element with what was typed", () => {
    const shown = showNotes();
    shown.togglePicking();
    shown.pick("button");
    shown.type("Larger");
    shown.pick("p");
    shown.press(SEND_NOTE_NAME);

    expect(shown.actions.write.mock.calls).toStrictEqual([
      [onPage("p"), "Larger"],
    ]);
  });

  it("starts the next note empty", () => {
    const shown = showNotes();
    shown.togglePicking();
    shown.pick("button");
    shown.type("Larger");
    shown.pressKey("Enter");
    shown.pick("p");

    expect(shown.field()).toHaveProperty("value", "");
    expect(shown.focused()).toBe(shown.field());
  });
});

describe("picking on a live page", () => {
  it("does not run the site's own handler of the element", () => {
    let clicks = 0;
    onPage("button").addEventListener("click", () => {
      clicks += 1;
    });
    const shown = showNotes();
    shown.togglePicking();
    shown.pick("button");

    expect(clicks).toBe(0);
  });
});

describe("leaving a note", () => {
  it("discards it on Escape, then stops picking on the next, and the site hears neither", () => {
    const heard: string[] = [];
    const hear = ({ key }: KeyboardEvent) => {
      heard.push(key);
    };
    document.addEventListener("keydown", hear);
    const shown = showNotes();
    shown.togglePicking();
    shown.pick("button");
    shown.type("Larger");

    shown.pressKey("Escape");
    const afterOne = { field: shown.field(), layer: shown.layer() };
    shown.pressKey("Escape");
    document.removeEventListener("keydown", hear);

    expect(afterOne.field).toBeNull();
    expect(afterOne.layer).not.toBeNull();
    expect(shown.layer()).toBeNull();
    expect(shown.picker()).not.toBeNull();
    expect(shown.actions.write).not.toHaveBeenCalled();
    expect(heard).toStrictEqual([]);
  });

  it("gives the keys back to the site once done", () => {
    const shown = showNotes();
    shown.togglePicking();
    shown.togglePicking();

    const wasLeftAlone = fireEvent.keyDown(document.body, { key: "Escape" });

    expect(wasLeftAlone).toBeTruthy();
  });
});

describe("coming back to a note that was not sent", () => {
  it("keeps what was typed when picking is turned off, for the next time", () => {
    const shown = showNotes();
    shown.togglePicking();
    shown.pick("button");
    shown.type("Larger");
    shown.togglePicking();
    const whileDone = shown.field();
    shown.togglePicking();

    expect(whileDone).toBeNull();
    expect(shown.field()).toHaveProperty("value", "Larger");
  });

  it("keeps what was typed for another element when its own left the page", () => {
    const shown = showNotes();
    shown.togglePicking();
    shown.pick("button");
    shown.type("Larger");
    shown.togglePicking();
    onPage("button").remove();
    shown.togglePicking();
    const reopened = shown.field();
    shown.pick("p");

    expect(reopened).toBeNull();
    expect(shown.field()).toHaveProperty("value", "Larger");
  });
});

const MARKER = /^Note \d/;

/** jsdom lays nothing out: nothing of the page covers anything else. */
function coverNothing(): void {
  Object.defineProperty(document, "elementsFromPoint", {
    configurable: true,
    value: () => [],
  });
}

/** Notes "Larger" on the button and "Per year" on the price, `n1` and `n2` to the recorder. */
function written() {
  const shown = showNotes({}, { isSentToSite: true });
  shown.actions.write.mockReturnValueOnce("n1").mockReturnValueOnce("n2");
  shown.togglePicking();
  shown.pick("button");
  shown.type("Larger");
  shown.pressKey("Enter");
  shown.pick("p");
  shown.type("Per year");
  shown.pressKey("Enter");
  coverNothing();
  return shown;
}

describe("the markers of notes already written", () => {
  it("are marked on the page while picking, and open a new note on their element", () => {
    const shown = written();
    shown.report({ session: sessionWith("n1", "n2") });
    const markers = within(shown.overlay)
      .getAllByRole("button", { name: MARKER })
      .map((marker) => marker.getAttribute("aria-label"));
    shown.press("Note 2: Per year");
    shown.type("In euros");
    shown.pressKey("Enter");

    expect(markers).toStrictEqual(["Note 1: Larger", "Note 2: Per year"]);
    expect(shown.actions.write.mock.lastCall).toStrictEqual([
      onPage("p"),
      "In euros",
    ]);
  });

  it("leave the page with the recording they were in", () => {
    const shown = written();
    shown.report({ session: sessionWith("n1", "n2") });
    shown.report({ session: null });

    expect(
      within(shown.overlay).queryAllByRole("button", { name: MARKER })
    ).toStrictEqual([]);
  });
});

describe("what is said about notes already written", () => {
  it("are called sent only once they are", () => {
    const shown = written();
    shown.report({ session: sessionWith("n1", "n2"), upload: "sending" });
    const sending = shown.overlay.textContent;
    shown.report({ upload: "sent" });

    expect(sending).toContain("Sending to this site’s team");
    expect(sending).not.toContain("Sent to");
    expect(shown.overlay.textContent).toContain("Sent to this site’s team");
  });

  it("say so when the browser could not keep them", () => {
    const shown = written();
    shown.press("Close Retouche panel");
    shown.report({
      problem: "save-failed",
      session: sessionWith("n1", "n2"),
      upload: "sent",
    });

    const alert = within(shown.overlay).getByRole("alert");
    expect(alert.textContent).toContain("Couldn’t save");
  });
});

describe("reading an element's styles", () => {
  it("shows its measured typography, and stays open for the next element", () => {
    const shown = showNotes();
    shown.togglePicking();
    shown.pick("button");
    const closed = within(shown.overlay).queryByRole("list", {
      name: "Typography",
    });
    fireEvent.click(
      within(shown.overlay).getByRole("button", {
        name: new RegExp(`${STYLES_NAME}$`),
      })
    );
    const first = within(shown.overlay).getByRole("list", {
      name: "Typography",
    }).textContent;
    shown.pick("p");

    expect(closed).toBeNull();
    expect(first).toContain("text-sm");
    expect(
      within(shown.overlay).getByRole("list", { name: "Typography" })
    ).toBeTruthy();
  });
});

describe("a browser without a microphone", () => {
  const BLOCKED = { isBlocked: true, problem: "mic-denied" } as const;

  it("can still write, and is told how", () => {
    const shown = showNotes({ ...BLOCKED, sessions: [] });
    const { textContent } = shown.panel;
    shown.togglePicking();
    shown.pick("button");
    shown.type("Larger");
    shown.pressKey("Enter");

    expect(textContent).toMatch(/press the pick button/);
    expect(textContent).not.toMatch(/what you say/i);
    expect(shown.actions.write).toHaveBeenCalledOnce();
  });
});

describe("a recording and a note", () => {
  it("waits for the last words of a recording before a note can be written", () => {
    const shown = showNotes({ isSettling: true, session: RECORDED });

    expect(shown.picker()).toHaveProperty("disabled", true);
  });

  it("gives the page to a recording that starts", () => {
    const shown = showNotes();
    shown.togglePicking();
    act(() => {
      shown.report({ phase: "recording" });
    });

    expect(shown.layer()).toBeNull();
    expect(shown.picker()).toBeNull();
  });
});
