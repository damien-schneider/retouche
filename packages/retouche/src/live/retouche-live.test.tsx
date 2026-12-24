import { cleanup, render, waitFor, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OPEN_NAME } from "../client/live/view/live-dock";
import { RetoucheLive } from "./retouche-live";

const LOAD_MS = 50;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function overlay(): HTMLElement | null {
  return (
    document
      .querySelector("[data-retouche]")
      ?.shadowRoot?.querySelector<HTMLElement>(".dt") ?? null
  );
}

describe("live recording in an app", () => {
  it("shows nothing for someone it is not for, and appears once it is", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { rerender } = render(<RetoucheLive when={false} />);
    await vi.advanceTimersByTimeAsync(LOAD_MS);
    vi.useRealTimers();
    const before = overlay();

    rerender(<RetoucheLive when />);

    const shown = await waitFor(() => {
      const root = overlay();
      expect(root).not.toBeNull();
      return root;
    });
    expect(before).toBeNull();
    expect(shown?.querySelector(`[aria-label="${OPEN_NAME}"]`)).not.toBeNull();
  });

  it("renders nothing on the server, so the page hydrates as it was sent", () => {
    expect(renderToString(<RetoucheLive when />)).toBe("");
  });

  it("leaves the app on screen when it crashes", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(HTMLElement.prototype, "attachShadow").mockImplementation(() => {
      throw new Error("no shadow root");
    });
    const { container } = render(
      <>
        <p>The app</p>
        <RetoucheLive when />
      </>
    );

    await waitFor(() => {
      expect(container.textContent).toContain("Retouche crashed");
    });
    expect(within(container).getByText("The app")).toBeTruthy();
  });
});
