import { act, cleanup, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { LiveCode, LiveCodePlace } from "../../../../live/live-protocol";
import { giveElementsSize } from "../../../testing/layer-page";
import { WRITE_NAME } from "../panel/live-panel";
import { NOTES_PAGE, onPage, showNotes } from "../testing/notes-page";
import { AROUND_NAME, CODE_NAME, OWN_NAME } from "./live-element-code";
import { STYLES_NAME } from "./live-note-card";

const STYLES_LABEL = `<button>${STYLES_NAME}`;

const OWN: LiveCodePlace = {
  code: "<button>\n  Subscribe\n</button>",
  component: "SubscribeButton",
  isCut: false,
  line: 12,
  path: "src/subscribe.tsx",
};
const AROUND: LiveCodePlace = {
  ...OWN,
  code: "<main>",
  component: "PricingPage",
  isCut: true,
  line: 40,
  path: "app/pricing.tsx",
};

beforeAll(giveElementsSize);

beforeEach(() => {
  document.body.innerHTML = NOTES_PAGE;
});

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

/** The card open on the button, on a site whose route answers this. */
async function showCode(places: LiveCode["places"] | Error) {
  const shown = showNotes();
  if (places instanceof Error) {
    shown.actions.readCode.mockRejectedValue(places);
  } else {
    shown.actions.readCode.mockResolvedValue({ places });
  }
  const pick = async (selector: string) => {
    await act(async () => {
      shown.pick(selector);
      await Promise.resolve();
    });
  };
  shown.press(WRITE_NAME);
  await pick("button");
  const code = () =>
    within(shown.overlay).queryByRole("region", { name: CODE_NAME });
  return { ...shown, code, pick };
}

describe("the code of the element a note is about", () => {
  it("shows where it is written, with the line numbers of its file", async () => {
    const shown = await showCode([OWN]);

    expect(shown.code()?.textContent).toContain("SubscribeButton");
    expect(shown.code()?.textContent).toContain("src/subscribe.tsx:12");
    expect(shown.code()?.querySelector("pre")?.textContent).toBe(
      "12<button>13  Subscribe14</button>"
    );
    expect(shown.button(AROUND_NAME)).toBeNull();
    expect(shown.focused()).toBe(shown.field());
  });

  it("steps to the code around it and back", async () => {
    const shown = await showCode([OWN, AROUND]);
    shown.press(AROUND_NAME);
    const around = shown.code()?.textContent;
    shown.press(OWN_NAME);

    expect(around).toContain("app/pricing.tsx:40");
    expect(around).toContain("Only the start");
    expect(shown.code()?.textContent).toContain("src/subscribe.tsx:12");
  });

  it("gives its place to the styles while they are open", async () => {
    const shown = await showCode([OWN, AROUND]);
    shown.press(AROUND_NAME);
    shown.press(STYLES_LABEL);
    const codeBesideStyles = shown.code();
    shown.press(STYLES_LABEL);

    expect(codeBesideStyles).toBeNull();
    expect(shown.code()?.textContent).toContain("app/pricing.tsx:40");
    expect(shown.actions.readCode).toHaveBeenCalledOnce();
  });

  it("is that of the element picked last, when an earlier answer comes late", async () => {
    const shown = await showCode([OWN]);
    const first = Promise.withResolvers<LiveCode>();
    const last = Promise.withResolvers<LiveCode>();
    shown.actions.readCode.mockImplementation(
      async (element) => await (element === onPage("p") ? first : last).promise
    );
    await shown.pick("p");
    await shown.pick("button");
    await act(async () => {
      last.resolve({ places: [OWN] });
      first.resolve({ places: [AROUND] });
      await Promise.resolve();
    });

    expect(shown.code()?.textContent).toContain("src/subscribe.tsx:12");
  });
});

describe("an element whose own code can't be shown", () => {
  it("shows the code around it, and says so", async () => {
    const shown = await showCode([null, AROUND]);

    expect(shown.code()?.textContent).toContain("app/pricing.tsx:40");
    expect(shown.code()?.textContent).toContain("around it");
    expect(shown.button(OWN_NAME)).toBeNull();
  });

  it.each([[[]], [[null, null]]])(
    "says when none is found, for %j",
    async (places) => {
      const shown = await showCode(places);

      expect(shown.code()?.textContent).toContain("reload the page");
    }
  );

  it("says it could not be loaded, and tries again on the next click", async () => {
    const shown = await showCode(new Error("Answered 500."));
    const failed = shown.overlay.textContent;
    shown.type("Larger");
    shown.actions.readCode.mockResolvedValue({ places: [OWN] });
    await shown.pick("button");

    expect(failed).toContain("couldn’t be loaded");
    expect(shown.code()?.textContent).toContain("src/subscribe.tsx:12");
    expect(shown.field()).toHaveProperty("value", "Larger");
  });

  it("shows nothing on a site whose route gives none", async () => {
    const shown = await showCode(null);

    expect(shown.code()).toBeNull();
    expect(shown.field()).not.toBeNull();
  });
});
