import { act, fireEvent, screen, within } from "@testing-library/react";
import { vi } from "vitest";

export function openOptions(name: string): HTMLElement {
  const trigger = screen.getByRole("combobox", { name });
  trigger.focus();
  fireEvent.click(trigger);
  return screen.getByRole("listbox");
}

const FRAME_MS = 16;

// Base UI moves focus into an opened list on the next frame. A real press on an
// option always lands after it, and a press before it reads as focus leaving
// any popover the select sits in. The async advance lets the popover's focus
// checks run between timers, as they do in a browser.
async function letListTakeFocus(): Promise<void> {
  await act(async () => {
    if (vi.isFakeTimers()) {
      await vi.advanceTimersByTimeAsync(FRAME_MS);
      return;
    }
    const { promise, resolve } = Promise.withResolvers<number>();
    requestAnimationFrame(resolve);
    await promise;
  });
}

export async function pickOption(name: string, label: string): Promise<void> {
  const list = openOptions(name);
  await letListTakeFocus();
  const option = within(list).getByRole("option", { name: label });
  // Base UI takes a click as a pick only after a press starts on the item,
  // and keeps treating later focus moves as outside presses until it ends.
  fireEvent.pointerDown(option);
  fireEvent.pointerUp(option);
  fireEvent.click(option);
}

export function optionLabels(name: string): string[] {
  return within(openOptions(name))
    .getAllByRole("option")
    .map((option) => option.textContent);
}

export function pickedLabel(name: string): string {
  return screen.getByRole("combobox", { name }).textContent;
}
