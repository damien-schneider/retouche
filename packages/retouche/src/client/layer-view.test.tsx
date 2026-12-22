import "../instrument";
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeAll, expect, it } from "vitest";

import Layer from "./layer";
import { REVIEW_NAME } from "./panel/view-switch";
import { config, openButton, overlay, Page, Text } from "./testing/layer-page";
import { SESSION_NAME } from "./voice/voice-toggle";

beforeAll(() => {
  Element.prototype.scrollIntoView = () => {};
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

it("stays on the session after a reload", async () => {
  const page = (
    <>
      <Text className="text-lg">Pricing</Text>
      <Layer config={config} voice />
    </>
  );
  const { unmount } = render(page);
  const panel = await waitFor(overlay);
  fireEvent.click(openButton(panel));
  fireEvent.click(
    await within(panel).findByRole("button", { name: SESSION_NAME })
  );
  unmount();

  render(page);

  const reloaded = await waitFor(overlay);
  const review = await within(reloaded).findByRole("button", {
    name: REVIEW_NAME,
  });
  expect(review.getAttribute("aria-pressed")).toBe("false");
});

it("opens on the overrides when voice was turned off since the session was left open", async () => {
  sessionStorage.setItem("retouche-view", JSON.stringify("session"));
  render(<Page headline="text-lg" />);

  const panel = await waitFor(overlay);
  fireEvent.click(openButton(panel));

  await expect(
    within(panel).findByRole("button", { name: /Pricing/ })
  ).resolves.toBeTruthy();
});
