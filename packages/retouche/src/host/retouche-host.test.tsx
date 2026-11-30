import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { config, overlay } from "../client/testing/layer-page";
import { Retouche } from "../retouche";

const OVERLAY_LOAD_MS = 300;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function visit(url: string): void {
  vi.stubGlobal("location", new URL(url));
}

describe("Where the overlay shows", () => {
  it.each([
    "http://localhost:5173/",
    "http://app.localhost:3000/",
    "http://127.0.0.1:5173/",
    "http://[::1]:5173/",
  ])("shows on a dev server at %s", async (url) => {
    visit(url);
    render(<Retouche config={config} />);

    await expect(waitFor(overlay)).resolves.toBeInstanceOf(HTMLElement);
  });

  it("stays hidden on any other host, so a development build served elsewhere shows nothing", async () => {
    visit("https://staging.example.com/");
    render(<Retouche config={config} />);

    await expect(
      waitFor(overlay, { timeout: OVERLAY_LOAD_MS })
    ).rejects.toThrow("The overlay is not mounted");
  });

  it("shows on any host when the app asks for it", async () => {
    visit("https://staging.example.com/");
    render(<Retouche anyHost config={config} />);

    await expect(waitFor(overlay)).resolves.toBeInstanceOf(HTMLElement);
  });
});
