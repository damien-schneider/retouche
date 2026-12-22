import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { RETOUCHE_VERSION } from "../../protocol";
import {
  byWholeText,
  captureClipboard,
  openButton,
  overlay,
  Page,
  serveDevRoute,
} from "../testing/layer-page";

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

async function openPanel(): Promise<HTMLElement> {
  render(<Page />);
  const panel = await waitFor(overlay);
  fireEvent.click(openButton(panel));
  return panel;
}

describe("the Retouche release in the panel", () => {
  it("shows the running version while no newer release is known", async () => {
    serveDevRoute();
    const panel = await openPanel();

    expect(
      within(panel).getByText(byWholeText(`Retouche v${RETOUCHE_VERSION}`))
    ).toBeTruthy();
  });

  it("copies a prompt that updates to the newer release", async () => {
    serveDevRoute({ update: "9.0.0" });
    const writeText = captureClipboard();
    const panel = await openPanel();

    fireEvent.click(
      await within(panel).findByRole("button", { name: /update to 9\.0\.0/i })
    );

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        expect.stringContaining(`from ${RETOUCHE_VERSION} to 9.0.0`)
      );
    });
  });
});
