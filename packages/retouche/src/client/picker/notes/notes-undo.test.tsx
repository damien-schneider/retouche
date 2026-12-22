import "../../../instrument";
import {
  act,
  cleanup,
  fireEvent,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { UNDO_MS } from "../../shell/undo/use-undo-window";
import {
  clickOn,
  focusedIn,
  giveElementsSize,
  Page,
  startPicking,
} from "../../testing/layer-page";

beforeAll(giveElementsSize);

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear();
});

function writeNote(panel: HTMLElement, text: string): void {
  const field = within(within(panel).getByRole("form")).getByRole("textbox");
  fireEvent.change(field, { target: { value: text } });
  fireEvent.keyDown(field, { key: "Enter" });
}

const marker = (panel: HTMLElement) =>
  within(panel).queryByRole("button", { name: /Too loud/ });

const button = (panel: HTMLElement, name: RegExp) =>
  within(within(panel).getByRole("region", { name: /notes/i })).getByRole(
    "button",
    { name }
  );

async function pageWithNote(): Promise<HTMLElement> {
  const { layer, panel } = await startPicking(<Page />);
  clickOn(layer, screen.getByText("Pricing"));
  writeNote(panel, "Too loud");
  fireEvent.keyDown(layer, { key: "Escape" });
  return panel;
}

// jsdom never matches :focus-visible inside a shadow root.
function tabTo(target: HTMLElement): void {
  Object.defineProperty(target, "matches", {
    value: (selector: string) => selector === ":focus-visible",
  });
  target.blur();
  target.focus();
}

async function wait(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe("taking back a removed note", () => {
  it("brings back a note saved empty", async () => {
    const panel = await pageWithNote();
    fireEvent.click(marker(panel) ?? panel);
    writeNote(panel, "");
    expect(marker(panel)).toBeNull();

    fireEvent.click(button(panel, /undo/i));

    expect(marker(panel)).toBeTruthy();
  });

  it("leaves focus in the tray once undone, not on the page", async () => {
    const panel = await pageWithNote();
    const clear = button(panel, /clear/i);
    clear.focus();
    fireEvent.click(clear);
    const undo = button(panel, /undo/i);
    expect(focusedIn(panel)).toBe(undo);

    fireEvent.click(undo);

    expect(focusedIn(panel)).toBe(button(panel, /copy all/i));
  });

  it("keeps offering the undo while the keyboard is on it", async () => {
    const panel = await pageWithNote();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.click(button(panel, /clear/i));
    const undo = button(panel, /undo/i);
    tabTo(undo);

    await wait(UNDO_MS * 2);
    expect(undo.isConnected).toBeTruthy();

    undo.blur();
    await wait(UNDO_MS);
    expect(undo.isConnected).toBeFalsy();
  });
});
