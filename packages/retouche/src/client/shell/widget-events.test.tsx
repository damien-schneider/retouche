import "../../instrument";
import {
  cleanup,
  createEvent,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { openButton, overlay, Page } from "../testing/layer-page";

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

describe("what the page hears from the overlay", () => {
  it.each(["click", "copy", "cut", "paste", "touchMove", "wheel"] as const)(
    "never hears a %s made inside it",
    async (name) => {
      render(<Page />);
      const button = openButton(await waitFor(overlay));
      const event = createEvent[name](button, { composed: true });
      const onPage = vi.fn<(event: Event) => void>();
      document.addEventListener(event.type, onPage);

      fireEvent(button, event);
      document.removeEventListener(event.type, onPage);

      expect(event.composed).toBeTruthy();
      expect(onPage).not.toHaveBeenCalled();
    }
  );
});
