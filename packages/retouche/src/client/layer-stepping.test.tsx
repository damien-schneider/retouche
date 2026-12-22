import "../instrument";
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import {
  lens,
  openButton,
  overlay,
  Page,
  pickButton,
  pointAt,
} from "./testing/layer-page";

beforeAll(() => {
  Element.prototype.scrollIntoView = () => {};
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

function propertiesIn(panel: HTMLElement) {
  return within(within(panel).getByRole("list", { name: /propert/i }));
}

describe("stepping when no override in the walk is inspected", () => {
  it("starts from the list: j opens the first override and k the last", async () => {
    render(<Page headline="text-lg" />);
    const panel = await waitFor(overlay);
    fireEvent.click(openButton(panel));
    await within(panel).findByRole("button", { name: /Pricing/ });
    const heading = within(panel).getByRole("heading", { name: /overrides/i });

    fireEvent.keyDown(heading, { key: "j" });
    await expect(
      waitFor(() => propertiesIn(panel).getByText("text-lg"))
    ).resolves.toBeTruthy();

    fireEvent.keyDown(within(panel).getByRole("heading", { name: /Text/ }), {
      key: "Escape",
    });
    fireEvent.keyDown(
      await within(panel).findByRole("button", { name: /Pricing/ }),
      { key: "k" }
    );
    await expect(
      waitFor(() => propertiesIn(panel).getByText("font-bold"))
    ).resolves.toBeTruthy();
  });
});

describe("stepping whatever the keyboard types", () => {
  it.each([
    { code: "KeyJ", key: "о", why: "a Cyrillic layout" },
    { code: "KeyJ", key: "J", why: "caps lock" },
  ])("steps with the j key under $why", async ({ code, key }) => {
    render(<Page headline="text-lg" />);
    const panel = await waitFor(overlay);
    fireEvent.click(openButton(panel));
    await within(panel).findByRole("button", { name: /Pricing/ });

    fireEvent.keyDown(
      within(panel).getByRole("heading", { name: /overrides/i }),
      { code, key }
    );

    await expect(
      waitFor(() => propertiesIn(panel).getByText("text-lg"))
    ).resolves.toBeTruthy();
  });
});

describe("stepping under a chip", () => {
  it("shows no stepper on an override the active chip leaves out", async () => {
    const { getByText } = render(<Page headline="text-lg" />);
    const panel = await waitFor(overlay);
    fireEvent.click(openButton(panel));
    fireEvent.click(lens(panel, /weight/i));

    pointAt(getByText("Pricing"));
    fireEvent.click(pickButton(panel));
    const layer = within(panel).getByRole("application", { name: /pick/i });
    fireEvent.pointerMove(layer, { clientX: 10, clientY: 10 });
    fireEvent.click(layer, { clientX: 10, clientY: 10, shiftKey: true });

    await waitFor(() => propertiesIn(panel).getByText("text-lg"));
    expect(
      within(panel).queryByRole("button", { name: /next override/i })
    ).toBeNull();
  });
});
