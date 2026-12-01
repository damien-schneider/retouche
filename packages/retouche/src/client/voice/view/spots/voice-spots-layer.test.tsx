import "../../../../instrument";
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import Layer from "../../../layer";
import {
  config,
  focusedIn,
  openButton,
  overlay,
  Text,
} from "../../../testing/layer-page";
import { SESSION_NAME } from "../../voice-toggle";
import { SETTINGS_NAME } from "./voice-head";

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

async function openSession(): Promise<HTMLElement> {
  render(
    <>
      <Text className="text-lg">Pricing</Text>
      <Layer config={config} voice />
    </>
  );
  const panel = await waitFor(overlay);
  fireEvent.click(openButton(panel));
  const [session] = await within(panel).findAllByRole("button", {
    name: SESSION_NAME,
  });
  fireEvent.click(session ?? panel);
  return panel;
}

describe("the session's places in the panel", () => {
  it("keeps the keyboard in the panel when Settings opens and when it steps back", async () => {
    const panel = await openSession();
    const open = await within(panel).findByRole("button", {
      name: SETTINGS_NAME,
    });
    open.focus();
    fireEvent.click(open);
    await within(panel).findByRole("region", { name: SETTINGS_NAME });
    await waitFor(() => {
      expect(focusedIn(panel)?.textContent).toBe(SETTINGS_NAME);
    });

    fireEvent.keyDown(focusedIn(panel) ?? panel, { key: "Escape" });
    await waitFor(() => {
      expect(
        within(panel).queryByRole("region", { name: SETTINGS_NAME })
      ).toBeNull();
    });
    expect(panel.contains(focusedIn(panel))).toBeTruthy();
  });

  it("steps back from the session's settings to the session, then to the overrides, on Escape", async () => {
    const panel = await openSession();
    fireEvent.click(
      await within(panel).findByRole("button", { name: SETTINGS_NAME })
    );
    const settings = await within(panel).findByRole("region", {
      name: SETTINGS_NAME,
    });

    fireEvent.keyDown(settings, { key: "Escape" });
    await waitFor(() => {
      expect(
        within(panel).queryByRole("region", { name: SETTINGS_NAME })
      ).toBeNull();
    });
    expect(
      within(panel).getByRole("button", { name: SETTINGS_NAME })
    ).toBeTruthy();

    fireEvent.keyDown(panel.querySelector(".dt-panel") ?? panel, {
      key: "Escape",
    });
    await expect(
      within(panel).findByRole("button", { name: /Pricing/ })
    ).resolves.toBeTruthy();
  });
});
