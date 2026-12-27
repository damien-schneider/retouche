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
import { BACK_TO_OVERRIDES_NAME } from "../../../panel/panel-head";
import { REVIEW_NAME } from "../../../panel/view-switch";
import {
  config,
  focusedIn,
  openButton,
  overlay,
  Text,
} from "../../../testing/layer-page";
import { SESSION_NAME } from "../../voice-toggle";
import { LISTENING_GROUP_NAME } from "../settings/language-select";
import { SESSIONS_NAME } from "./voice-head";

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
  it("keeps the keyboard in the panel when Sessions opens and when it steps back", async () => {
    const panel = await openSession();
    const open = await within(panel).findByRole("button", {
      name: SESSIONS_NAME,
    });
    open.focus();
    fireEvent.click(open);
    await within(panel).findByRole("region", { name: SESSIONS_NAME });
    await waitFor(() => {
      expect(focusedIn(panel)?.textContent).toBe(SESSIONS_NAME);
    });

    fireEvent.keyDown(focusedIn(panel) ?? panel, { key: "Escape" });
    await waitFor(() => {
      expect(
        within(panel).queryByRole("region", { name: SESSIONS_NAME })
      ).toBeNull();
    });
    expect(panel.contains(focusedIn(panel))).toBeTruthy();
  });

  it("steps back from the saved sessions to the session, then to the overrides, on Escape", async () => {
    const panel = await openSession();
    fireEvent.click(
      await within(panel).findByRole("button", { name: SESSIONS_NAME })
    );
    const settings = await within(panel).findByRole("region", {
      name: SESSIONS_NAME,
    });

    fireEvent.keyDown(settings, { key: "Escape" });
    await waitFor(() => {
      expect(
        within(panel).queryByRole("region", { name: SESSIONS_NAME })
      ).toBeNull();
    });
    expect(
      within(panel).getByRole("button", { name: SESSIONS_NAME })
    ).toBeTruthy();

    fireEvent.keyDown(panel.querySelector(".dt-panel") ?? panel, {
      key: "Escape",
    });
    await expect(
      within(panel).findByRole("button", { name: /Pricing/ })
    ).resolves.toBeTruthy();
  });
});

async function openListening(): Promise<HTMLElement> {
  const panel = await openSession();
  const recorder = await within(panel).findByRole("group", {
    name: "Recorder",
  });
  fireEvent.click(
    within(recorder).getByRole("button", {
      name: new RegExp(`^${LISTENING_GROUP_NAME}`, "u"),
    })
  );
  await within(panel).findByRole("dialog", { name: LISTENING_GROUP_NAME });
  return panel;
}

describe("the recorder's trays", () => {
  it("fold away when the panel is pressed elsewhere", async () => {
    const panel = await openListening();

    fireEvent.pointerDown(panel.querySelector(".dt-panel") ?? panel);
    await waitFor(() => {
      expect(within(panel).queryByRole("dialog")).toBeNull();
    });
  });

  it("fold away on Escape, keeping the session open", async () => {
    const panel = await openListening();
    const tray = within(panel).getByRole("dialog", {
      name: LISTENING_GROUP_NAME,
    });
    fireEvent.keyDown(tray, { key: "Escape" });
    await waitFor(() => {
      expect(within(panel).queryByRole("dialog")).toBeNull();
    });
    expect(
      within(panel).getByRole("button", { name: SESSIONS_NAME })
    ).toBeTruthy();
  });
});

function sessionTab(panel: HTMLElement): HTMLElement | undefined {
  return within(panel)
    .getAllByRole("button", { name: SESSION_NAME })
    .find((button) => button.hasAttribute("aria-pressed"));
}

describe("the panel's switch between Review and Session", () => {
  it("presses the side the panel shows", async () => {
    const panel = await openSession();
    const review = within(panel).getByRole("button", { name: REVIEW_NAME });

    await waitFor(() => {
      expect(sessionTab(panel)?.getAttribute("aria-pressed")).toBe("true");
    });
    expect(review.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(review);
    await within(panel).findByRole("button", { name: /Pricing/ });
    expect(review.getAttribute("aria-pressed")).toBe("true");
    expect(sessionTab(panel)?.getAttribute("aria-pressed")).toBe("false");
  });

  it("leaves the way back to the overrides to Review alone", async () => {
    const panel = await openSession();
    await within(panel).findByRole("button", { name: SESSIONS_NAME });

    expect(
      within(panel).queryByRole("button", { name: BACK_TO_OVERRIDES_NAME })
    ).toBeNull();
  });

  it("goes straight back to the overrides from the saved sessions", async () => {
    const panel = await openSession();
    fireEvent.click(
      await within(panel).findByRole("button", { name: SESSIONS_NAME })
    );
    await within(panel).findByRole("region", { name: SESSIONS_NAME });

    fireEvent.click(within(panel).getByRole("button", { name: REVIEW_NAME }));

    await expect(
      within(panel).findByRole("button", { name: /Pricing/ })
    ).resolves.toBeTruthy();
  });
});
