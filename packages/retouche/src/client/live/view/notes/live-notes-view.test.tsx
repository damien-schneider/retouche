import { act, cleanup, fireEvent, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { clickOn, giveElementsSize } from "../../../testing/layer-page";
import {
  voicePassage,
  voiceSession,
} from "../../../voice/testing/voice-fixture";
import { OPEN_NAME } from "../live-dock";
import { LIVE_HINTS } from "../live-problem";
import { RECORD_NAME, WRITE_NAME } from "../panel/live-panel";
import { openPanel, RECORDED, showLive } from "../testing/fake-live";
import { SEND_NOTE_NAME, STYLES_NAME } from "./live-note-card";
import { DONE_NAME } from "./picking-bar";

type FirstState = Parameters<typeof showLive>[0];

beforeAll(giveElementsSize);

beforeEach(() => {
  document.body.innerHTML =
    '<main><button class="text-sm">Subscribe</button><p>$20 a month</p></main>';
});

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

function onPage(selector: string): Element {
  const element = document.querySelector(`main ${selector}`);
  if (element === null) {
    throw new Error(`The page has no ${selector}`);
  }
  return element;
}

/** The overlay with notes on, its panel open. */
function showNotes(
  first: FirstState = {},
  options: { isSentToSite?: boolean } = {}
) {
  const shown = showLive(first, { hasNotes: true, ...options });
  const panel = openPanel(shown);
  const { overlay } = shown;
  const button = (name: string) =>
    within(overlay).queryByRole("button", { name });
  const press = (name: string) => {
    fireEvent.click(within(overlay).getByRole("button", { name }));
  };
  const layer = () => within(overlay).queryByRole("application");
  const field = () => within(overlay).queryByRole("textbox", { name: "Note" });
  return {
    ...shown,
    button,
    field,
    layer,
    panel,
    pick: (selector: string) => {
      const over = layer();
      if (over === null) {
        throw new Error("Nothing is being picked");
      }
      clickOn(over, onPage(selector));
    },
    press,
    pressKey: (key: string) =>
      fireEvent.keyDown(field() ?? document.body, { key }),
    type: (text: string) => {
      fireEvent.change(within(overlay).getByRole("textbox", { name: "Note" }), {
        target: { value: text },
      });
    },
  };
}

/** What the recorder reports once it has the notes with these ids. */
function sessionWith(...ids: string[]) {
  return voiceSession({ passages: ids.map((id) => voicePassage(id)) });
}

describe("a site that has not turned notes on", () => {
  it("offers only to record", () => {
    const shown = showLive();
    const panel = openPanel(shown);

    expect(
      within(panel).getByRole("button", { name: RECORD_NAME })
    ).toBeTruthy();
    expect(
      within(panel).queryByRole("button", { name: WRITE_NAME })
    ).toBeNull();
    expect(panel.textContent).not.toContain(WRITE_NAME);
  });
});

describe("writing about an element", () => {
  it("sends what was typed with the element it is about, on Enter", () => {
    const shown = showNotes();
    shown.press(WRITE_NAME);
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
    shown.press(WRITE_NAME);
    shown.pick("button");
    shown.type("   ");
    shown.pressKey("Enter");

    expect(shown.actions.write).not.toHaveBeenCalled();
    expect(shown.button(SEND_NOTE_NAME)).toHaveProperty("disabled", true);
    expect(shown.field()).not.toBeNull();
  });

  it("moves to another element with what was typed", () => {
    const shown = showNotes();
    shown.press(WRITE_NAME);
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
    shown.press(WRITE_NAME);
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
    shown.press(WRITE_NAME);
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
    shown.press(WRITE_NAME);
    shown.pick("button");
    shown.type("Larger");

    shown.pressKey("Escape");
    const afterOne = { field: shown.field(), layer: shown.layer() };
    shown.pressKey("Escape");
    document.removeEventListener("keydown", hear);

    expect(afterOne.field).toBeNull();
    expect(afterOne.layer).not.toBeNull();
    expect(shown.layer()).toBeNull();
    expect(shown.button(WRITE_NAME)).not.toBeNull();
    expect(shown.actions.write).not.toHaveBeenCalled();
    expect(heard).toStrictEqual([]);
  });

  it("gives the keys back to the site once done", () => {
    const shown = showNotes();
    shown.press(WRITE_NAME);
    shown.press(DONE_NAME);

    const wasLeftAlone = fireEvent.keyDown(document.body, { key: "Escape" });

    expect(wasLeftAlone).toBeTruthy();
  });
});

describe("coming back to a note that was not sent", () => {
  it("keeps what was typed when Done is pressed, for the next time", () => {
    const shown = showNotes();
    shown.press(WRITE_NAME);
    shown.pick("button");
    shown.type("Larger");
    shown.press(DONE_NAME);
    const whileDone = shown.field();
    shown.press(WRITE_NAME);

    expect(whileDone).toBeNull();
    expect(shown.field()).toHaveProperty("value", "Larger");
  });

  it("keeps what was typed for another element when its own left the page", () => {
    const shown = showNotes();
    shown.press(WRITE_NAME);
    shown.pick("button");
    shown.type("Larger");
    shown.press(DONE_NAME);
    onPage("button").remove();
    shown.press(WRITE_NAME);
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
  shown.press(WRITE_NAME);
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
    shown.report({
      problem: "save-failed",
      session: sessionWith("n1", "n2"),
      upload: "sent",
    });

    const alert = within(shown.overlay).getByRole("alert");
    expect(alert.textContent).toContain(LIVE_HINTS["save-failed"]);
  });
});

describe("reading an element's styles", () => {
  it("shows its measured typography, and stays open for the next element", () => {
    const shown = showNotes();
    shown.press(WRITE_NAME);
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
    shown.press(WRITE_NAME);
    shown.pick("button");
    shown.type("Larger");
    shown.pressKey("Enter");

    expect(textContent).toContain(WRITE_NAME);
    expect(textContent).not.toMatch(/your voice|press record/i);
    expect(shown.actions.write).toHaveBeenCalledOnce();
  });
});

describe("a recording and a note", () => {
  it("waits for the last words of a recording before a note can be written", () => {
    const shown = showNotes({ isSettling: true, session: RECORDED });

    expect(shown.button(WRITE_NAME)).toHaveProperty("disabled", true);
  });

  it("gives the page to a recording that starts", () => {
    const shown = showNotes();
    shown.press(WRITE_NAME);
    act(() => {
      shown.report({ phase: "recording" });
    });

    expect(shown.layer()).toBeNull();
    expect(shown.button(OPEN_NAME)).toBeNull();
  });
});
