import "../../../instrument";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { http } from "msw";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { RETOUCHE_VERSION, ROUTE_BASE, STATUS_MARKER } from "../../../protocol";
import Layer from "../../layer";
import {
  clickOn,
  config,
  giveElementsSize,
  serveWithoutDevRoute,
  startPicking,
} from "../../testing/layer-page";
import { network } from "../../testing/network";

beforeAll(() => {
  giveElementsSize();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Total() {
  return <h1>Due today</h1>;
}

function routeAnswers(answer: () => Response): void {
  serveWithoutDevRoute(null);
  network.use(http.all(`${ROUTE_BASE}/*`, answer));
}

async function inspectedCode(): Promise<HTMLElement> {
  const { layer, panel } = await startPicking(
    <>
      <Total />
      <Layer config={config} />
    </>
  );
  clickOn(layer, screen.getByRole("heading", { name: "Due today" }));
  const card = within(panel).getByRole("form");
  fireEvent.click(within(card).getByRole("button", { name: /inspect/i }));
  return await within(panel).findByRole("region", { name: /code/i });
}

describe("the code of a page served with neither the dev route nor source maps", () => {
  it("asks for the dev route in the panel", async () => {
    serveWithoutDevRoute(null);
    const code = await inspectedCode();

    await expect(
      within(code).findByText(/vite plugins/i)
    ).resolves.toBeTruthy();
  });
});

describe("the code of a page the dev route cannot serve", () => {
  it("gives the route's own reason when it turns the page away", async () => {
    routeAnswers(() =>
      Response.json(
        { error: "Retouche only answers this machine." },
        { status: 403 }
      )
    );
    const code = await inspectedCode();

    await expect(
      within(code).findByText("Retouche only answers this machine.")
    ).resolves.toBeTruthy();
    expect(code.textContent).not.toMatch(/allowedHosts/);
  });

  it("asks for a restart when the dev server still runs another release", async () => {
    routeAnswers(() =>
      Response.json({
        editor: "vscode",
        marker: STATUS_MARKER,
        version: `${RETOUCHE_VERSION}-previous`,
      })
    );
    const code = await inspectedCode();

    await expect(
      within(code).findByText(/restart the dev server/i)
    ).resolves.toBeTruthy();
  });
});
